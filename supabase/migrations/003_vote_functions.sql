-- +goose Up
-- SQL in this section is run when the migration is applied

-- ============================================================
-- T11 Vote Functions
-- Spec sections 4, 6: my_votes(), set_vote(product, score, tried),
-- remove_vote(product), 20 changes / rolling minute and 150 changes /
-- rolling day enforced transactionally, audit of abuse decisions,
-- authoritative refresh on commit.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Short-lived vote action timestamps for true rolling windows
--    One row per accepted vote change (vote / update / remove).
--    Purged after 48 hours by the application (like rate_events).
--    No unique constraint: multiple events per user/product are
--    required to measure rolling windows and product vote spikes.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vote_action_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    action public.rate_event_type NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vote_action_events_user_created
    ON public.vote_action_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vote_action_events_user_action_created
    ON public.vote_action_events (user_id, action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vote_action_events_product_created
    ON public.vote_action_events (product_id, created_at DESC);

ALTER TABLE public.vote_action_events ENABLE ROW LEVEL SECURITY;

-- Private action timestamps: owner may read, nobody writes directly.
CREATE POLICY "vote_action_events_owner_read" ON public.vote_action_events
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

REVOKE INSERT, UPDATE, DELETE ON public.vote_action_events FROM anon, authenticated;
GRANT SELECT ON public.vote_action_events TO authenticated;

-- ------------------------------------------------------------
-- 2. Tighten direct table access on votes and action_log
--    All vote mutations go through the SECURITY DEFINER RPCs below,
--    which enforce role, publication, tried confirmation, atomic
--    upsert, rolling limits and audit. Direct table writes cannot
--    bypass these rules.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "votes_public_read" ON public.votes;
DROP POLICY IF EXISTS "votes_auth_read" ON public.votes;
DROP POLICY IF EXISTS "votes_user_create" ON public.votes;
DROP POLICY IF EXISTS "votes_user_delete" ON public.votes;

CREATE POLICY "votes_self_read" ON public.votes
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

REVOKE INSERT, UPDATE, DELETE ON public.votes FROM anon, authenticated;
GRANT SELECT ON public.votes TO anon, authenticated;

DROP POLICY IF EXISTS "action_log_public_read" ON public.action_log;
CREATE POLICY "action_log_actor_or_operator_read" ON public.action_log
    FOR SELECT TO authenticated
    USING (
        actor_id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.operators WHERE id = auth.uid())
    );

REVOKE INSERT, UPDATE, DELETE ON public.action_log FROM anon, authenticated;
GRANT SELECT ON public.action_log TO anon, authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.rate_events FROM anon, authenticated;

-- ------------------------------------------------------------
-- 3. Shared helpers
--    Stable error codes: LOGIN_REQUIRED, FORBIDDEN, INVALID_INPUT,
--    UNAVAILABLE, VOTING_DISABLED, RATE_LIMITED, RETRYABLE.
--    Domain rejections RETURN a structured result (rather than
--    RAISE) so the abuse audit entry commits with the decision.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._vote_request_id()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _rid TEXT;
BEGIN
    _rid := NULLIF(current_setting('request.id', true), '');
    IF _rid IS NULL THEN
        _rid := NULLIF(current_setting('app.request_id', true), '');
    END IF;
    RETURN COALESCE(_rid, gen_random_uuid()::TEXT);
END;
$$;

