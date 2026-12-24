-- +goose Up
-- SQL in this section is run when the migration is applied

-- ============================================================
-- T12 · Rating interaction
-- Spec sections 3, 4: private favourites, discovery of unrated
-- published products, authoritative product rating details and
-- account deletion request. All personal views require an active
-- individual account and return only published approved records.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Favourites: private read via RLS, all writes through RPCs
--    Removing a favourite never mutates a vote.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "favourites_user_read" ON public.favourites;
DROP POLICY IF EXISTS "favourites_user_create" ON public.favourites;
DROP POLICY IF EXISTS "favourites_no_direct_deletes" ON public.favourites;

CREATE POLICY "favourites_self_read" ON public.favourites
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

REVOKE INSERT, UPDATE, DELETE ON public.favourites FROM anon, authenticated;
GRANT SELECT ON public.favourites TO authenticated;

-- ------------------------------------------------------------
-- 2. Structured error helper for personal interactions
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._personal_error(
    p_code TEXT,
    p_message TEXT,
    p_actor UUID DEFAULT NULL,
    p_product UUID DEFAULT NULL,
    p_audit_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_actor IS NOT NULL AND p_audit_reason IS NOT NULL THEN
        INSERT INTO public.action_log (actor_id, action, object_id, reason)
        VALUES (p_actor, 'favourite', p_product, p_audit_reason);
    END IF;

    RETURN jsonb_build_object(
        'ok', false,
        'code', p_code,
        'message', p_message,
        'retry_after_seconds', NULL,
        'request_id', public._vote_request_id()
    );
END;
$$;

-- Active individual guard. Operator status takes precedence over
-- the profile role, so operators can never have personal state.
-- Returns NULL when authorized, otherwise a structured error.
CREATE OR REPLACE FUNCTION public._personal_account_guard(
    p_uid UUID,
    p_context TEXT,
    p_product UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    _profile public.profiles%ROWTYPE;
BEGIN
    SELECT * INTO _profile FROM public.profiles WHERE id = p_uid FOR UPDATE;
    IF NOT FOUND THEN
        RETURN public._personal_error('LOGIN_REQUIRED', 'Please sign in with Google to continue.', NULL, NULL, NULL);
    END IF;

    IF EXISTS (SELECT 1 FROM public.operators WHERE id = p_uid) THEN
        RETURN public._personal_error(
            'FORBIDDEN', 'Operator accounts do not have personal ratings or favourites.',
            p_uid, p_product, p_context || '_denied_operator'
        );
    END IF;

    IF _profile.role <> 'individual' THEN
        RETURN public._personal_error(
            'FORBIDDEN', 'Only individual accounts have personal ratings and favourites.',
            p_uid, p_product, p_context || '_denied_role'
        );
    END IF;

    IF _profile.is_suspended THEN
        RETURN public._personal_error(
            'FORBIDDEN', 'Your account is suspended and cannot change personal data.',
            p_uid, p_product, p_context || '_denied_suspended'
        );
    END IF;

    IF NOT _profile.is_active THEN
        RETURN public._personal_error(
            'FORBIDDEN', 'Your account is inactive and cannot change personal data.',
            p_uid, p_product, p_context || '_denied_inactive'
        );
    END IF;

    IF _profile.is_deletion_requested THEN
        RETURN public._personal_error(
            'FORBIDDEN', 'Your account has a pending deletion request and cannot change personal data.',
            p_uid, p_product, p_context || '_denied_deletion'
        );
    END IF;

    RETURN NULL;
END;
$$;

-- Authorized read guard (no row lock needed for read-only RPCs).
CREATE OR REPLACE FUNCTION public._personal_read_guard(p_uid UUID, p_context TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _profile public.profiles%ROWTYPE;
BEGIN
    IF p_uid IS NULL THEN
        RETURN public._personal_error('LOGIN_REQUIRED', 'Please sign in with Google to continue.', NULL, NULL, NULL);
    END IF;

    SELECT * INTO _profile FROM public.profiles WHERE id = p_uid;
    IF NOT FOUND THEN
        RETURN public._personal_error('LOGIN_REQUIRED', 'Please sign in with Google to continue.', NULL, NULL, NULL);
    END IF;

    IF EXISTS (SELECT 1 FROM public.operators WHERE id = p_uid) OR _profile.role <> 'individual' THEN
        RETURN public._personal_error(
            'FORBIDDEN', 'Only individual accounts have personal ratings and favourites.',
            p_uid, NULL, p_context || '_denied_role'
        );
    END IF;

    RETURN NULL;
END;
$$;

-- ------------------------------------------------------------
-- 3. Shared authoritative ranking over published approved rows
--    Matches the global ordering used by set_vote/remove_vote:
--    weighted score DESC, eligible vote count DESC, product ID ASC.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._published_ranked_products()
RETURNS TABLE (
    product_id UUID,
    brand_id UUID,
    product_name TEXT,
    brand_name TEXT,
    category TEXT,
    market TEXT,
    vote_count INTEGER,
    weighted_score NUMERIC,
    ordinary_mean NUMERIC,
    is_provisional BOOLEAN,
    display_text TEXT,
    global_rank INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
            COUNT(ev.score)::INTEGER AS vote_count,
            (COALESCE(SUM(ev.score)::NUMERIC, 0) + 55) / (COUNT(ev.score) + 10) AS weighted_score,
            ROUND(COALESCE(AVG(ev.score)::NUMERIC, 0), 1) AS ordinary_mean
        FROM public.products p
        JOIN public.brands b ON b.id = p.brand_id
        LEFT JOIN eligible_votes ev ON ev.product_id = p.id
        WHERE p.status = 'approved' AND b.status = 'approved'
        GROUP BY p.id, p.brand_id, p.name, b.name, p.category, p.market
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
        r.brand_id,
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
        r.global_rank
    FROM ranked r;
$$;

-- ------------------------------------------------------------
-- 4. set_favourite(product, favourite) / remove_favourite(product)
--    Idempotent private favourites; never touches votes.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_favourite(
    p_product UUID,
    p_favourite BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    _uid UUID := auth.uid();
    _guard JSONB;
    _published BOOLEAN;
    _status TEXT;
    _changed BOOLEAN;
BEGIN
    IF _uid IS NULL THEN
        RETURN public._personal_error('LOGIN_REQUIRED', 'Please sign in with Google to save favourites.', NULL, NULL, NULL);
    END IF;

    _guard := public._personal_account_guard(_uid, 'set_favourite', p_product);
    IF _guard IS NOT NULL THEN
        RETURN _guard;
    END IF;

    IF p_product IS NULL THEN
        RETURN public._personal_error('INVALID_INPUT', 'Choose a valid product.', _uid, NULL, 'set_favourite_denied_invalid_product');
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.products p
        JOIN public.brands b ON b.id = p.brand_id
        WHERE p.id = p_product AND p.status = 'approved' AND b.status = 'approved'
    ) INTO _published;

    IF NOT _published THEN
        RETURN public._personal_error(
            'UNAVAILABLE', 'This product is not available right now.',
            _uid, p_product, 'set_favourite_denied_unpublished_product'
        );
    END IF;

    IF p_favourite IS DISTINCT FROM true THEN
        DELETE FROM public.favourites WHERE user_id = _uid AND product_id = p_product;
        GET DIAGNOSTICS _changed = ROW_COUNT;
        _status := CASE WHEN _changed THEN 'removed' ELSE 'unchanged' END;
        IF _changed THEN
            INSERT INTO public.action_log (actor_id, action, object_id, reason)
            VALUES (_uid, 'favourite', p_product, 'favourite_removed');
        END IF;
    ELSE
        INSERT INTO public.favourites (user_id, product_id)
        VALUES (_uid, p_product)
        ON CONFLICT (user_id, product_id) DO NOTHING;
        GET DIAGNOSTICS _changed = ROW_COUNT;
        _status := CASE WHEN _changed THEN 'added' ELSE 'unchanged' END;
        IF _changed THEN
            INSERT INTO public.action_log (actor_id, action, object_id, reason)
            VALUES (_uid, 'favourite', p_product, 'favourite_added');
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'status', _status,
        'message', CASE
            WHEN _status = 'added' THEN 'Saved to your favourites.'
            WHEN _status = 'removed' THEN 'Removed from your favourites. Your rating is unchanged.'
            ELSE 'Your favourites are already up to date.'
        END,
        'product_id', p_product,
        'is_favourite', (p_favourite IS TRUE),
        'request_id', public._vote_request_id()
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_favourite(p_product UUID)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT public.set_favourite(p_product, false);
$$;

-- ------------------------------------------------------------
-- 5. my_favourites() - private list of saved published products
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.my_favourites()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _uid UUID := auth.uid();
    _guard JSONB;
    _items JSONB;
BEGIN
    _guard := public._personal_read_guard(_uid, 'my_favourites');
    IF _guard IS NOT NULL THEN
        RETURN _guard;
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'product_id', r.product_id,
            'product_name', r.product_name,
            'brand_id', r.brand_id,
            'brand_name', r.brand_name,
            'category', r.category,
            'market', r.market,
            'score', v.score,
            'created_at', f.created_at,
            'voted_at', v.updated_at,
            'is_favourite', true,
            'vote_count', r.vote_count,
            'display_text', r.display_text,
            'global_rank', r.global_rank
        )
        ORDER BY f.created_at DESC, r.product_id ASC
    ), '[]'::jsonb)
    INTO _items
    FROM public.favourites f
    JOIN public._published_ranked_products() r ON r.product_id = f.product_id
    LEFT JOIN public.votes v ON v.user_id = _uid AND v.product_id = f.product_id
    WHERE f.user_id = _uid;

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'favourites', _items,
        'count', jsonb_array_length(_items),
        'request_id', public._vote_request_id()
    );
