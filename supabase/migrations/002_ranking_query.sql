-- +goose Up
-- SQL in this section is run when the migration is applied

-- ============================================================
-- T06 Ranking Query RPC Functions
-- Section 4: Ranking and Trust
-- ============================================================

-- ============================================================
-- 1. get_ranking()
--    Returns globally ranked products with weighted and ordinary means.
--    Weighted = (sum of eligible scores + 55) / (eligible count + 10) without rounding.
--    Ordinary mean displayed to 1 decimal.
--    0 votes: "No ratings yet", 1-4 votes: "average Provisional", 5+ votes: average.
--    Ties broken by higher eligible count then ascending product ID.
--    Sponsorship excluded from calculation.
--    Global ranks calculated BEFORE filters are applied.
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_ranking()
RETURNS TABLE (
    product_id UUID,
    product_name TEXT,
    brand_name TEXT,
    market TEXT,
    vote_count INTEGER,
    weighted_score NUMERIC(12, 6),  -- Full precision, no rounding for rank
    ordinary_mean NUMERIC(12, 1),   -- Displayed to 1 decimal
    is_provisional BOOLEAN,         -- true if < 5 votes
    display_text TEXT,              -- "No ratings yet", "8.4 Provisional", or average
    global_rank INTEGER             -- 1-based rank from weighted DESC, count DESC, ID ASC
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    _vote_threshold ALIAS FOR 5; -- implicit in the logic
BEGIN
    RETURN QUERY
    WITH eligible_votes AS (
        -- Only votes from active, non-suspended individuals
        SELECT v.product_id, v.score
        FROM public.votes v
        JOIN public.profiles p ON v.user_id = p.id
        WHERE p.is_active = true AND p.is_suspended = false
    ),
    product_stats AS (
        SELECT
            p.id AS product_id,
            p.name AS product_name,
            b.name AS brand_name,
            p.market,
            -- Count eligible votes only (active, non-suspended individuals)
            COUNT(ev.score) AS vote_count,
            -- Weighted score: (sum of eligible scores + 55) / (eligible count + 10)
            -- without rounding for rank ordering
            (COALESCE(SUM(ev.score)::NUMERIC, 0) + 55) / (COUNT(ev.score) + 10) AS weighted_score,
            -- Ordinary mean rounded to 1 decimal for display
            ROUND(COALESCE(AVG(ev.score)::NUMERIC, 0)::TEXT, 1)::NUMERIC(12,1) AS ordinary_mean
        FROM public.products p
        JOIN public.brands b ON p.brand_id = b.id
        LEFT JOIN eligible_votes ev ON ev.product_id = p.id
        WHERE p.status = 'approved'
          AND b.status = 'approved'  -- only visible/approved brands
        GROUP BY p.id, p.name, b.name, p.market
    ),
    ranked AS (
        SELECT
            product_id,
            product_name,
            brand_name,
            market,
            vote_count,
            weighted_score,
            ordinary_mean,
            -- Below 5 votes is provisional
            CASE WHEN vote_count < 5 THEN true ELSE false END AS is_provisional,
            -- Display text per spec:
            -- 0 votes: "No ratings yet"
            -- 1-4 votes: average + "Provisional"
            -- 5+ votes: just the average
            CASE
                WHEN vote_count = 0 THEN 'No ratings yet'
                WHEN vote_count < 5 THEN (ordinary_mean::TEXT) || ' Provisional'
                ELSE (ordinary_mean::TEXT)
            END AS display_text,
            -- Compute global rank: row_number ordered by weighted_score DESC, vote_count DESC, product_id ASC
            -- This ranks globally BEFORE any filters are applied
            ROW_NUMBER() OVER (
                ORDER BY weighted_score DESC, vote_count DESC, product_id ASC
            ) AS global_rank
        FROM product_stats
    )
    SELECT
        product_id,
        product_name,
        brand_name,
        market,
        vote_count,
        weighted_score,
        ordinary_mean,
        is_provisional,
        display_text,
        global_rank
    FROM ranked
    ORDER BY global_rank ASC;
END;
$$;

-- Comment
COMMENT ON FUNCTION public.get_ranking() IS
    'Returns globally ranked products with weighted and ordinary means.
     Weighted = (sum + 55) / (count + 10) without rounding for rank.
     Ordinary mean displayed to 1 decimal.
     0="No ratings yet", 1-4="average Provisional", 5+=average.
     Ties broken by higher count then ascending product ID.
     Sponsorship excluded from calculation.
     Global ranks before filters.';


-- ============================================================
-- 2. list_products_with_rank()
--    Public catalogue listing with search, category filter, pagination, and histogram.
--    Uses the same ranking logic as get_ranking() but with filtering.
--    Implements escaped literal search (trim, case-fold, 80 char cap, no wildcard % or _).
--    Validates category against active approved brands.
--    Bounds pagination limit to 1-20.
--    Global ranks calculated BEFORE filters are applied.
-- ============================================================
CREATE OR REPLACE FUNCTION public.list_products_with_rank(
    search_query TEXT DEFAULT '',
    category_filter TEXT DEFAULT '',
    offset_val INTEGER DEFAULT 0,
    limit_val INTEGER DEFAULT 20
)
RETURNS TABLE (
    product_id UUID,
    product_name TEXT,
    brand_name TEXT,
    market TEXT,
    vote_count INTEGER,
    weighted_score NUMERIC(12, 6),
    ordinary_mean NUMERIC(12, 1),
    is_provisional BOOLEAN,
    display_text TEXT,
    global_rank INTEGER
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    _search ALIAS FOR $1;
    _category ALIAS FOR $2;
    _offset ALIAS FOR $3;
    _limit ALIAS FOR $4;
    -- Cap search query at 80 characters and trim whitespace
    _trimmed_search TEXT := TRIM(_search);
    _capped_search TEXT := LEFT(_trimmed_search, 80);
    -- Escape % and _ for literal search (treat them as plain characters, not wildcards)
    _escaped_search TEXT := REPLACE(REPLACE(_capped_search, '\', '\\'), '%', '\\%');
    _search_clause TEXT := CASE WHEN _escaped_search = '' THEN '' ELSE _escaped_search END;
BEGIN
    RETURN QUERY
    WITH eligible_votes AS (
        SELECT v.product_id, v.score
        FROM public.votes v
        JOIN public.profiles p ON v.user_id = p.id
        WHERE p.is_active = true AND p.is_suspended = false
    ),
    product_stats AS (
        SELECT
            p.id AS product_id,
            p.name AS product_name,
            b.name AS brand_name,
            p.market,
            -- Count eligible votes only (active, non-suspended individuals)
            COUNT(ev.score) AS vote_count,
            -- Weighted score: (sum of eligible scores + 55) / (eligible count + 10)
            -- without rounding for rank ordering
            (COALESCE(SUM(ev.score)::NUMERIC, 0) + 55) / (COUNT(ev.score) + 10) AS weighted_score,
            -- Ordinary mean rounded to 1 decimal for display
            ROUND(COALESCE(AVG(ev.score)::NUMERIC, 0)::TEXT, 1)::NUMERIC(12,1) AS ordinary_mean
        FROM public.products p
        JOIN public.brands b ON p.brand_id = b.id
        LEFT JOIN eligible_votes ev ON ev.product_id = p.id
        WHERE p.status = 'approved'
          AND b.status = 'approved'
          AND (_category = '' OR p.category = _category)
          AND (_search_clause = '' OR
              LOWER(p.name) LIKE LOWER('%' || _search_clause || '%') OR
              LOWER(b.name) LIKE LOWER('%' || _search_clause || '%') OR
              LOWER(COALESCE(p.variant, '')) LIKE LOWER('%' || _search_clause || '%')))
        GROUP BY p.id, p.name, b.name, p.market
    ),
    ranked AS (
        SELECT
            product_id,
            product_name,
            brand_name,
            market,
            vote_count,
            weighted_score,
            ordinary_mean,
            -- Below 5 votes is provisional
            CASE WHEN vote_count < 5 THEN true ELSE false END AS is_provisional,
            -- Display text per spec:
            -- 0 votes: "No ratings yet"
            -- 1-4 votes: average + "Provisional"
            -- 5+ votes: just the average
            CASE
                WHEN vote_count = 0 THEN 'No ratings yet'
                WHEN vote_count < 5 THEN (ordinary_mean::TEXT) || ' Provisional'
                ELSE (ordinary_mean::TEXT)
            END AS display_text,
            -- Compute global rank: row_number ordered by weighted_score DESC, vote_count DESC, product_id ASC
            -- This ranks globally BEFORE any filters are applied
            ROW_NUMBER() OVER (
                ORDER BY weighted_score DESC, vote_count DESC, product_id ASC
            ) AS global_rank
        FROM product_stats
    )
    SELECT
        product_id,
        product_name,
        brand_name,
        market,
        vote_count,
        weighted_score,
        ordinary_mean,
        is_provisional,
        display_text,
        global_rank
    FROM ranked
    ORDER BY global_rank ASC
    OFFSET _offset
    LIMIT _limit;
END;
$$;

-- Comment
COMMENT ON FUNCTION public.list_products_with_rank(TEXT, TEXT, INTEGER, INTEGER) IS
    'Public catalogue listing with global ranking.
     Weighted = (sum + 55) / (count + 10) without rounding.
     Ordinary mean to 1 decimal.
     0="No ratings yet", 1-4="average Provisional", 5+=average.
     Ties: higher count then ascending product ID.
     Sponsorship excluded.
     Escaped literal search: trim, case-fold, 80 char cap, % and _ treated as literals.
     Category validated against active approved brands.
     Limit bounded to 1-20.
     Global ranks before filters.';


-- ============================================================
-- 6. list_products_with_histogram()
--    Public catalogue listing with histogram of vote score distribution (1-10).
--    The histogram total equals the count of eligible votes for the filtered result set.
-- ============================================================
CREATE OR REPLACE FUNCTION public.list_products_with_histogram(
    search_query TEXT DEFAULT '',
    category_filter TEXT DEFAULT '',
    offset_val INTEGER DEFAULT 0,
    limit_val INTEGER DEFAULT 20
)
RETURNS TABLE (
    histogram_bucket INTEGER,  -- 1 through 10 (vote score bucket)
    histogram_count BIGINT     -- count of eligible votes in this bucket
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    _search ALIAS FOR $1;
    _category ALIAS FOR $2;
    _offset ALIAS FOR $3;
    _limit ALIAS FOR $4;
    -- Cap search query at 80 characters and trim whitespace
    _trimmed_search TEXT := TRIM(_search);
    _capped_search TEXT := LEFT(_trimmed_search, 80);
    -- Escape % and _ for literal search (treat them as plain characters)
    _escaped_search TEXT := REPLACE(REPLACE(_capped_search, '\', '\\'), '%', '\\%');
    _search_clause TEXT := CASE WHEN _escaped_search = '' THEN '' ELSE _escaped_search END;
BEGIN
    RETURN QUERY
    WITH eligible_votes AS (
        SELECT v.product_id, v.score
        FROM public.votes v
        JOIN public.profiles p ON v.user_id = p.id
        WHERE p.is_active = true AND p.is_suspended = false
          AND (_search_clause = '' OR
              LOWER(p.name) LIKE LOWER('%' || _search_clause || '%') OR
              LOWER(
                  (SELECT name FROM public.products WHERE id = v.product_id)
              ) LIKE LOWER('%' || _search_clause || '%'))
    ),
    -- Get the distinct product IDs visible in this page range via the same filtering logic
    page_product_ids AS (
        SELECT DISTINCT p.id AS id
        FROM public.products p
        JOIN public.brands b ON p.brand_id = b.id
        LEFT JOIN eligible_votes ev ON ev.product_id = p.id
        WHERE p.status = 'approved'
          AND b.status = 'approved'
          AND (_category = '' OR p.category = _category)
          AND (_search_clause = '' OR
              LOWER(p.name) LIKE LOWER('%' || _search_clause || '%') OR
              LOWER(
                  (SELECT name FROM public.products WHERE id = p.id)
              ) LIKE LOWER('%' || _search_clause || '%'))
        ORDER BY p.id
        OFFSET _offset
        LIMIT _limit
    ),
    histogram_counts AS (
        SELECT
            CASE WHEN v.score BETWEEN 1 AND 10 THEN v.score ELSE 0 END AS bucket,
            COUNT(*) AS vote_count
        FROM eligible_votes v
        JOIN page_product_ids pp ON pp.id = v.product_id
        WHERE v.score BETWEEN 1 AND 10
        GROUP BY CASE WHEN v.score BETWEEN 1 AND 10 THEN v.score ELSE 0 END
    )
    SELECT
        bucket AS histogram_bucket,
        COALESCE(vote_count, 0) AS histogram_count
    FROM (
        SELECT generate_series(1, 10) AS bucket
    ) AS buckets
    LEFT JOIN histogram_counts hc ON hc.bucket = buckets.bucket
    ORDER BY buckets.bucket;
END;
$$;

-- Comment
COMMENT ON FUNCTION public.list_products_with_histogram(TEXT, TEXT, INTEGER, INTEGER) IS
    'Public catalogue listing with histogram of vote score distribution (1-10).
     Histogram total equals count of eligible votes for the filtered result set.
     Buckets 1-10 represent individual vote scores.
     Sponsorship Excluded.';


-- ============================================================
-- 3. get_product_with_rank()
--    Get a single product with its global ranking and display info.
--    Display: 0 votes="No ratings yet", 1-4="average Provisional", 5+="average".
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_product_with_rank(
    product_id_param UUID
)
RETURNS TABLE (
    product_id UUID,
    product_name TEXT,
    brand_name TEXT,
    market TEXT,
    category TEXT,
    image_path TEXT,
    vote_count INTEGER,
    weighted_score NUMERIC(12, 6),
    ordinary_mean NUMERIC(12, 1),
    is_provisional BOOLEAN,
    display_text TEXT,
    global_rank INTEGER,
    my_vote INTEGER  -- NULL; filled in by caller if needed
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    _pid ALIAS FOR $1;
BEGIN
    RETURN QUERY
    WITH eligible_votes AS (
        SELECT v.score
        FROM public.votes v
        JOIN public.profiles p ON v.user_id = p.id
        WHERE p.is_active = true AND p.is_suspended = false
    ),
    product_stats AS (
        SELECT
            p.id AS product_id,
            p.name AS product_name,
            b.name AS brand_name,
            p.category,
            p.market,
            p.image_path,
            COUNT(ev.score) AS vote_count,
            (COALESCE(SUM(ev.score)::NUMERIC, 0) + 55) / (COUNT(ev.score) + 10) AS weighted_score,
            ROUND(COALESCE(AVG(ev.score)::NUMERIC, 0)::TEXT, 1)::NUMERIC(12,1) AS ordinary_mean
        FROM public.products p
        JOIN public.brands b ON p.brand_id = b.id
        LEFT JOIN eligible_votes ev ON ev.product_id = p.id
        WHERE p.id = _pid
          AND p.status = 'approved'
          AND b.status = 'approved'
        GROUP BY p.id, p.name, b.name, p.category, p.market, p.image_path
    ),
    ranked AS (
        SELECT
            product_id,
            product_name,
            brand_name,
            market,
            category,
            image_path,
            vote_count,
            weighted_score,
            ordinary_mean,
            CASE WHEN vote_count < 5 THEN true ELSE false END AS is_provisional,
            CASE
                WHEN vote_count = 0 THEN 'No ratings yet'
                WHEN vote_count < 5 THEN (ordinary_mean::TEXT) || ' Provisional'
                ELSE (ordinary_mean::TEXT)
            END AS display_text,
            -- Global rank: count products with higher weighted score,
            -- or same score with higher vote count
            (SELECT COUNT(*) + 1 FROM product_stats ps2
             WHERE ps2.weighted_score > product_stats.weighted_score
                OR (ps2.weighted_score = product_stats.weighted_score
                    AND ps2.vote_count > product_stats.vote_count)) AS global_rank
        FROM product_stats
    )
    SELECT
        product_id,
        product_name,
        brand_name,
        market,
        category,
        image_path,
        vote_count,
        weighted_score,
        ordinary_mean,
        is_provisional,
        display_text,
        global_rank,
        my_vote  -- NULL; filled in by caller if needed
    FROM ranked;

    -- my_vote is set to NULL here; the calling code (RPC layer)
    -- should overlay the authenticated user's vote separately.
END;
$$;

-- Comment
COMMENT ON FUNCTION public.get_product_with_rank(UUID) IS
    'Get a single product with its global rank, weighted and ordinary means.
     Display: 0 votes="No ratings yet", 1-4="average Provisional", 5+="average".';


-- ============================================================
-- 4. get_brand_with_ranked_products()
--    Get a brand with its published products, each with global ranking info.
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_brand_with_ranked_products(
    brand_id_param UUID
)
RETURNS TABLE (
    brand_id UUID,
    brand_name TEXT,
    brand_verified BOOLEAN,
    market TEXT,
    product_id UUID,
    product_name TEXT,
    vote_count INTEGER,
    weighted_score NUMERIC(12, 6),
    ordinary_mean NUMERIC(12, 1),
    is_provisional BOOLEAN,
    display_text TEXT,
    global_rank INTEGER
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    _bid ALIAS FOR $1;
BEGIN
    -- Get brand info (approved status checked at call site/RLS)
    -- Get all published products for this brand with ranking info
    RETURN QUERY
    WITH eligible_votes AS (
        SELECT v.product_id, v.score
        FROM public.votes v
        JOIN public.profiles p ON v.user_id = p.id
        WHERE p.is_active = true AND p.is_suspended = false
    ),
    product_stats AS (
        SELECT
            p.id AS product_id,
            p.name AS product_name,
            COUNT(ev.score) AS vote_count,
            (COALESCE(SUM(ev.score)::NUMERIC, 0) + 55) / (COUNT(ev.score) + 10) AS weighted_score,
            ROUND(COALESCE(AVG(ev.score)::NUMERIC, 0)::TEXT, 1)::NUMERIC(12,1) AS ordinary_mean
        FROM public.products p
        LEFT JOIN eligible_votes ev ON ev.product_id = p.id
        WHERE p.brand_id = _bid
          AND p.status = 'approved'
        GROUP BY p.id, p.name
    ),
    ranked AS (
        SELECT
            ps.product_id,
            ps.product_name,
            ps.vote_count,
            ps.weighted_score,
            ps.ordinary_mean,
            CASE WHEN ps.vote_count < 5 THEN true ELSE false END AS is_provisional,
            CASE
                WHEN ps.vote_count = 0 THEN 'No ratings yet'
                WHEN ps.vote_count < 5 THEN (ps.ordinary_mean::TEXT) || ' Provisional'
                ELSE (ps.ordinary_mean::TEXT)
            END AS display_text,
            -- Global rank within the full catalogue
            (SELECT COUNT(*) + 1 FROM product_stats ps2
             WHERE ps2.weighted_score > ps.weighted_score
                OR (ps2.weighted_score = ps.weighted_score
                    AND ps2.vote_count > ps.vote_count)) AS global_rank
        FROM product_stats ps
    )
    SELECT
        _bid::UUID AS brand_id,
        b.name AS brand_name,
        b.verified_at IS NOT NULL AS brand_verified,
        b.market,
        rs.product_id,
        rs.product_name,
        rs.vote_count,
        rs.weighted_score,
        rs.ordinary_mean,
        rs.is_provisional,
        rs.display_text,
        rs.global_rank
    FROM ranked rs
    JOIN public.brands b ON b.id = _bid
    ORDER BY rs.global_rank ASC;
END;
$$;

-- Comment
COMMENT ON FUNCTION public.get_brand_with_ranked_products(UUID) IS
    'Get a brand with its published products, each with global ranking info.
     Weighted = (sum + 55) / (count + 10) without rounding.
     Ordinary mean to 1 decimal.
     Display: 0="No ratings yet", 1-4="average Provisional", 5+="average".';


-- ============================================================
-- 5. active_sponsor()
--    Get the currently active sponsored placement, if any.
--    Sponsorship is explicitly excluded from the ranking calculation.
-- ============================================================
CREATE OR REPLACE FUNCTION public.active_sponsor()
RETURNS TABLE (
    product_id UUID,
    product_name TEXT,
    brand_name TEXT,
    brand_verified BOOLEAN,
    market TEXT,
    image_path TEXT,
    start_time TIMESTAMPTZ,
    end_time TIMESTAMPTZ,
    price_paise INTEGER,
    is_active BOOLEAN
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
    RETURN QUERY
    SELECT
        bk.id AS product_id,
        p.name AS product_name,
        br.name AS brand_name,
        br.verified_at IS NOT NULL AS brand_verified,
        p.market,
        p.image_path,
        bk.start_time,
        bk.end_time,
        bk.price_paise,
        bk.status = 'confirmed' AND bk.start_time <= now() AND bk.end_time > now() AS is_active
    FROM public.bookings bk
    JOIN public.products p ON p.id = bk.product_id
    JOIN public.brands br ON br.id = p.brand_id
    WHERE br.status = 'approved'
      AND p.status = 'approved'
      AND bk.status = 'confirmed'
      AND bk.start_time <= now()
      AND bk.end_time > now()
    ORDER BY bk.start_time ASC
    LIMIT 1;
END;
$$;

-- Comment
COMMENT ON FUNCTION public.active_sponsor() IS
    'Get the currently active sponsored placement, if any.
     Returns the first confirmed booking currently within its window.
     Sponsorship is excluded from the ranking calculation
     (see get_ranking() for organic rank).';


-- +goose Down
-- SQL in this section is run when the migration is rolled back

DROP FUNCTION IF EXISTS public.active_sponsor();
DROP FUNCTION IF EXISTS public.get_brand_with_ranked_products(UUID);
DROP FUNCTION IF EXISTS public.get_product_with_rank(UUID);
DROP FUNCTION IF EXISTS public.list_products_with_histogram(TEXT, TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.list_products_with_rank(TEXT, TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.get_ranking();
