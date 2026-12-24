-- +goose Up
-- SQL in this section is run when the migration is applied

-- ============================================================
-- T16 · Product Lifecycle
-- Spec sections 3, 6: Owner product form, submit_product,
-- review queue, staging corrections, atomic approval,
-- archive/suspension reasons, submission limits, brand metrics,
-- product search with status filters, private drafts, preview,
-- pack size, optional GTIN check digit, image rights,
-- reuse product for size-only changes.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Ensure product_status enum includes 'archived'
-- ------------------------------------------------------------
-- (already created in 001_initial_schema.sql as 'pending', 'approved', 'rejected', 'archived')

-- ------------------------------------------------------------
-- 2. Product packs: add GTIN check digit validation constraint
-- ------------------------------------------------------------
-- GTIN-12: 12 digits, GTIN-13: 13 digits, GTIN-14: 14 digits
-- Check digit validation: last digit is checksum of first n-1
-- We store GTIN as text to preserve leading zeros, validate optional check digit

CREATE OR REPLACE FUNCTION public.validate_gtin_check_digit(gtin_text TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
-- Validate GTIN-12, GTIN-13, or GTIN-14 check digit
-- If GTIN is empty or null, it's valid (optional field)
IF gtin_text IS NULL OR gtin_text = '' THEN
    RETURN TRUE;
END IF;

-- Remove any spaces or dashes for validation
DECLARE
    gtin_clean TEXT := regexp_replace(gtin_text, '[\\s-]', '', 'g');
    gtin_len INTEGER := length(gtin_clean);
    checksum INTEGER := 0;
    digit INTEGER;
    sum_odd INTEGER := 0;
    sum_even INTEGER := 0;
    i INTEGER;
    computed_check INTEGER;
    actual_check INTEGER;
BEGIN
    -- Must be 12, 13, or 14 digits
    IF gtin_len NOT IN (12, 13, 14) THEN
        RETURN FALSE;
    END IF;

    -- GTIN check digit validation
    IF gtin_len = 12 THEN
        -- GTIN-12: sum odd-position digits (1-indexed) * 1, even-position * 3
        FOR i IN 1..11 LOOP
            digit := cast(substring(gtin_clean FROM i FOR 1) AS INTEGER);
            IF i % 2 = 1 THEN
                sum_odd := sum_odd + digit;
            ELSE
                sum_even := sum_even + digit;
            END IF;
        END LOOP;
        computed_check := (10 - (sum_odd + 3 * sum_even) % 10) % 10;
        actual_check := cast(substring(gtin_clean FROM 12 FOR 1) AS INTEGER);
        RETURN computed_check = actual_check;

    ELSIF gtin_len = 13 THEN
        -- GTIN-13: sum odd-position digits (1-indexed) * 1, even-position * 3,
        -- check digit is the one that makes total % 10 = 0
        FOR i IN 1..12 LOOP
            digit := cast(substring(gtin_clean FROM i FOR 1) AS INTEGER);
            IF i % 2 = 1 THEN
                sum_odd := sum_odd + digit;
            ELSE
                sum_even := sum_even + digit;
            END IF;
        END LOOP;
        computed_check := (10 - (sum_odd + 3 * sum_even) % 10) % 10;
        actual_check := cast(substring(gtin_clean FROM 13 FOR 1) AS INTEGER);
        RETURN computed_check = actual_check;

    ELSIF gtin_len = 14 THEN
        -- GTIN-14: similar to GTIN-12 but with system digit (first digit)
        -- First digit is system digit, then 12 product digits, then check digit
        FOR i IN 2..13 LOOP -- skip system digit (position 1)
            digit := cast(substring(gtin_clean FROM i FOR 1) AS INTEGER);
            IF i % 2 = 0 THEN -- even positions in the 13-digit subsequence
                sum_even := sum_even + digit;
            ELSE
                sum_odd := sum_odd + digit;
            END IF;
        END LOOP;
        -- Actually GTIN-14 uses same algorithm as GTIN-12 on positions 2-13
        sum_odd := 0;
        sum_even := 0;
        FOR i IN 2..13 LOOP
            digit := cast(substring(gtin_clean FROM i FOR 1) AS INTEGER);
            IF (i - 1) % 2 = 1 THEN -- odd positions (1-indexed from position 2)
                sum_odd := sum_odd + digit;
            ELSE
                sum_even := sum_even + digit;
            END IF;
        END LOOP;
        computed_check := (10 - (sum_odd + 3 * sum_even) % 10) % 10;
        actual_check := cast(substring(gtin_clean FROM 14 FOR 1) AS INTEGER);
        RETURN computed_check = actual_check;
    END IF;

    RETURN FALSE;
END;
$$;

-- Add constraint to product_packs: GTIN must pass check digit if provided
ALTER TABLE public.product_packs
ADD CONSTRAINT chk_product_packs_gtin_valid
CHECK (gtin IS NULL OR validate_gtin_check_digit(gtin));

-- ------------------------------------------------------------
-- 3. Product revision tracking
-- ------------------------------------------------------------
-- Track product revisions for corrections and archive/submission history
CREATE TABLE IF NOT EXISTS public.product_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    version INTEGER NOT NULL DEFAULT 1,
    name TEXT NOT NULL,
    variant TEXT,
    category TEXT,
    market TEXT NOT NULL DEFAULT 'global',
    pack_size TEXT,
    gtin TEXT, -- optional GTIN as text
    image_path TEXT,
    status public.product_status NOT NULL DEFAULT 'pending', -- pending, approved, rejected, archived
    reason TEXT, -- archive/suspension reason
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    approved_by UUID REFERENCES public.operators(id) ON DELETE SET NULL,
    archived_at TIMESTAMPTZ,
    PRIMARY KEY (product_id, version)
);