END;
$$;

-- ------------------------------------------------------------
-- 6. my_discovery() - published products the individual has not
--    rated yet, in authoritative global rank order.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.my_discovery()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _uid UUID := auth.uid();
    _guard JSONB;
    _items JSONB;
BEGIN
    _guard := public._personal_read_guard(_uid, 'my_discovery');
    IF _guard IS NOT NULL THEN
        RETURN _guard;
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'product_id', r.product_id,
            'product_name', r.product_name,
            'brand_id', r.brand_id,
            'brand_name', r.brand_name,
            'category', r.category,
            'market', r.market,
            'vote_count', r.vote_count,
            'weighted_score', r.weighted_score,
            'ordinary_mean', r.ordinary_mean,
            'is_provisional', r.is_provisional,
            'display_text', r.display_text,
            'global_rank', r.global_rank
        )
        ORDER BY r.global_rank ASC, r.product_name ASC, r.product_id ASC
    ), '[]'::jsonb)
    INTO _items
    FROM public._published_ranked_products() r
    WHERE NOT EXISTS (
        SELECT 1 FROM public.votes v
        WHERE v.user_id = _uid AND v.product_id = r.product_id
    );

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'products', _items,
        'count', jsonb_array_length(_items),
        'request_id', public._vote_request_id()
    );
