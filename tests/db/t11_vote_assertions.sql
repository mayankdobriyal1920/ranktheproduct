-- T11 behavioural assertions for my_votes, set_vote, remove_vote.
-- Executed inside an isolated scratch database by run-t11-db-tests.sh.
\set ON_ERROR_STOP on

\echo '-- 1. Guest cannot mutate scores or read private history --'
BEGIN;
SET LOCAL ROLE anon;
DO $$
DECLARE r JSONB;
BEGIN
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 8, true);
  IF r->>'code' <> 'LOGIN_REQUIRED' OR (r->>'ok')::BOOLEAN THEN
    RAISE EXCEPTION 'FAIL guest set_vote: %', r;
  END IF;
  r := public.remove_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
  IF r->>'code' <> 'LOGIN_REQUIRED' OR (r->>'ok')::BOOLEAN THEN
    RAISE EXCEPTION 'FAIL guest remove_vote: %', r;
  END IF;
  r := public.my_votes();
  IF r->>'code' <> 'LOGIN_REQUIRED' OR (r->>'ok')::BOOLEAN THEN
    RAISE EXCEPTION 'FAIL guest my_votes: %', r;
  END IF;
  IF (SELECT COUNT(*) FROM public.votes) <> 0 THEN
    RAISE EXCEPTION 'FAIL guest mutated votes';
  END IF;
  RAISE NOTICE 'PASS: guests blocked with LOGIN_REQUIRED';
END $$;
COMMIT;

\echo '-- 2. Invalid scores, missing tried confirmation, null product --'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.current_user_id', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r JSONB; score INT;
BEGIN
  FOREACH score IN ARRAY ARRAY[-1, 0, 11, 100] LOOP
    r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', score, true);
    IF r->>'code' <> 'INVALID_INPUT' THEN RAISE EXCEPTION 'FAIL score %: %', score, r; END IF;
  END LOOP;
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', NULL, true);
  IF r->>'code' <> 'INVALID_INPUT' THEN RAISE EXCEPTION 'FAIL null score: %', r; END IF;
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 8, false);
  IF r->>'code' <> 'INVALID_INPUT' THEN RAISE EXCEPTION 'FAIL tried=false: %', r; END IF;
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 8, NULL);
  IF r->>'code' <> 'INVALID_INPUT' THEN RAISE EXCEPTION 'FAIL tried=null: %', r; END IF;
  r := public.set_vote(NULL, 8, true);
  IF r->>'code' <> 'INVALID_INPUT' THEN RAISE EXCEPTION 'FAIL null product: %', r; END IF;
  IF (SELECT COUNT(*) FROM public.votes) <> 0 THEN RAISE EXCEPTION 'FAIL invalid input mutated votes'; END IF;
  IF (SELECT COUNT(*) FROM public.action_log WHERE reason LIKE 'set_vote_denied_%') < 8 THEN
    RAISE EXCEPTION 'FAIL invalid input decisions not audited: %',
      (SELECT array_agg(reason) FROM public.action_log);
  END IF;
  RAISE NOTICE 'PASS: invalid scores, unconfirmed tried and null product rejected and audited';
END $$;
COMMIT;

\echo '-- 3. Unpublished product / hidden brand cannot be rated --'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.current_user_id', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r JSONB;
BEGIN
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd', 7, true);
  IF r->>'code' <> 'UNAVAILABLE' THEN RAISE EXCEPTION 'FAIL pending product: %', r; END IF;
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc', 7, true);
  IF r->>'code' <> 'UNAVAILABLE' THEN RAISE EXCEPTION 'FAIL pending brand: %', r; END IF;
  IF (SELECT COUNT(*) FROM public.votes) <> 0 THEN RAISE EXCEPTION 'FAIL unpublished product mutated'; END IF;
  IF (SELECT COUNT(*) FROM public.action_log WHERE reason = 'set_vote_denied_unpublished_product') <> 2 THEN
    RAISE EXCEPTION 'FAIL unpublished decisions not audited';
  END IF;
  RAISE NOTICE 'PASS: pending product and pending brand blocked with UNAVAILABLE';
END $$;
COMMIT;