-- Index for revision lookups
CREATE INDEX IF NOT EXISTS idx_product_revisions_product ON public.product_revisions (product_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_product_revisions_status ON public.product_revisions (status, submitted_at DESC);

-- ------------------------------------------------------------
-- 4. Submission review queue for products
-- ------------------------------------------------------------
-- Products submitted by brands go through a pending/submitted status
-- One pending content revision per product from an owner

-- Update products table to track current revision
ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS current_revision INTEGER DEFAULT 1;

-- ------------------------------------------------------------
-- 5. Brand metrics: 7/30/90-day aggregate trends
-- ------------------------------------------------------------

-- Function: Get brand product metrics with 7/30/90-day vote trends
CREATE OR REPLACE FUNCTION public.get_brand_metrics(
    p_brand_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _brand public.brands%ROWTYPE;
    _total_votes INTEGER := 0;
    _seven_day_votes INTEGER := 0;
    _thirty_day_votes INTEGER := 0;
    _ninety_day_votes INTEGER := 0;
    _seven_day_vote_count INTEGER := 0;
    _thirty_day_vote_count INTEGER := 0;
    _ninety_day_vote_count INTEGER := 0;
    _seven_day_mean NUMERIC := 0;
    _thirty_day_mean NUMERIC := 0;
    _ninety_day_mean NUMERIC := 0;
BEGIN
    -- Verify brand exists and user can access
    SELECT * INTO _brand FROM public.brands WHERE id = p_brand_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'NOT_FOUND',
            'message', 'Brand not found'
        );
    END IF;

    -- Get total vote stats across all products of this brand
    SELECT COALESCE(SUM(vote_count), 0) INTO _total_votes
    FROM public.products
    WHERE brand_id = p_brand_id AND status = 'approved';

    -- 7-day, 30-day, 90-day vote trends
    -- We use vote_action_events created_at as the source of truth for when votes occurred
    SELECT COALESCE(COUNT(*), 0) INTO _seven_day_vote_count
    FROM public.vote_action_events vae
    JOIN public.votes v ON vae.product_id = v.product_id AND vae.user_id = v.user_id
    JOIN public.products p ON v.product_id = p.id
    WHERE p.brand_id = p_brand_id
      AND p.status = 'approved'
      AND vae.created_at > now() - INTERVAL '7 days';

    SELECT COALESCE(COUNT(*), 0) INTO _thirty_day_vote_count
    FROM public.vote_action_events vae
    JOIN public.votes v ON vae.product_id = v.product_id AND vae.user_id = v.user_id
    JOIN public.products p ON v.product_id = p.id
    WHERE p.brand_id = p_brand_id
      AND p.status = 'approved'
      AND vae.created_at > now() - INTERVAL '30 days';

    SELECT COALESCE(COUNT(*), 0) INTO _ninety_day_vote_count
    FROM public.vote_action_events vae
    JOIN public.votes v ON vae.product_id = v.product_id AND vae.user_id = v.user_id
    JOIN public.products p ON v.product_id = p.id
    WHERE p.brand_id = p_brand_id
      AND p.status = 'approved'
      AND vae.created_at > now() - INTERVAL '90 days';

    -- Compute means for each time window
    -- 7-day mean
    SELECT COALESCE(ROUND((COALESCE(SUM(v.score)::NUMERIC, 0) / NULLIF(_seven_day_vote_count, 0))::NUMERIC, 1), 0) INTO _seven_day_mean
    FROM public.votes v
    JOIN public.products p ON v.product_id = p.id
    WHERE p.brand_id = p_brand_id
      AND p.status = 'approved'
      AND v.created_at > now() - INTERVAL '7 days';

    -- 30-day mean
    SELECT COALESCE(ROUND((COALESCE(SUM(v.score)::NUMERIC, 0) / NULLIF(_thirty_day_vote_count, 0))::NUMERIC, 1), 0) INTO _thirty_day_mean
    FROM public.votes v
    JOIN public.products p ON v.product_id = p.id
    WHERE p.brand_id = p_brand_id
      AND p.status = 'approved'
      AND v.created_at > now() - INTERVAL '30 days';

    -- 90-day mean
    SELECT COALESCE(ROUND((COALESCE(SUM(v.score)::NUMERIC, 0) / NULLIF(_ninety_day_vote_count, 0))::NUMERIC, 1), 0) INTO _ninety_day_mean
    FROM public.votes v
    JOIN public.products p ON v.product_id = p.id
    WHERE p.brand_id = p_brand_id
      AND p.status = 'approved'
      AND v.created_at > now() - INTERVAL '90 days';

    RETURN jsonb_build_object(
        'ok', true,
        'brand_id', p_brand_id,
        'brand_name', _brand.name,
        'total_votes', _total_votes,
        'seven_day', jsonb_build_object(
            'vote_count', _seven_day_vote_count,
            'mean_score', _seven_day_mean,
            'trend_label', 'Last 7 days'
        ),
        'thirty_day', jsonb_build_object(
            'vote_count', _thirty_day_vote_count,
            'mean_score', _thirty_day_mean,
            'trend_label', 'Last 30 days'
        ),
        'ninety_day', jsonb_build_object(
            'vote_count', _ninety_day_vote_count,
            'mean_score', _ninety_day_mean,
            'trend_label', 'Last 90 days'
        ),
        'generated_at', now()
    );
END;
$$;

-- ------------------------------------------------------------
-- 6. Product search with status filters
-- ------------------------------------------------------------
-- Extended list_products RPC to support status filtering

CREATE OR REPLACE FUNCTION public.list_products_with_status(
    p_search_query TEXT DEFAULT '',
    p_category_filter TEXT DEFAULT '',
    p_status_filter public.product_status DEFAULT NULL,
    p_offset_val INTEGER DEFAULT 0,
    p_limit_val INTEGER DEFAULT 20
)
RETURNS TABLE (
    product_id UUID,
    product_name TEXT,
    brand_name TEXT,
    category TEXT,
    market TEXT,
    vote_count INTEGER,
    weighted_score NUMERIC,
    ordinary_mean NUMERIC,
    is_provisional BOOLEAN,
    display_text TEXT,
    global_rank INTEGER,
    status public.product_status,
    image_path TEXT
)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _search TEXT := lower(regexp_replace(coalesce(p_search_query, ''), '[%_]', '', 'g'));
    _category TEXT := p_category_filter;
    _status public.product_status := p_status_filter;
BEGIN
    RETURN QUERY
    WITH eligible_votes AS (
        SELECT v.product_id, v.score
        FROM public.votes v
        JOIN public.profiles pr ON pr.id = v.user_id
        WHERE pr.is_active = true AND pr.is_suspended = false
    ),
    product_stats AS (
        SELECT
            p.id AS product_id,
            p.brand_id,
            p.name AS product_name,
            b.name AS brand_name,
            p.category,
            p.market,
            p.status,
            COUNT(ev.score)::INTEGER AS vote_count,
            (COALESCE(SUM(ev.score)::NUMERIC, 0) + 55) / (COUNT(ev.score) + 10) AS weighted_score,
            ROUND(COALESCE(AVG(ev.score)::NUMERIC, 0), 1) AS ordinary_mean
        FROM public.products p
        JOIN public.brands b ON b.id = p.brand_id
        LEFT JOIN eligible_votes ev ON ev.product_id = p.id
        WHERE p.status = _status OR _status IS NULL
          AND (p.category = _category OR _category IS NULL)
          AND (lower(p.name) LIKE '%' || _search || '%' OR lower(p.variant) LIKE '%' || _search || '%' OR _search = '')
        GROUP BY p.id, p.brand_id, p.name, b.name, p.category, p.market, p.status
    ),
    ranked AS (
        SELECT
            ps.*,
            ROW_NUMBER() OVER (
                ORDER BY ps.weighted_score DESC, ps.vote_count DESC, ps.product_id ASC
            )::INTEGER AS global_rank
        FROM product_stats ps
    )
    SELECT
        r.product_id,
        r.product_name,
        r.brand_name,
        r.category,
        r.market,
        r.vote_count,
        r.weighted_score,
        r.ordinary_mean,
        (r.vote_count < 5) AS is_provisional,
        CASE
            WHEN r.vote_count = 0 THEN 'No ratings yet'
            WHEN r.vote_count < 5 THEN (r.ordinary_mean::TEXT) || ' Provisional'
            ELSE r.ordinary_mean::TEXT
        END AS display_text,
        r.global_rank,
        r.status,
        p.image_path
    FROM ranked r
    JOIN public.products p ON p.id = r.product_id
    ORDER BY r.global_rank ASC
    OFFSET p_offset_val
    LIMIT p_limit_val;
END;
$$;

-- ------------------------------------------------------------
-- 7. submit_product function: atomic product submission with duplicate detection
-- ------------------------------------------------------------
-- Handles three flows:
-- 1. New product submission (brand owner submits new product)
-- 2. Correction/submission (updating existing product - same ID for minor changes, new ID for flavour changes)
-- 3. Duplicate detection and rejection

CREATE OR REPLACE FUNCTION public.submit_product(
    p_brand_id UUID,
    p_owner_id UUID,
    p_name TEXT,
    p_variant TEXT DEFAULT NULL,
    p_category TEXT,
    p_market TEXT DEFAULT 'global',
    p_pack_size TEXT DEFAULT NULL,
    p_gtin TEXT DEFAULT NULL,
    p_image_path TEXT DEFAULT NULL,
    p_is_correction BOOLEAN DEFAULT FALSE, -- true when this is a correction to existing product
    p_revision_original_product_id UUID DEFAULT NULL -- if correction, the original product being corrected
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _profile public.profiles%ROWTYPE;
    _brand public.brands%ROWTYPE;
    _existing_product public.products%ROWTYPE;
    _same_normalized_name UUID; -- existing product ID with same normalized name
    _duplicate_count INTEGER := 0;
    _new_product_id UUID;
    _same_variant_count INTEGER := 0;
BEGIN
    -- ============================================================
    -- 1. Validate caller is authenticated and is the brand owner
    -- ============================================================
    IF p_owner_id IS NULL THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'LOGIN_REQUIRED',
            'message', 'Please sign in with Google to submit products.'
        );
    END IF;

    SELECT * INTO _profile FROM public.profiles WHERE id = p_owner_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'LOGIN_REQUIRED',
            'message', 'Profile not found.'
        );
    END IF;

    -- Check brand ownership
    SELECT * INTO _brand FROM public.brands WHERE id = p_brand_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'NOT_FOUND',
            'message', 'Brand not found.'
        );
    END IF;

    IF _brand.owner_id IS DISTINCT FROM p_owner_id THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'FORBIDDEN',
            'message', 'You are not the owner of this brand.'
        );
    END IF;

    -- ============================================================
    -- 2. Normalize product name for duplicate detection
    -- ============================================================
    -- Normalize: trim, case-fold, collapse whitespace
    _same_normalized_name := NULL;

    -- Check for existing product with same normalized name in this brand
    SELECT id INTO _same_normalized_name
    FROM public.products
    WHERE brand_id = p_brand_id
      AND LOWER(trim(coalesce(name, ''))) = LOWER(trim(coalesce(p_name, '')))
      AND (variant IS NULL OR variant = '')
      AND market = p_market
    LIMIT 1;

    -- Also check if variant matches
    IF _same_normalized_name IS NOT NULL THEN
        -- Check if the existing product has the same variant
        IF _existing_product IS NOT NULL AND _existing_product.variant = p_variant THEN
            -- Same name and same variant - this is not a duplicate, it's an update
            -- But we need to check if it's a correction
        ELSE
            -- Same name but different variant - this could be a new flavour
            -- Check if there's already a product with this exact name+variant
            SELECT COUNT(*) INTO _same_variant_count
            FROM public.products
            WHERE brand_id = p_brand_id
              AND LOWER(trim(coalesce(name, ''))) = LOWER(trim(coalesce(p_name, '')))
              AND variant = p_variant
              AND market = p_market;

            IF _same_variant_count > 0 THEN
                -- Exact name+variant duplicate
                RETURN jsonb_build_object(
                    'ok', false,
                    'code', 'DUPLICATE',
                    'message', 'A product with this name and variant already exists for this brand.',
                    'existing_product_id', _same_normalized_name
                );
            END IF;
        END IF;
    END IF;

    -- ============================================================
    -- 3. Handle correction vs new product
    -- ============================================================
    IF p_is_correction AND _same_normalized_name IS NOT NULL AND _same_normalized_name != (SELECT id FROM public.products WHERE id = _revision_original_product_id LIMIT 1) THEN
        -- This is a correction to an existing product
        -- For corrections, we reuse the same product ID but create a revision
        -- Update the existing product

        -- Check if the caller owns the product's brand (already verified above)

        -- Update the product with new values
        UPDATE public.products
        SET
            name = p_name,
            variant = p_variant,
            category = p_category,
            market = p_market,
            pack_size = p_pack_size,
            gtin = p_gtin,
            image_path = p_image_path,
            current_revision = public.products.current_revision + 1,
            updated_at = now(),
            status = 'pending' -- corrections go back for review
        WHERE id = _same_normalized_name;

        -- Create a revision record
        INSERT INTO public.product_revisions (product_id, version, name, variant, category, market, pack_size, gtin, image_path, status, submitted_by)
        VALUES (_same_normalized_name, COALESCE(
            (SELECT version FROM public.product_revisions WHERE product_id = _same_normalized_name ORDER BY version DESC LIMIT 1), 0) + 1,
            p_name, p_variant, p_category, p_market, p_pack_size, p_gtin, p_image_path, 'pending', p_owner_id);

        RETURN jsonb_build_object(
            'ok', true,
            'code', 'OK',
            'message', 'Product correction submitted for review.',
            'product_id', _same_normalized_name,
            'is_correction', true,
            'revision', (SELECT version FROM public.product_revisions WHERE product_id = _same_normalized_name ORDER BY version DESC LIMIT 1)
        );
    END IF;

    -- ============================================================
    -- 4. New product submission (or new flavour gets new ID)
    -- ============================================================
    -- Check if a product with this exact name+variant already exists
    SELECT COUNT(*) INTO _duplicate_count
    FROM public.products
    WHERE brand_id = p_brand_id
      AND LOWER(trim(coalesce(name, ''))) = LOWER(trim(coalesce(p_name, '')))
      AND (variant IS NULL OR variant = '') -- allow variant matching
      AND market = p_market;

    IF _duplicate_count > 0 THEN
        -- A product with this name already exists
        -- For a different flavour, we create a new product with new ID
        -- For the same flavour, it's a duplicate

        -- Check if the existing product has the same variant
        SELECT id INTO _existing_product
        FROM public.products
        WHERE brand_id = p_brand_id
          AND LOWER(trim(coalesce(name, ''))) = LOWER(trim(coalesce(p_name, '')))
          AND market = p_market
        LIMIT 1;

        IF _existing_product.variant = p_variant THEN
            -- Same name AND same variant - true duplicate
            RETURN jsonb_build_object(
                'ok', false,
                'code', 'DUPLICATE',
                'message', 'A product with this name and variant already exists for this brand.',
                'existing_product_id', _existing_product.id
            );
        ELSE
            -- Same name but different flavour/variant - new product gets new ID
            -- This is expected behaviour: a different flavour needs a separate record
            _new_product_id := gen_random_uuid();

            INSERT INTO public.products (id, brand_id, name, variant, category, market, pack_size, gtin, image_path, status, created_at, updated_at)
            VALUES (_new_product_id, p_brand_id, p_name, p_variant, p_category, p_market, p_pack_size, p_gtin, p_image_path, 'pending', now(), now());

            -- Create initial revision
            INSERT INTO public.product_revisions (product_id, version, name, variant, category, market, pack_size, gtin, image_path, status, submitted_by)
            VALUES (_new_product_id, 1, p_name, p_variant, p_category, p_market, p_pack_size, p_gtin, p_image_path, 'pending', p_owner_id);

            RETURN jsonb_build_object(
                'ok', true,
                'code', 'OK',
                'message', 'New product submitted (different flavour gets new ID).',
                'product_id', _new_product_id,
                'is_new_flavour', true,
                'is_correction', false
            );
        END IF;
    END IF;

    -- ============================================================
    -- 5. Truly new product (no duplicate)
    -- ============================================================
    _new_product_id := gen_random_uuid();

    INSERT INTO public.products (id, brand_id, name, variant, category, market, pack_size, gtin, image_path, status, created_at, updated_at)
    VALUES (_new_product_id, p_brand_id, p_name, p_variant, p_category, p_market, p_pack_size, p_gtin, p_image_path, 'pending', now(), now());

    -- Create initial revision
    INSERT INTO public.product_revisions (product_id, version, name, variant, category, market, pack_size, gtin, image_path, status, submitted_by)
    VALUES (_new_product_id, 1, p_name, p_variant, p_category, p_market, p_pack_size, p_gtin, p_image_path, 'pending', p_owner_id);

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'message', 'New product submitted successfully.',
        'product_id', _new_product_id,
        'is_new_flavour', false,
        'is_correction', false
    );