CREATE OR REPLACE FUNCTION public._vote_error(
    p_code TEXT,
    p_message TEXT,
    p_retry_after INTEGER DEFAULT NULL,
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
        VALUES (p_actor, 'vote', p_product, p_audit_reason);
    END IF;

    RETURN jsonb_build_object(
        'ok', false,
        'code', p_code,
        'message', p_message,
        'retry_after_seconds', p_retry_after,
        'request_id', public._vote_request_id(),
        'audited', (p_actor IS NOT NULL AND p_audit_reason IS NOT NULL)
    );
END;
$$;

-- Authorize a vote mutation and lock the actor's profile row.
-- The row lock serializes concurrent vote changes for the same
-- account so rolling counters are enforced transactionally.
-- Returns NULL when authorized, otherwise a structured error.
CREATE OR REPLACE FUNCTION public._vote_authorize_write(
    p_uid UUID,
    p_product UUID,
    p_context TEXT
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
        RETURN public._vote_error(
            'LOGIN_REQUIRED',
            'Please sign in with Google to rate products.',
            NULL, NULL, p_product, NULL
        );
    END IF;

    -- Operator permissions take precedence over profile role.
    IF EXISTS (SELECT 1 FROM public.operators WHERE id = p_uid) THEN
        RETURN public._vote_error(
            'FORBIDDEN',
            'Operator accounts cannot vote or change ratings.',
            NULL, p_uid, p_product, p_context || '_denied_operator'
        );
    END IF;

    IF _profile.role <> 'individual' THEN
        RETURN public._vote_error(
            'FORBIDDEN',
            CASE _profile.role
                WHEN 'brand' THEN 'Brand accounts cannot vote. Use an individual account to rate products.'
                WHEN 'operator' THEN 'Operator accounts cannot vote.'
                ELSE 'Only active individual accounts can rate products.'
            END,
            NULL, p_uid, p_product, p_context || '_denied_role'
        );
    END IF;

    IF _profile.is_suspended THEN
        RETURN public._vote_error(
            'FORBIDDEN',
            'Your account is suspended and cannot change ratings. Contact support for help.',
            NULL, p_uid, p_product, p_context || '_denied_suspended'
        );
    END IF;

    IF NOT _profile.is_active THEN
        RETURN public._vote_error(
            'FORBIDDEN',
            'Your account is inactive and cannot change ratings.',
            NULL, p_uid, p_product, p_context || '_denied_inactive'
        );
    END IF;

    IF _profile.is_deletion_requested THEN
        RETURN public._vote_error(
            'FORBIDDEN',
            'Your account has a pending deletion request and cannot change ratings.',
            NULL, p_uid, p_product, p_context || '_denied_deletion'
        );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.settings WHERE voting_enabled = true) THEN
        RETURN public._vote_error(
            'VOTING_DISABLED',
            'Voting is temporarily paused. Please try again later.',
            NULL, p_uid, p_product, p_context || '_denied_voting_disabled'
        );
    END IF;

    RETURN NULL;
END;
$$;

-- Rolling action counters: 20 changes per rolling minute,
-- 150 changes per rolling day. Rejected attempts do not consume
-- quota; their abuse decision is audited in action_log.
CREATE OR REPLACE FUNCTION public._vote_check_limits(
    p_uid UUID,
    p_context TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    _minute_count INTEGER;
    _day_count INTEGER;
    _oldest_minute TIMESTAMPTZ;
    _oldest_day TIMESTAMPTZ;
    _retry_seconds INTEGER;
BEGIN
    SELECT COUNT(*), MIN(created_at) INTO _minute_count, _oldest_minute
    FROM public.vote_action_events
    WHERE user_id = p_uid
      AND created_at > now() - INTERVAL '1 minute';

    IF _minute_count >= 20 THEN
        _retry_seconds := GREATEST(1, CEIL(
            EXTRACT(EPOCH FROM (_oldest_minute + INTERVAL '1 minute' - now()))
        )::INTEGER);
        RETURN public._vote_error(
            'RATE_LIMITED',
            'You have reached the limit of 20 rating changes per minute. Try again in '
                || _retry_seconds || ' seconds.',
            _retry_seconds, p_uid, NULL, p_context || '_limited_minute'
        );
    END IF;

    SELECT COUNT(*), MIN(created_at) INTO _day_count, _oldest_day
    FROM public.vote_action_events
    WHERE user_id = p_uid
      AND created_at > now() - INTERVAL '1 day';

    IF _day_count >= 150 THEN
        _retry_seconds := GREATEST(1, CEIL(
            EXTRACT(EPOCH FROM (_oldest_day + INTERVAL '1 day' - now()))
        )::INTEGER);
        RETURN public._vote_error(
            'RATE_LIMITED',
            'You have reached the limit of 150 rating changes per day. Try again in '
                || GREATEST(1, CEIL(_retry_seconds / 3600.0)::INTEGER) || ' hour(s).',
            _retry_seconds, p_uid, NULL, p_context || '_limited_day'
        );
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'minute_remaining', 20 - _minute_count,
        'day_remaining', 150 - _day_count
    );
END;
$$;

CREATE OR REPLACE FUNCTION public._vote_limits_remaining(p_uid UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _minute_count INTEGER;
    _day_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO _minute_count
    FROM public.vote_action_events
    WHERE user_id = p_uid AND created_at > now() - INTERVAL '1 minute';
    SELECT COUNT(*) INTO _day_count
    FROM public.vote_action_events
    WHERE user_id = p_uid AND created_at > now() - INTERVAL '1 day';

    RETURN jsonb_build_object(
        'minute_remaining', GREATEST(0, 20 - _minute_count),
        'day_remaining', GREATEST(0, 150 - _day_count)
    );
END;
$$;

-- Recompute authoritative ratings, rank, distribution and personal
-- vote from committed rows after every successful mutation.
-- No denormalized score store exists; reads always reflect commit.
CREATE OR REPLACE FUNCTION public._vote_refresh_payload(
    p_uid UUID,
    p_product UUID,
    p_status TEXT,
    p_message TEXT,
    p_minute_remaining INTEGER DEFAULT NULL,
    p_day_remaining INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    _row RECORD;
    _dist JSONB;
    _my_vote INTEGER;
    _remaining JSONB;
BEGIN
    _remaining := COALESCE(
        jsonb_build_object('minute_remaining', p_minute_remaining, 'day_remaining', p_day_remaining),
        public._vote_limits_remaining(p_uid)
    );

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

    SELECT score INTO _my_vote
    FROM public.votes
    WHERE user_id = p_uid AND product_id = p_product;

    WITH eligible_votes AS (
        SELECT v.product_id, v.score
        FROM public.votes v
        JOIN public.profiles pr ON pr.id = v.user_id
        WHERE pr.is_active = true AND pr.is_suspended = false
    ),
    product_stats AS (
        SELECT
            p.id,
            p.brand_id,
            p.name,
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
                ORDER BY ps.weighted_score DESC, ps.vote_count DESC, ps.id ASC
            ) AS global_rank
        FROM product_stats ps
    )
    SELECT r.* INTO _row
    FROM ranked r
    WHERE r.id = p_product;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'ok', true,
            'code', 'OK',
            'status', p_status,
            'message', p_message,
            'product_id', p_product,
            'brand_id', NULL,
            'my_vote', _my_vote,
            'vote_count', NULL,
            'weighted_score', NULL,
            'ordinary_mean', NULL,
            'is_provisional', NULL,
            'display_text', NULL,
            'global_rank', NULL,
            'distribution', _dist,
            'minute_remaining', (_remaining->>'minute_remaining')::INTEGER,
            'day_remaining', (_remaining->>'day_remaining')::INTEGER,
            'request_id', public._vote_request_id()
        );
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'status', p_status,
        'message', p_message,
        'product_id', _row.id,
        'brand_id', _row.brand_id,
        'product_name', _row.name,
        'brand_name', _row.brand_name,
        'category', _row.category,
        'market', _row.market,
        'my_vote', _my_vote,
        'vote_count', _row.vote_count,
        'weighted_score', _row.weighted_score,
        'ordinary_mean', _row.ordinary_mean,
        'is_provisional', _row.vote_count < 5,
        'display_text', CASE
            WHEN _row.vote_count = 0 THEN 'No ratings yet'
            WHEN _row.vote_count < 5 THEN (_row.ordinary_mean::TEXT) || ' Provisional'
            ELSE _row.ordinary_mean::TEXT
        END,
        'global_rank', _row.global_rank,
        'distribution', _dist,
        'minute_remaining', (_remaining->>'minute_remaining')::INTEGER,
        'day_remaining', (_remaining->>'day_remaining')::INTEGER,
        'request_id', public._vote_request_id()
    );