\echo '-- 4. Brand, operator, inactive and suspended accounts cannot mutate --'
BEGIN;
SET LOCAL ROLE authenticated;
DO $$
DECLARE r JSONB; uid UUID;
BEGIN
  FOREACH uid IN ARRAY ARRAY[
    '22222222-2222-2222-2222-222222222222'::UUID, -- brand
    '33333333-3333-3333-3333-333333333333'::UUID, -- operator (profile says individual)
    '44444444-4444-4444-4444-444444444444'::UUID, -- inactive
    '55555555-5555-5555-5555-555555555555'::UUID  -- suspended
  ] LOOP
    PERFORM set_config('app.current_user_id', uid::TEXT, true);
    r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 9, true);
    IF r->>'code' <> 'FORBIDDEN' THEN RAISE EXCEPTION 'FAIL forbidden actor %: %', uid, r; END IF;
    r := public.remove_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
    IF r->>'code' <> 'FORBIDDEN' THEN RAISE EXCEPTION 'FAIL forbidden remove %: %', uid, r; END IF;
  END LOOP;
  IF (SELECT COUNT(*) FROM public.votes) <> 0 THEN RAISE EXCEPTION 'FAIL forbidden actor mutated votes'; END IF;
  RESET ROLE;
  IF (SELECT COUNT(*) FROM public.action_log WHERE reason LIKE 'set_vote_denied_%') < 4 THEN
    RAISE EXCEPTION 'FAIL forbidden decisions not audited';
  END IF;
  RAISE NOTICE 'PASS: brand, operator (precedence), inactive and suspended blocked and audited';
END $$;
COMMIT;

\echo '-- 5. Global voting switch disabled --'
BEGIN;
UPDATE public.settings SET voting_enabled = false;
SET LOCAL ROLE authenticated;
SELECT set_config('app.current_user_id', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r JSONB;
BEGIN
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 8, true);
  IF r->>'code' <> 'VOTING_DISABLED' THEN RAISE EXCEPTION 'FAIL disabled voting: %', r; END IF;
  r := public.remove_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
  IF r->>'code' <> 'VOTING_DISABLED' THEN RAISE EXCEPTION 'FAIL disabled remove: %', r; END IF;
  IF (SELECT COUNT(*) FROM public.votes) <> 0 THEN RAISE EXCEPTION 'FAIL disabled voting mutated'; END IF;
  IF (SELECT COUNT(*) FROM public.action_log WHERE reason LIKE '%_denied_voting_disabled') <> 2 THEN
    RAISE EXCEPTION 'FAIL disabled voting decisions not audited';
  END IF;
  RAISE NOTICE 'PASS: disabled voting blocks save and remove and audits decision';
END $$;
COMMIT;
UPDATE public.settings SET voting_enabled = true;

\echo '-- 6. Save, idempotent repeat, edit, remove twice, refresh payload --'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.current_user_id', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r JSONB;
BEGIN
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 8, true);
  IF NOT (r->>'ok')::BOOLEAN OR r->>'status' <> 'created' OR (r->>'vote_count')::INT <> 1
     OR (r->>'my_vote')::INT <> 8 OR (r->>'global_rank')::INT <> 1
     OR (r->>'display_text') <> '8.0 Provisional'
     OR (SELECT SUM((x->>'count')::INT) FROM jsonb_array_elements(r->'distribution') x) <> 1 THEN
    RAISE EXCEPTION 'FAIL create payload: %', r;
  END IF;

  -- Same score again: unchanged, one vote, no quota burn
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 8, true);
  IF r->>'status' <> 'unchanged' OR (SELECT COUNT(*) FROM public.votes) <> 1
     OR (SELECT COUNT(*) FROM public.vote_action_events) <> 1 THEN
    RAISE EXCEPTION 'FAIL idempotent repeat: %', r;
  END IF;

  -- Edit: count stays 1, weighted score and mean refresh
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 10, true);
  IF r->>'status' <> 'updated' OR (r->>'vote_count')::INT <> 1
     OR (r->>'ordinary_mean')::NUMERIC <> 10.0
     OR (r->>'weighted_score')::NUMERIC <> 65.0 / 11.0 THEN
    RAISE EXCEPTION 'FAIL edit payload: %', r;
  END IF;
  IF (SELECT COUNT(*) FROM public.votes WHERE user_id = '11111111-1111-1111-1111-111111111111') <> 1 THEN
    RAISE EXCEPTION 'FAIL edit created duplicate vote';
  END IF;

  -- Remove twice: safe, idempotent, no quota burn on second call
  r := public.remove_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
  IF r->>'status' <> 'removed' OR (r->>'vote_count')::INT <> 0
     OR (r->>'display_text') <> 'No ratings yet' OR (r->>'my_vote')::TEXT <> 'null' THEN
    RAISE EXCEPTION 'FAIL remove payload: %', r;
  END IF;
  r := public.remove_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
  IF NOT (r->>'ok')::BOOLEAN OR r->>'status' <> 'already_absent'
     OR (SELECT COUNT(*) FROM public.vote_action_events) <> 3 THEN
    RAISE EXCEPTION 'FAIL second remove: %', r;
  END IF;

  r := public.my_votes();
  IF NOT (r->>'ok')::BOOLEAN OR (r->>'count')::INT <> 0 THEN
    RAISE EXCEPTION 'FAIL my_votes after removal: %', r;
  END IF;
  RAISE NOTICE 'PASS: create, idempotent repeat, edit, double remove and authoritative refresh';