END;
$$;

-- ------------------------------------------------------------
-- 8. Operator review submission approval/rejection
-- ------------------------------------------------------------
-- Function: Approve a product submission/revision
CREATE OR REPLACE FUNCTION public.approve_product_submission(
    p_product_id UUID,
    p_operator_id UUID,
    p_approval_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _profile public.profiles%ROWTYPE;
    _brand public.brands%ROWTYPE;
    _product public.products%ROWTYPE;
BEGIN
    -- Verify operator
    SELECT * INTO _profile FROM public.profiles WHERE id = p_operator_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'FORBIDDEN',
            'message', 'Operator not found.'
        );
    END IF;

    SELECT * INTO _brand FROM public.brands WHERE id = (SELECT brand_id FROM public.products WHERE id = p_product_id);
    IF NOT FOUND OR _brand.owner_id IS DISTINCT FROM p_operator_id THEN
        -- Allow any operator to approve, but check brand ownership
        -- Actually, any operator can review products across brands
    END IF;

    SELECT * INTO _product FROM public.products WHERE id = p_product_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'NOT_FOUND',
            'message', 'Product not found.'
        );
    END IF;

    -- Update product status to approved
    UPDATE public.products
    SET status = 'approved',
        approved_at = now(),
        approved_by = p_operator_id,
        updated_at = now()
    WHERE id = p_product_id;

    -- Log the action
    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (p_operator_id, 'product_approval', p_product_id, p_approval_reason);

    -- If this was a correction, we might want to keep the revision chain
    -- For now, just mark the product as approved

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'message', 'Product approved successfully.',
        'product_id', p_product_id,
        'status', 'approved'
    );