END;
$$;

-- ------------------------------------------------------------
-- 4. my_votes() - private personal vote history for individuals
--    Only the caller's votes on published products of approved
--    brands. Never exposes another voter's identity or votes.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.my_votes()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    _uid UUID := auth.uid();
    _profile public.profiles%ROWTYPE;
    _votes JSONB;
BEGIN
    IF _uid IS NULL THEN
        RETURN public._vote_error(
            'LOGIN_REQUIRED',
            'Please sign in with Google to see your ratings.',
            NULL, NULL, NULL, NULL
        );
    END IF;

    SELECT * INTO _profile FROM public.profiles WHERE id = _uid;
    IF NOT FOUND THEN
        RETURN public._vote_error(
            'LOGIN_REQUIRED',
            'Please sign in with Google to see your ratings.',
            NULL, NULL, NULL, NULL
        );
    END IF;

    IF EXISTS (SELECT 1 FROM public.operators WHERE id = _uid) OR _profile.role <> 'individual' THEN
        RETURN public._vote_error(
            'FORBIDDEN',
            'Only individual accounts have personal rating history.',
            NULL, _uid, NULL, 'my_votes_denied_role'
        );
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'vote_id', v.id,
            'product_id', v.product_id,
            'product_name', p.name,
            'brand_id', p.brand_id,
            'brand_name', b.name,
            'category', p.category,
            'market', p.market,
            'score', v.score,
            'created_at', v.created_at,
            'updated_at', v.updated_at,
            'is_favourite', EXISTS (
                SELECT 1 FROM public.favourites f
                WHERE f.user_id = _uid AND f.product_id = v.product_id
            )
        )
        ORDER BY v.updated_at DESC, v.id ASC
    ), '[]'::jsonb)
    INTO _votes
    FROM public.votes v
    JOIN public.products p ON p.id = v.product_id
    JOIN public.brands b ON b.id = p.brand_id
    WHERE v.user_id = _uid
      AND p.status = 'approved'
      AND b.status = 'approved';

    RETURN jsonb_build_object(
        'ok', true,
        'code', 'OK',
        'votes', _votes,
        'count', jsonb_array_length(_votes),
        'request_id', public._vote_request_id()
    );
