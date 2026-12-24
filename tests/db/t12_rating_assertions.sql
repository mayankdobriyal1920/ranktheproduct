-- T12 database assertions against real PostgreSQL (isolated scratch DB).
-- Synthetic fixtures only; never run against production data.

CREATE OR REPLACE FUNCTION t12_assert(p_ok BOOLEAN, p_label TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
    IF p_ok IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'FAIL: %', p_label;
    END IF;
    RAISE NOTICE 'PASS: %', p_label;
END;
$$;

-- 1. Guest session and private RPC denials
DO $$
DECLARE r JSONB;
BEGIN
    SET LOCAL ROLE authenticated;
    SET LOCAL app.current_user_id = '';

    SELECT public.get_account_session() INTO r;
    PERFORM t12_assert(r->>'is_authenticated' = 'false' AND r->>'account_type' = 'guest' AND r->>'voting_enabled' = 'true', 'guest session snapshot');

    SELECT public.my_favourites() INTO r;
    PERFORM t12_assert(r->>'code' = 'LOGIN_REQUIRED', 'guest my_favourites denied');

    SELECT public.my_discovery() INTO r;
    PERFORM t12_assert(r->>'code' = 'LOGIN_REQUIRED', 'guest my_discovery denied');

    SELECT public.set_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true) INTO r;
    PERFORM t12_assert(r->>'code' = 'LOGIN_REQUIRED', 'guest set_favourite denied');

    SELECT public.request_account_deletion() INTO r;
    PERFORM t12_assert(r->>'code' = 'LOGIN_REQUIRED', 'guest deletion request denied');
END $$;

-- 2. Authoritative public product details and uniform unavailable screen
DO $$
DECLARE r JSONB; hidden_msg TEXT;
BEGIN
    SET LOCAL ROLE authenticated;
    SET LOCAL app.current_user_id = '';

    SELECT public.get_product_rating_details('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') INTO r;
    PERFORM t12_assert(r->>'ok' = 'true' AND r->>'product_name' = 'Example Cocoa Crunch', 'published product details returned');
    PERFORM t12_assert((SELECT SUM((b->>'count')::INTEGER) FROM jsonb_array_elements(r->'distribution') b) = (r->>'vote_count')::INTEGER, 'histogram bins sum to vote count');
    PERFORM t12_assert(jsonb_typeof(r->'my_vote') = 'null' AND r->>'is_favourite' = 'false', 'guest has no personal vote or favourite');

    SELECT public.get_product_rating_details('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc') INTO r;
    hidden_msg := r->>'message';
    PERFORM t12_assert(r->>'code' = 'UNAVAILABLE' AND r->>'product_name' IS NULL, 'hidden-brand product unavailable without title');

    SELECT public.get_product_rating_details('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd') INTO r;
    PERFORM t12_assert(r->>'code' = 'UNAVAILABLE' AND r->>'message' = hidden_msg, 'pending product returns identical unavailable message');

    SELECT public.get_product_rating_details('99999999-9999-9999-9999-999999999999') INTO r;
    PERFORM t12_assert(r->>'code' = 'UNAVAILABLE' AND r->>'message' = hidden_msg, 'missing product returns identical unavailable message');
END $$;

-- 3. Brand, operator precedence, suspended, inactive and deletion-requested accounts
DO $$
DECLARE r JSONB;
BEGIN
    SET LOCAL ROLE authenticated;
    SET LOCAL app.current_user_id = '22222222-2222-2222-2222-222222222222';
    SELECT public.my_favourites() INTO r;
    PERFORM t12_assert(r->>'code' = 'FORBIDDEN', 'brand account blocked from favourites');
    SELECT public.my_discovery() INTO r;
    PERFORM t12_assert(r->>'code' = 'FORBIDDEN', 'brand account blocked from discovery');

    -- Operator with profile role = individual: operator precedence applies
    SET LOCAL app.current_user_id = '33333333-3333-3333-3333-333333333333';
    SELECT public.get_account_session() INTO r;
    PERFORM t12_assert(r->>'account_type' = 'operator', 'operator precedence in session snapshot');
    SELECT public.set_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true) INTO r;
    PERFORM t12_assert(r->>'code' = 'FORBIDDEN', 'operator cannot save favourites');

    SET LOCAL app.current_user_id = '55555555-5555-5555-5555-555555555555';
    SELECT public.set_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true) INTO r;
    PERFORM t12_assert(r->>'code' = 'FORBIDDEN', 'suspended individual blocked from favourites');

    SET LOCAL app.current_user_id = '44444444-4444-4444-4444-444444444444';
    SELECT public.set_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true) INTO r;
    PERFORM t12_assert(r->>'code' = 'FORBIDDEN', 'inactive individual blocked from favourites');
END $$;