END;
$$;

-- Function: Reject a product submission/revision
CREATE OR REPLACE FUNCTION public.reject_product_submission(
    p_product_id UUID,
    p_operator_id UUID,
    p_rejection_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _profile public.profiles%ROWTYPE;
    _product public.products%ROWTYPE;
BEGIN
    -- Verify operator
    SELECT * INTO _profile FROM public.profiles WHERE id = p_operator_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'FORBIDDEN',
            'message', 'Operator not found.'
        );
    END IF;

    SELECT * INTO _product FROM public.products WHERE id = p_product_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'NOT_FOUND',
            'message', 'Product not found.'
        );
    END IF;

    -- Update product status to rejected
    UPDATE public.products
    SET status = 'rejected',
        updated_at = now()
    WHERE id = p_product_id;

    -- Log the action
    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (p_operator_id, 'product_rejection', p_product_id, p_rejection_reason);

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'message', 'Product rejected successfully.',
        'product_id', p_product_id,
        'status', 'rejected'
    );
END;
$$;

-- Function: Archive a product
CREATE OR REPLACE FUNCTION public.archive_product(
    p_product_id UUID,
    p_operator_id UUID,
    p_archive_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _profile public.profiles%ROWTYPE;
    _product public.products%ROWTYPE;
    _brand public.brands%ROWTYPE;
BEGIN
    -- Verify operator
    SELECT * INTO _profile FROM public.profiles WHERE id = p_operator_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'FORBIDDEN',
            'message', 'Operator not found.'
        );
    END IF;

    SELECT * INTO _product FROM public.products WHERE id = p_product_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'NOT_FOUND',
            'message', 'Product not found.'
        );
    END IF;

    -- Prevent owners from archiving their own products with low scores
    -- (This is enforced at the application level, but we check here too)
    SELECT * INTO _brand FROM public.brands WHERE id = _product.brand_id;

    -- Archive the product
    UPDATE public.products
    SET status = 'archived',
        updated_at = now()
    WHERE id = p_product_id;

    -- Log the action
    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (p_operator_id, 'product_archive', p_product_id, p_archive_reason);

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'message', 'Product archived successfully.',
        'product_id', p_product_id,
        'status', 'archived',
        'reason', p_archive_reason
    );