END $$;
COMMIT;

DELETE FROM public.vote_action_events;
DELETE FROM public.votes;
DELETE FROM public.action_log;

\echo '-- 7. Direct table writes are blocked (RPCs are the only write path) --'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.current_user_id', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  BEGIN
    INSERT INTO public.votes (user_id, product_id, score)
    VALUES ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 7);
    RAISE EXCEPTION 'FAIL direct INSERT into votes succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: direct INSERT into votes blocked';
  END;
  BEGIN
    INSERT INTO public.action_log (actor_id, action, reason)
    VALUES ('11111111-1111-1111-1111-111111111111', 'vote', 'forged');
    RAISE EXCEPTION 'FAIL direct INSERT into action_log succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: direct INSERT into action_log blocked';
  END;
END $$;
COMMIT;

\echo '-- 8. 20/21 rolling-minute limit and expiry --'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.current_user_id', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE i INT; r JSONB;
BEGIN
  FOR i IN 1..20 LOOP
    r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', (i % 10) + 1, true);
    IF NOT (r->>'ok')::BOOLEAN THEN RAISE EXCEPTION 'FAIL 20 changes: iteration %: %', i, r; END IF;
  END LOOP;
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 8, true);
  IF r->>'code' <> 'RATE_LIMITED' OR (r->>'retry_after_seconds')::INT < 1
     OR (SELECT COUNT(*) FROM public.vote_action_events) <> 20 THEN
    RAISE EXCEPTION 'FAIL 21st change: %', r;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.action_log WHERE reason = 'set_vote_limited_minute') THEN
    RAISE EXCEPTION 'FAIL minute limit abuse not audited';
  END IF;
  RAISE NOTICE 'PASS: 20 accepted, 21st blocked with retry_after_seconds and audited';
END $$;
COMMIT;

-- Simulate expiry of the rolling 1-minute window
UPDATE public.vote_action_events
SET created_at = now() - INTERVAL '61 seconds'
WHERE user_id = '11111111-1111-1111-1111-111111111111';

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.current_user_id', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r JSONB;
BEGIN
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 6, true);
  IF NOT (r->>'ok')::BOOLEAN OR (r->>'minute_remaining')::INT <> 19 THEN
    RAISE EXCEPTION 'FAIL after minute expiry: %', r;
  END IF;
  RAISE NOTICE 'PASS: rolling minute window expires and quota restores';
END $$;
COMMIT;

DELETE FROM public.vote_action_events;

\echo '-- 9. 150/151 rolling-day limit and expiry --'
BEGIN;
-- 150 real changes, all older than 1 minute but inside the 24h window
INSERT INTO public.vote_action_events (user_id, product_id, action, created_at)
SELECT '11111111-1111-1111-1111-111111111111',
       'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
       'update'::public.rate_event_type,
       now() - INTERVAL '10 minutes' - (g || ' seconds')::INTERVAL