END;
$$;

-- ------------------------------------------------------------
-- 7. get_product_rating_details(product) - authoritative read for
--    product detail, vote panel and post-mutation refresh.
--    Hidden or missing products return the same UNAVAILABLE result
--    without leaking private titles or images.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_product_rating_details(p_product UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _uid UUID := auth.uid();
    _row RECORD;
    _dist JSONB;
    _my_vote INTEGER;
    _is_favourite BOOLEAN := false;
    _personal_ok BOOLEAN := false;
    _voting_enabled BOOLEAN := true;
BEGIN
    SELECT * INTO _row
    FROM public._published_ranked_products()
    WHERE product_id = p_product;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'UNAVAILABLE',
            'message', 'This product is not available.',
            'request_id', public._vote_request_id()
        );
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object('score', b.bucket, 'count', COALESCE(h.cnt, 0))
        ORDER BY b.bucket
    ), '[]'::jsonb)
    INTO _dist
    FROM generate_series(1, 10) AS b(bucket)
    LEFT JOIN (
        SELECT v.score AS bucket, COUNT(*) AS cnt
        FROM public.votes v
        JOIN public.profiles pr ON pr.id = v.user_id
        WHERE v.product_id = p_product
          AND pr.is_active = true AND pr.is_suspended = false
        GROUP BY v.score
    ) h ON h.bucket = b.bucket;

    SELECT EXISTS (SELECT 1 FROM public.settings WHERE voting_enabled = true) INTO _voting_enabled;

    IF _uid IS NOT NULL THEN
        SELECT (
            EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = _uid
                AND pr.role = 'individual' AND pr.is_active = true
                AND pr.is_suspended = false AND pr.is_deletion_requested = false)
            AND NOT EXISTS (SELECT 1 FROM public.operators op WHERE op.id = _uid)
        ) INTO _personal_ok;

        IF _personal_ok THEN
            SELECT v.score INTO _my_vote
            FROM public.votes v WHERE v.user_id = _uid AND v.product_id = p_product;
            SELECT EXISTS (
                SELECT 1 FROM public.favourites f
                WHERE f.user_id = _uid AND f.product_id = p_product
            ) INTO _is_favourite;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'product_id', _row.product_id,
        'brand_id', _row.brand_id,
        'product_name', _row.product_name,
        'brand_name', _row.brand_name,
        'category', _row.category,
        'market', _row.market,
        'vote_count', _row.vote_count,
        'weighted_score', _row.weighted_score,
        'ordinary_mean', _row.ordinary_mean,
        'is_provisional', _row.is_provisional,
        'display_text', _row.display_text,
        'global_rank', _row.global_rank,
        'distribution', _dist,
        'my_vote', _my_vote,
        'is_favourite', _is_favourite,
        'voting_enabled', _voting_enabled,
        'request_id', public._vote_request_id()
    );