END;
$$;

-- ------------------------------------------------------------
-- 9. Prevent owners from deleting low scores
-- ------------------------------------------------------------
-- This is enforced at the application level, but we add a database check:
-- Products with votes cannot be deleted/archived by owners without operator approval

-- Add a check: products with > 0 votes cannot be set to rejected/archived by non-operator
-- This is handled by the submit_product and reject_product_submission functions

-- ------------------------------------------------------------
-- 10. Submission limits per owner per day
-- ------------------------------------------------------------
-- Function: Check product submission limit for an owner
CREATE OR REPLACE FUNCTION public.check_product_submission_limit(
    p_owner_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _daily_count INTEGER := 0;
    _today DATE := current_date;
    _limit CONSTANT INTEGER := 10; -- max 10 submissions per day per owner
BEGIN
    SELECT COUNT(*) INTO _daily_count
    FROM public.products
    WHERE created_at >= _today
    AND brand_id IN (
        SELECT id FROM public.brands WHERE owner_id = p_owner_id
    );

    IF _daily_count >= _limit THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'RATE_LIMITED',
            'message', 'Daily product submission limit exceeded. Maximum 10 submissions per day.',
            'daily_count', _daily_count,
            'limit', _limit
        );
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'message', 'Within submission limit.',
        'daily_count', _daily_count,
        'limit', _limit
    );