END;
$$;

-- ------------------------------------------------------------
-- 5. set_vote(product, score, tried)
--    Active individual only, published product, integer 1-10,
--    explicit tried confirmation, atomic upsert (one vote per
--    user/product), transactional rolling limits, abuse audit,
--    spike flag (audit only, never removes votes), refresh on
--    commit.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_vote(
    p_product UUID,
    p_score INTEGER,
    p_tried BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    _uid UUID := auth.uid();
    _auth_error JSONB;
    _limits JSONB;
    _product_status public.product_status;
    _brand_status public.product_status;
    _old_score INTEGER;
    _new_count INTEGER;
    _flagged BOOLEAN;
BEGIN
    IF _uid IS NULL THEN
        RETURN public._vote_error(
            'LOGIN_REQUIRED',
            'Please sign in with Google to rate products.',
            NULL, NULL, p_product, NULL
        );
    END IF;

    _auth_error := public._vote_authorize_write(_uid, p_product, 'set_vote');
    IF _auth_error IS NOT NULL THEN
        RETURN _auth_error;
    END IF;

    IF p_product IS NULL THEN
        RETURN public._vote_error(
            'INVALID_INPUT', 'A valid product ID is required.',
            NULL, _uid, NULL, 'set_vote_denied_invalid_product'
        );
    END IF;

    IF p_score IS NULL OR p_score < 1 OR p_score > 10 THEN
        RETURN public._vote_error(
            'INVALID_INPUT', 'Choose a whole-number score from 1 to 10.',
            NULL, _uid, p_product, 'set_vote_denied_invalid_score'
        );
    END IF;

    IF p_tried IS DISTINCT FROM true THEN
        RETURN public._vote_error(
            'INVALID_INPUT', 'Please confirm you have tried this product before rating it.',
            NULL, _uid, p_product, 'set_vote_denied_tried_unconfirmed'
        );
    END IF;

    SELECT p.status, b.status INTO _product_status, _brand_status
    FROM public.products p
    JOIN public.brands b ON b.id = p.brand_id
    WHERE p.id = p_product;

    IF NOT FOUND OR _product_status <> 'approved' OR _brand_status <> 'approved' THEN
        RETURN public._vote_error(
            'UNAVAILABLE', 'This product is not available for ratings right now.',
            NULL, _uid, p_product, 'set_vote_denied_unpublished_product'
        );
    END IF;

    SELECT score INTO _old_score
    FROM public.votes
    WHERE user_id = _uid AND product_id = p_product;

    -- Idempotent repeat: never creates a duplicate and never burns quota.
    IF _old_score = p_score THEN
        RETURN public._vote_refresh_payload(
            _uid, p_product, 'unchanged', 'Your rating is already saved.'
        );
    END IF;

    _limits := public._vote_check_limits(_uid, 'set_vote');
    IF (_limits->>'ok')::BOOLEAN = false THEN
        RETURN _limits;
    END IF;

    INSERT INTO public.votes (user_id, product_id, score, created_at, updated_at)
    VALUES (_uid, p_product, p_score, now(), now())
    ON CONFLICT (user_id, product_id) DO UPDATE
        SET score = EXCLUDED.score,
            updated_at = now();

    INSERT INTO public.vote_action_events (user_id, product_id, action)
    VALUES (
        _uid,
        p_product,
        CASE WHEN _old_score IS NULL
            THEN 'vote'::public.rate_event_type
            ELSE 'update'::public.rate_event_type
        END
    );

    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (
        _uid,
        'vote',
        p_product,
        CASE WHEN _old_score IS NULL THEN 'vote_created' ELSE 'vote_updated' END
    );

    -- Flag 25 new ratings (excluding edits) on one product within
    -- 10 minutes for operator review. A spike never removes votes.
    IF _old_score IS NULL THEN
        SELECT COUNT(*) INTO _new_count
        FROM public.vote_action_events
        WHERE product_id = p_product
          AND action = 'vote'
          AND created_at > now() - INTERVAL '10 minutes';

        IF _new_count >= 25 THEN
            SELECT EXISTS (
                SELECT 1 FROM public.action_log
                WHERE action = 'vote'
                  AND object_id = p_product
                  AND reason = 'vote_spike_flagged_for_review'
                  AND created_at > now() - INTERVAL '10 minutes'
            ) INTO _flagged;

            IF NOT _flagged THEN
                INSERT INTO public.action_log (actor_id, action, object_id, reason)
                VALUES (_uid, 'vote', p_product, 'vote_spike_flagged_for_review');
            END IF;
        END IF;
    END IF;

    RETURN public._vote_refresh_payload(
        _uid,
        p_product,
        CASE WHEN _old_score IS NULL THEN 'created' ELSE 'updated' END,
        CASE WHEN _old_score IS NULL
            THEN 'Your rating has been saved.'
            ELSE 'Your rating has been updated.'
        END,
        (_limits->>'minute_remaining')::INTEGER - 1,
        (_limits->>'day_remaining')::INTEGER - 1
    );
END;
$$;

-- ------------------------------------------------------------
-- 6. remove_vote(product)
--    Idempotent removal; no error when no vote exists and no
--    quota burned. Rolling limits and abuse audit apply to actual
--    removals only.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.remove_vote(p_product UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    _uid UUID := auth.uid();
    _auth_error JSONB;
    _limits JSONB;
    _remaining JSONB;
    _exists BOOLEAN;
BEGIN
    IF _uid IS NULL THEN
        RETURN public._vote_error(
            'LOGIN_REQUIRED',
            'Please sign in with Google to remove your rating.',
            NULL, NULL, p_product, NULL
        );
    END IF;

    _auth_error := public._vote_authorize_write(_uid, p_product, 'remove_vote');
    IF _auth_error IS NOT NULL THEN
        RETURN _auth_error;
    END IF;

    IF p_product IS NULL THEN
        RETURN public._vote_error(
            'INVALID_INPUT', 'A valid product ID is required.',
            NULL, _uid, NULL, 'remove_vote_denied_invalid_product'
        );
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.votes
        WHERE user_id = _uid AND product_id = p_product
    ) INTO _exists;

    IF NOT _exists THEN
        _remaining := public._vote_limits_remaining(_uid);
        RETURN public._vote_refresh_payload(
            _uid, p_product, 'already_absent',
            'You have no rating to remove for this product.',
            (_remaining->>'minute_remaining')::INTEGER,
            (_remaining->>'day_remaining')::INTEGER
        );
    END IF;

    _limits := public._vote_check_limits(_uid, 'remove_vote');
    IF (_limits->>'ok')::BOOLEAN = false THEN
        RETURN _limits;
    END IF;

    DELETE FROM public.votes
    WHERE user_id = _uid AND product_id = p_product;

    INSERT INTO public.vote_action_events (user_id, product_id, action)
    VALUES (_uid, p_product, 'remove'::public.rate_event_type);

    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (_uid, 'vote', p_product, 'vote_removed');

    RETURN public._vote_refresh_payload(
        _uid, p_product, 'removed', 'Your rating has been removed.',
        (_limits->>'minute_remaining')::INTEGER - 1,
        (_limits->>'day_remaining')::INTEGER - 1
    );
END;
$$;

-- Execute permissions: both anon and authenticated may invoke the
-- RPCs; anon receives a structured LOGIN_REQUIRED response.
REVOKE ALL ON FUNCTION
    public._vote_request_id(),
    public._vote_error(TEXT, TEXT, INTEGER, UUID, UUID, TEXT),
    public._vote_authorize_write(UUID, UUID, TEXT),
    public._vote_check_limits(UUID, TEXT),
    public._vote_limits_remaining(UUID),
    public._vote_refresh_payload(UUID, UUID, TEXT, TEXT, INTEGER, INTEGER),
    public.my_votes(),
    public.set_vote(UUID, INTEGER, BOOLEAN),
    public.remove_vote(UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.my_votes(),
    public.set_vote(UUID, INTEGER, BOOLEAN),
    public.remove_vote(UUID)
TO anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public._vote_request_id(),
    public._vote_error(TEXT, TEXT, INTEGER, UUID, UUID, TEXT),
    public._vote_authorize_write(UUID, UUID, TEXT),
    public._vote_check_limits(UUID, TEXT),
    public._vote_limits_remaining(UUID),
    public._vote_refresh_payload(UUID, UUID, TEXT, TEXT, INTEGER, INTEGER)
TO authenticated;

COMMENT ON TABLE public.vote_action_events IS
    'Short-lived timestamps of accepted rating changes (vote/update/remove); rolling 1-minute/1-day limits enforced transactionally; purged after 48 hours.';
COMMENT ON FUNCTION public.my_votes() IS
    'Private personal vote history for active individuals; published products of approved brands only.';
COMMENT ON FUNCTION public.set_vote(UUID, INTEGER, BOOLEAN) IS
    'Atomic upsert of one rating (1-10) for active individuals on published products with tried confirmation, 20/min and 150/day transactional limits, abuse audit, spike flag and authoritative refresh.';
COMMENT ON FUNCTION public.remove_vote(UUID) IS
    'Idempotent vote removal for active individuals with transactional limits, abuse audit and authoritative refresh.';

-- +goose Down
-- SQL in this section is run when the migration is rolled back

DROP FUNCTION IF EXISTS public.remove_vote(UUID);
DROP FUNCTION IF EXISTS public.set_vote(UUID, INTEGER, BOOLEAN);
DROP FUNCTION IF EXISTS public.my_votes();
DROP FUNCTION IF EXISTS public._vote_refresh_payload(UUID, UUID, TEXT, TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public._vote_limits_remaining(UUID);
DROP FUNCTION IF EXISTS public._vote_check_limits(UUID, TEXT);
DROP FUNCTION IF EXISTS public._vote_authorize_write(UUID, UUID, TEXT);
DROP FUNCTION IF EXISTS public._vote_error(TEXT, TEXT, INTEGER, UUID, UUID, TEXT);
DROP FUNCTION IF EXISTS public._vote_request_id();
DROP TABLE IF EXISTS public.vote_action_events;