END;
$$;

-- Public read of the voting switch (no other settings exposed).
CREATE OR REPLACE FUNCTION public.get_voting_switch()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT jsonb_build_object(
        'voting_enabled', COALESCE(
            (SELECT s.voting_enabled FROM public.settings s LIMIT 1),
            false
        )
    );
$$;

-- Safe session snapshot for the UI: only the caller's own account flags
-- and the public voting switch. Never returns another user's data.
CREATE OR REPLACE FUNCTION public.get_account_session()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _uid UUID := auth.uid();
    _profile public.profiles%ROWTYPE;
    _role TEXT := 'guest';
    _voting_enabled BOOLEAN;
BEGIN
    SELECT COALESCE((SELECT s.voting_enabled FROM public.settings s LIMIT 1), false)
    INTO _voting_enabled;

    IF _uid IS NULL THEN
        RETURN jsonb_build_object(
            'is_authenticated', false,
            'account_type', 'guest',
            'is_active', false,
            'is_suspended', false,
            'is_deletion_requested', false,
            'terms_version', 0,
            'voting_enabled', _voting_enabled
        );
    END IF;

    SELECT * INTO _profile FROM public.profiles WHERE id = _uid;
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'is_authenticated', true,
            'account_type', 'guest',
            'is_active', false,
            'is_suspended', false,
            'is_deletion_requested', false,
            'terms_version', 0,
            'voting_enabled', _voting_enabled
        );
    END IF;

    IF EXISTS (SELECT 1 FROM public.operators WHERE id = _uid) THEN
        _role := 'operator';
    ELSE
        _role := _profile.role::TEXT;
    END IF;

    RETURN jsonb_build_object(
        'is_authenticated', true,
        'account_type', _role,
        'is_active', _profile.is_active,
        'is_suspended', _profile.is_suspended,
        'is_deletion_requested', _profile.is_deletion_requested,
        'terms_version', _profile.terms_version,
        'voting_enabled', _voting_enabled
    );