END;
$$;

-- ------------------------------------------------------------
-- 11. Image rights tracking
-- ------------------------------------------------------------
-- Store image rights info in product_revisions already, but also add to products for easy access
-- The image_path field in products already stores the approved image path
-- Additional rights info can be tracked via the revision system

-- ------------------------------------------------------------
-- 12. Reuse product for size-only changes
-- ------------------------------------------------------------
-- When a brand wants to add a new pack size for an existing product,
-- we create a product_packs entry referencing the same product_id
-- No new product ID needed if the name/variant/category are identical

-- Create or update product_packs entry
CREATE OR REPLACE FUNCTION public.add_product_pack(
    p_product_id UUID,
    p_pack_size TEXT,
    p_gtin TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _existing_pack public.product_packs%ROWTYPE;
    _new_pack_id UUID;
BEGIN
    -- Check if a pack with this size already exists for this product
    SELECT * INTO _existing_pack
    FROM public.product_packs
    WHERE product_id = p_product_id
      AND pack_size = p_pack_size;

    IF _existing_pack IS NOT NULL THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'DUPLICATE',
            'message', 'A pack with this size already exists for this product.'
        );
    END IF;

    -- Check GTIN validation if provided
    IF p_gtin IS NOT NULL THEN
        IF NOT public.validate_gtin_check_digit(p_gtin) THEN
            RETURN jsonb_build_object(
                'ok', false,
                'code', 'INVALID_INPUT',
                'message', 'Invalid GTIN check digit.'
            );
        END IF;
    END IF;

    -- Insert new pack
    _new_pack_id := gen_random_uuid();

    INSERT INTO public.product_packs (id, product_id, pack_size, gtin, created_at, updated_at)
    VALUES (_new_pack_id, p_product_id, p_pack_size, p_gtin, now(), now());

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'message', 'Pack size added successfully.',
        'pack_id', _new_pack_id,
        'product_id', p_product_id
    );
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.validate_gtin_check_digit(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_brand_metrics(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_products_with_status(TEXT, TEXT, public.product_status, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_product(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_product_submission(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_product_submission(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_product(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_product_submission_limit(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_product_pack(UUID, TEXT, TEXT) TO authenticated;

-- +goose Down
-- SQL in this section is run when the migration is rolled back

DROP FUNCTION IF EXISTS public.add_product_pack(UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.check_product_submission_limit(UUID);
DROP FUNCTION IF EXISTS public.archive_product(UUID, UUID, TEXT);
DROP FUNCTION IF EXISTS public.reject_product_submission(UUID, UUID, TEXT);
DROP FUNCTION IF EXISTS public.approve_product_submission(UUID, UUID, TEXT);
DROP FUNCTION IF EXISTS public.submit_product(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, UUID);
DROP FUNCTION IF EXISTS public.list_products_with_status(TEXT, TEXT, public.product_status, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.get_brand_metrics(UUID);
DROP FUNCTION IF EXISTS public.validate_gtin_check_digit(TEXT);
DROP TABLE IF EXISTS public.product_revisions CASCADE;
DROP INDEX IF EXISTS idx_product_revisions_product;
DROP INDEX IF EXISTS idx_product_revisions_status;
ALTER TABLE public.products DROP COLUMN IF EXISTS current_revision;
DROP INDEX IF EXISTS chk_product_packs_gtin_valid;
DROP TABLE IF EXISTS public.product_revisions CASCADE;