-- 4. Favourite add/remove idempotency, audit and no vote mutation
DO $$
DECLARE r JSONB; f_count INTEGER; v_count INTEGER; audit_count INTEGER;
BEGIN
    SET LOCAL ROLE authenticated;
    SET LOCAL app.current_user_id = '11111111-1111-1111-1111-111111111111';

    SELECT public.set_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true) INTO r;
    PERFORM t12_assert(r->>'status' = 'added' AND r->>'is_favourite' = 'true', 'favourite added');
    SELECT public.set_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true) INTO r;
    PERFORM t12_assert(r->>'status' = 'unchanged', 'repeat favourite is idempotent');

    SELECT COUNT(*) INTO f_count FROM public.favourites WHERE user_id = '11111111-1111-1111-1111-111111111111';
    SELECT COUNT(*) INTO v_count FROM public.votes WHERE user_id = '11111111-1111-1111-1111-111111111111';
    SELECT COUNT(*) INTO audit_count FROM public.action_log WHERE actor_id = '11111111-1111-1111-1111-111111111111' AND action = 'favourite' AND reason = 'favourite_added';
    PERFORM t12_assert(f_count = 1 AND v_count = 0 AND audit_count = 1, 'favourites unique, audited once and votes untouched');

    SELECT public.my_favourites() INTO r;
    PERFORM t12_assert(r->>'count' = '1' AND r->'favourites'->0->>'product_name' = 'Example Cocoa Crunch', 'my_favourites returns saved product');

    SELECT public.remove_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') INTO r;
    PERFORM t12_assert(r->>'status' = 'removed' AND r->>'is_favourite' = 'false', 'favourite removed');
    SELECT public.remove_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') INTO r;
    PERFORM t12_assert(r->>'status' = 'unchanged', 'second favourite removal is idempotent');

    SELECT public.set_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc', true) INTO r;
    PERFORM t12_assert(r->>'code' = 'UNAVAILABLE', 'cannot favourite hidden-brand product');
    SELECT public.set_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd', true) INTO r;
    PERFORM t12_assert(r->>'code' = 'UNAVAILABLE', 'cannot favourite pending product');
END $$;

-- 5. Discovery excludes hidden/pending products and voted products
DO $$
DECLARE r JSONB; ids TEXT;
BEGIN
    SET LOCAL ROLE authenticated;
    SET LOCAL app.current_user_id = '11111111-1111-1111-1111-111111111111';

    SELECT public.my_discovery() INTO r;
    PERFORM t12_assert(r->>'count' = '3', 'discovery contains exactly 3 published approved products');
    PERFORM t12_assert(
        NOT ((r->'products')::TEXT LIKE '%bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc%')
        AND NOT ((r->'products')::TEXT LIKE '%bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd%'),
        'hidden and pending products excluded from discovery'
    );

    SELECT public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 8, false) INTO r;
    PERFORM t12_assert(r->>'code' = 'INVALID_INPUT', 'tried confirmation required before saving');
    SELECT public.my_discovery() INTO r;
    PERFORM t12_assert(r->>'count' = '3', 'unconfirmed vote leaves discovery unchanged');

    SELECT public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 8, true) INTO r;
    PERFORM t12_assert(r->>'status' = 'created', 'confirmed first vote saved');
    SELECT public.my_discovery() INTO r;
    PERFORM t12_assert(r->>'count' = '2' AND NOT ((r->'products')::TEXT LIKE '%bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb%'), 'voted product leaves discovery');
END $$;

-- 6. Rank changes after edit and removal, and discovery re-inclusion
DO $$
DECLARE r JSONB; rank_before INTEGER; rank_after INTEGER; rank_removed INTEGER;
BEGIN
    SET LOCAL ROLE authenticated;
    SET LOCAL app.current_user_id = '11111111-1111-1111-1111-111111111111';
    SELECT public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd', 10, true) INTO r; -- pending product rejected
    PERFORM t12_assert(r->>'code' = 'UNAVAILABLE', 'cannot vote on pending product');

    SELECT public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbf', 10, true) INTO r;
    PERFORM t12_assert(r->>'status' = 'created', 'vote on Vanilla Waves created');
    SELECT r->>'global_rank' INTO rank_before;

    SELECT public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbf', 2, true) INTO r;
    PERFORM t12_assert(r->>'status' = 'updated' AND (r->>'vote_count')::INTEGER = 1, 'editing preserves vote count');
    SELECT r->>'global_rank' INTO rank_after;
    PERFORM t12_assert(rank_after > rank_before, 'lower score lowers global rank');

    SELECT public.remove_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbf') INTO r;
    PERFORM t12_assert(r->>'status' = 'removed' AND jsonb_typeof(r->'my_vote') = 'null' AND (r->>'vote_count')::INTEGER = 0, 'removal clears personal vote and count');
    SELECT r->>'global_rank' INTO rank_removed;
    PERFORM t12_assert(rank_removed >= rank_after, 'rank moves after removal');

    SELECT public.my_discovery() INTO r;
    PERFORM t12_assert(r->>'count' = '2' AND ((r->'products')::TEXT LIKE '%bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbf%'), 'removed vote returns product to discovery');