FROM generate_series(0, 149) g;
SET LOCAL ROLE authenticated;
SELECT set_config('app.current_user_id', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r JSONB;
BEGIN
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 9, true);
  IF r->>'code' <> 'RATE_LIMITED'
     OR (r->>'retry_after_seconds')::INT <= 0
     OR (r->>'message') NOT LIKE '%150 rating changes per day%' THEN
    RAISE EXCEPTION 'FAIL 151st change: %', r;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.action_log WHERE reason = 'set_vote_limited_day') THEN
    RAISE EXCEPTION 'FAIL day limit abuse not audited';
  END IF;
  IF (SELECT COUNT(*) FROM public.vote_action_events) <> 150 THEN
    RAISE EXCEPTION 'FAIL rejected attempt consumed quota';
  END IF;
  RAISE NOTICE 'PASS: 150 accepted, 151st blocked with daily retry message and audited';
END $$;
COMMIT;

UPDATE public.vote_action_events
SET created_at = now() - INTERVAL '25 hours'
WHERE user_id = '11111111-1111-1111-1111-111111111111';

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('app.current_user_id', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r JSONB;
BEGIN
  r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 9, true);
  IF NOT (r->>'ok')::BOOLEAN OR (r->>'day_remaining')::INT <> 149 THEN
    RAISE EXCEPTION 'FAIL after day expiry: %', r;
  END IF;
  RAISE NOTICE 'PASS: rolling day window expires and quota restores';
END $$;
COMMIT;

\echo '-- 10. my_votes private history, published products only --'
BEGIN;
-- Hidden product vote inserted by trusted fixture; must not appear in personal history
INSERT INTO public.votes (user_id, product_id, score)
VALUES ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc', 3);
SET LOCAL ROLE authenticated;
SELECT set_config('app.current_user_id', '11111111-1111-1111-1111-111111111111', true);
DO $$
DECLARE r JSONB;
BEGIN
  r := public.my_votes();
  IF NOT (r->>'ok')::BOOLEAN OR (r->>'count')::INT <> 1
     OR (r->'votes'->0->>'product_id') <> 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
     OR (r->'votes'->0->>'score')::INT <> 9 THEN
    RAISE EXCEPTION 'FAIL my_votes projection: %', r;
  END IF;
  PERFORM set_config('app.current_user_id', '22222222-2222-2222-2222-222222222222', true);
  r := public.my_votes();
  IF r->>'code' <> 'FORBIDDEN' THEN RAISE EXCEPTION 'FAIL brand my_votes: %', r; END IF;
  RAISE NOTICE 'PASS: my_votes returns private history for published products only';
END $$;
COMMIT;

\echo '-- 11. 25-new-ratings spike flag (audit only, never removes votes) --'
BEGIN;
INSERT INTO auth.users (id, email)
SELECT gen_random_uuid(), 'spike' || g || '@example.test' FROM generate_series(1, 25) g;
INSERT INTO public.profiles (id, role)
SELECT id, 'individual' FROM auth.users WHERE email LIKE 'spike%@example.test';
DO $$
DECLARE uid UUID; r JSONB; spike_ids UUID[];
BEGIN
  SELECT array_agg(id) INTO spike_ids FROM public.profiles
  WHERE id NOT IN (
    '11111111-1111-1111-1111-111111111111',
    '11111111-1111-1111-1111-111111111112',
    '22222222-2222-2222-2222-222222222222',
    '33333333-3333-3333-3333-333333333333',
    '44444444-4444-4444-4444-444444444444',
    '55555555-5555-5555-5555-555555555555'
  );
  SET LOCAL ROLE authenticated;
  FOREACH uid IN ARRAY spike_ids LOOP
    PERFORM set_config('app.current_user_id', uid::TEXT, true);
    r := public.set_vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 7, true);
    IF NOT (r->>'ok')::BOOLEAN THEN RAISE EXCEPTION 'FAIL spike vote: %', r; END IF;
  END LOOP;
  RESET ROLE;
  IF (SELECT COUNT(*) FROM public.action_log
      WHERE reason = 'vote_spike_flagged_for_review'
        AND object_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') <> 1 THEN
    RAISE EXCEPTION 'FAIL spike not flagged exactly once';
  END IF;
  IF (SELECT COUNT(*) FROM public.votes WHERE product_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') < 25 THEN
    RAISE EXCEPTION 'FAIL spike removed votes';
  END IF;
  RAISE NOTICE 'PASS: 25-new-rating spike flagged once for review without removing votes';
END $$;
COMMIT;