END;
$$;

-- ------------------------------------------------------------
-- 8. request_account_deletion() - immediate freeze of personal
--    activity and private support record (expanded by T18).
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_account_deletion()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    _uid UUID := auth.uid();
    _guard JSONB;
    _profile public.profiles%ROWTYPE;
BEGIN
    IF _uid IS NULL THEN
        RETURN public._personal_error('LOGIN_REQUIRED', 'Please sign in with Google to continue.', NULL, NULL, NULL);
    END IF;

    SELECT * INTO _profile FROM public.profiles WHERE id = _uid;
    IF NOT FOUND THEN
        RETURN public._personal_error('LOGIN_REQUIRED', 'Please sign in with Google to continue.', NULL, NULL, NULL);
    END IF;

    IF _profile.is_deletion_requested THEN
        RETURN jsonb_build_object(
            'ok', true, 'code', 'OK', 'status', 'already_requested',
            'message', 'Your deletion request is already pending.',
            'request_id', public._vote_request_id()
        );
    END IF;

    _guard := public._personal_account_guard(_uid, 'request_account_deletion');
    IF _guard IS NOT NULL THEN
        RETURN _guard;
    END IF;

    UPDATE public.profiles
    SET is_deletion_requested = true, updated_at = now()
    WHERE id = _uid;

    INSERT INTO public.support_requests (account_id, kind, reason, status)
    VALUES (_uid, 'deletion', 'Account deletion requested by the account holder.', 'pending');

    RETURN jsonb_build_object(
        'ok', true, 'code', 'OK', 'status', 'requested',
        'message', 'Your deletion request has been received. New activity is paused.',
        'request_id', public._vote_request_id()
    );
END;
$$;

-- Execute permissions
REVOKE ALL ON FUNCTION
    public._personal_error(TEXT, TEXT, UUID, UUID, TEXT),
    public._personal_account_guard(UUID, TEXT, UUID),
    public._personal_read_guard(UUID, TEXT),
    public._published_ranked_products(),
    public.set_favourite(UUID, BOOLEAN),
    public.remove_favourite(UUID),
    public.my_favourites(),
    public.my_discovery(),
    public.get_product_rating_details(UUID),
    public.get_voting_switch(),
    public.get_account_session(),
    public.request_account_deletion()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.set_favourite(UUID, BOOLEAN),
    public.remove_favourite(UUID),
    public.my_favourites(),
    public.my_discovery(),
    public.get_product_rating_details(UUID),
    public.get_voting_switch(),
    public.get_account_session(),
    public.request_account_deletion()
TO anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public._personal_error(TEXT, TEXT, UUID, UUID, TEXT),
    public._personal_account_guard(UUID, TEXT, UUID),
    public._personal_read_guard(UUID, TEXT),
    public._published_ranked_products()
TO authenticated;

-- +goose Down
-- SQL in this section is run when the migration is rolled back

DROP FUNCTION IF EXISTS public.request_account_deletion();
DROP FUNCTION IF EXISTS public.get_product_rating_details(UUID);
DROP FUNCTION IF EXISTS public.get_voting_switch();
DROP FUNCTION IF EXISTS public.get_account_session();
DROP FUNCTION IF EXISTS public.my_discovery();
DROP FUNCTION IF EXISTS public.my_favourites();
DROP FUNCTION IF EXISTS public.remove_favourite(UUID);
DROP FUNCTION IF EXISTS public.set_favourite(UUID, BOOLEAN);
DROP FUNCTION IF EXISTS public._published_ranked_products();
DROP FUNCTION IF EXISTS public._personal_read_guard(UUID, TEXT);
DROP FUNCTION IF EXISTS public._personal_account_guard(UUID, TEXT, UUID);
DROP FUNCTION IF EXISTS public._personal_error(TEXT, TEXT, UUID, UUID, TEXT);