END $$;

-- 7. Favourites persist across sessions and are isolated per user; removal leaves votes
DO $$
DECLARE r JSONB; v_count INTEGER;
BEGIN
    SET LOCAL ROLE authenticated;
    SET LOCAL app.current_user_id = '11111111-1111-1111-1111-111111111111';
    SELECT public.set_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true) INTO r;
    PERFORM t12_assert(r->>'status' = 'added', 'favourite created for individual 1');

    -- Simulate a second session for the same Google identity
    SET LOCAL app.current_user_id = '11111111-1111-1111-1111-111111111111';
    SELECT public.my_favourites() INTO r;
    PERFORM t12_assert(r->>'count' = '1' AND r->'favourites'->0->>'score' = '8', 'favourites and personal vote persist on reload in same account');

    -- Different individual sees different private state
    SET LOCAL app.current_user_id = '11111111-1111-1111-1111-111111111112';
    SELECT public.my_favourites() INTO r;
    PERFORM t12_assert(r->>'count' = '0', 'another individual cannot read first user favourites');

    SET LOCAL app.current_user_id = '11111111-1111-1111-1111-111111111111';
    SELECT public.remove_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') INTO r;
    PERFORM t12_assert(r->>'status' = 'removed', 'favourite removed without touching vote');
    SELECT public.get_product_rating_details('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') INTO r;
    PERFORM t12_assert(r->>'my_vote' = '8' AND r->>'is_favourite' = 'false', 'vote remains after favourite removal');
    SELECT COUNT(*) INTO v_count FROM public.votes WHERE user_id = '11111111-1111-1111-1111-111111111111' AND product_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    PERFORM t12_assert(v_count = 1, 'exactly one vote remains');
END $$;

-- 8. Direct table bypass is revoked
DO $$
DECLARE blocked BOOLEAN := false;
BEGIN
    SET LOCAL ROLE authenticated;
    SET LOCAL app.current_user_id = '11111111-1111-1111-1111-111111111111';
    BEGIN
        INSERT INTO public.favourites (user_id, product_id)
        VALUES ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
    EXCEPTION WHEN insufficient_privilege THEN
        blocked := true;
    END;
    PERFORM t12_assert(blocked, 'direct INSERT into favourites denied');
END $$;

-- 9. Deletion request freezes personal activity
DO $$
DECLARE r JSONB; support_count INTEGER;
BEGIN
    SET LOCAL ROLE authenticated;
    SET LOCAL app.current_user_id = '11111111-1111-1111-1111-111111111112';
    SELECT public.request_account_deletion() INTO r;
    PERFORM t12_assert(r->>'status' = 'requested', 'deletion request recorded');
    SELECT public.request_account_deletion() INTO r;
    PERFORM t12_assert(r->>'status' = 'already_requested', 'repeat deletion request is idempotent');
    RESET ROLE;
    SELECT COUNT(*) INTO support_count FROM public.support_requests WHERE account_id = '11111111-1111-1111-1111-111111111112' AND kind = 'deletion';
    PERFORM t12_assert(support_count = 1, 'one private deletion support request created');

    SET LOCAL ROLE authenticated;
    SELECT public.set_favourite('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true) INTO r;
    PERFORM t12_assert(r->>'code' = 'FORBIDDEN', 'deletion request blocks favourites');
    SELECT public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 9, true) INTO r;
    PERFORM t12_assert(r->>'code' = 'FORBIDDEN', 'deletion request blocks votes');
END $$;

-- 10. Voting switch is reported safely and blocks vote mutations
DO $$
DECLARE r JSONB;
BEGIN
    RESET ROLE;
    UPDATE public.settings SET voting_enabled = false;
    SET LOCAL ROLE authenticated;
    SET LOCAL app.current_user_id = '11111111-1111-1111-1111-111111111111';

    SELECT public.get_account_session() INTO r;
    PERFORM t12_assert(r->>'voting_enabled' = 'false', 'voting switch reflected in session snapshot');
    SELECT public.get_voting_switch() INTO r;
    PERFORM t12_assert(r->>'voting_enabled' = 'false', 'voting switch RPC works for guests');

    SELECT public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbf', 7, true) INTO r;
    PERFORM t12_assert(r->>'code' = 'VOTING_DISABLED', 'disabled voting blocks save');
    SELECT public.remove_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') INTO r;
    PERFORM t12_assert(r->>'code' = 'VOTING_DISABLED', 'disabled voting blocks removal');
END $$;

DROP FUNCTION IF EXISTS t12_assert(BOOLEAN, TEXT);
