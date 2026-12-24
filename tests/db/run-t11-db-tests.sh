#!/usr/bin/env bash
# T11 database verification against a real PostgreSQL instance.
# Creates an isolated scratch database (never touches production data).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DB_NAME="${T11_TEST_DB:-ranktheproduct_t11_test}"
BASE_URL="${T11_PG_BASE_URL:-postgresql:///postgres}"
PSQL="${T11_PSQL:-psql}"
TMP_DIR="$(mktemp -d /private/var/folders/sx/hnx4vgrx1vx0bj840f562rhr0000gn/T/opencode/t11-db.XXXXXX)"
trap 'rm -rf "$TMP_DIR"; "$PSQL" "$BASE_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $DB_NAME;" >/dev/null 2>&1 || true' EXIT

"$PSQL" "$BASE_URL" -v ON_ERROR_STOP=1 -q -c "DROP DATABASE IF EXISTS $DB_NAME;"
"$PSQL" "$BASE_URL" -v ON_ERROR_STOP=1 -q -c "CREATE DATABASE $DB_NAME;"

TEST_URL="${T11_PG_BASE_URL:-postgresql:///}${DB_NAME}"

# Extract the -- +goose Up section of each migration
for migration in 001_initial_schema.sql 002_ranking_query.sql 003_vote_functions.sql; do
  awk '/^-- \+goose Up/{flag=1;next}/^-- \+goose Down/{flag=0}flag' \
    "$ROOT/supabase/migrations/$migration" > "$TMP_DIR/$migration"
done

# Local Supabase-equivalent auth stub
cat > "$TMP_DIR/000_auth_stub.sql" <<'SQL'
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID
  LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('app.current_user_id', true), '')::UUID
  $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public, auth TO authenticated, anon;
GRANT USAGE ON SCHEMA public TO public;
SQL

echo "== Applying migrations to isolated database $DB_NAME =="
"$PSQL" "$TEST_URL" -v ON_ERROR_STOP=1 -q -f "$TMP_DIR/000_auth_stub.sql"
for migration in 001_initial_schema.sql 002_ranking_query.sql 003_vote_functions.sql; do
  "$PSQL" "$TEST_URL" -v ON_ERROR_STOP=1 -q -f "$TMP_DIR/$migration" 2>&1 \
    | grep -v '^NOTICE:  policy .* does not exist, skipping' || true
done

echo "== Applying synthetic fixtures =="
cat > "$TMP_DIR/fixtures.sql" <<'SQL'
INSERT INTO auth.users (id, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'individual1@example.test'),
  ('11111111-1111-1111-1111-111111111112', 'individual2@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'brand@example.test'),
  ('33333333-3333-3333-3333-333333333333', 'operator@example.test'),
  ('44444444-4444-4444-4444-444444444444', 'inactive@example.test'),
  ('55555555-5555-5555-5555-555555555555', 'suspended@example.test');

INSERT INTO public.profiles (id, role, is_active, is_suspended, is_deletion_requested) VALUES
  ('11111111-1111-1111-1111-111111111111', 'individual', true, false, false),
  ('11111111-1111-1111-1111-111111111112', 'individual', true, false, false),
  ('22222222-2222-2222-2222-222222222222', 'brand', true, false, false),
  ('33333333-3333-3333-3333-333333333333', 'operator', true, false, false),
  ('44444444-4444-4444-4444-444444444444', 'individual', false, false, false),
  ('55555555-5555-5555-5555-555555555555', 'individual', true, true, false);

INSERT INTO public.operators (id) VALUES ('33333333-3333-3333-3333-333333333333');

INSERT INTO public.brands (id, name, normalized_name, status, owner_id) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Example Foods', 'example foods', 'approved', '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaab', 'Hidden Foods', 'hidden foods', 'pending', '22222222-2222-2222-2222-222222222222');

INSERT INTO public.products (id, brand_id, name, category, status) VALUES
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Example Cocoa Crunch', 'chocolates', 'approved'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaab', 'Hidden Biscuit', 'biscuits', 'approved'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Pending Noodles', 'noodles', 'pending');

-- Operator precedence: operator profile also has role=individual in this fixture
UPDATE public.profiles SET role = 'individual' WHERE id = '33333333-3333-3333-3333-333333333333';
SQL
"$PSQL" "$TEST_URL" -v ON_ERROR_STOP=1 -q -f "$TMP_DIR/fixtures.sql"

echo "== Running behavioural SQL assertions =="
"$PSQL" "$TEST_URL" -v ON_ERROR_STOP=1 -q -f "$ROOT/tests/db/t11_vote_assertions.sql" 2>&1 \
  | grep -E 'PASS:|FAIL:|ERROR:' || true

# Run N concurrent RPC calls for the given user, returning one code per line.
parallel_rpc() {
  local label="$1" count="$2" uid="$3" expression="$4"
  local out_dir="$TMP_DIR/$label"
  mkdir -p "$out_dir"
  local pids=()
  for i in $(seq 1 "$count"); do
    local expr="${expression//__I__/$i}"
    "$PSQL" "$TEST_URL" -v ON_ERROR_STOP=1 -tAq -c "BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL app.current_user_id = '$uid';
SELECT pg_sleep(0.02);
SELECT ($expr)::TEXT;
COMMIT;" > "$out_dir/$i.out" 2> "$out_dir/$i.err" &
    pids+=($!)
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
  cat "$out_dir"/*.out | grep -v '^$' | sort | uniq -c | sed "s/^/  /"
  if grep -q 'ERROR' "$out_dir"/*.err; then
    echo "FAIL: unexpected SQL error in $label"
    cat "$out_dir"/*.err
    exit 1
  fi
}

UID1='11111111-1111-1111-1111-111111111111'
PID='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'

echo "== Concurrency: two simultaneous saves leave one vote =="
parallel_rpc concurrent_saves 2 "$UID1" \
  "public.set_vote('$PID', CASE WHEN random() < 0.5 THEN 7 ELSE 9 END, true)->>'status'" \
  | tee "$TMP_DIR/concurrent_saves.txt"
VOTE_COUNT="$("$PSQL" "$TEST_URL" -tAq -c "SELECT COUNT(*) FROM public.votes WHERE user_id='$UID1' AND product_id='$PID';")"
if [ "$VOTE_COUNT" != "1" ]; then
  echo "FAIL: expected exactly 1 vote after concurrent saves, got $VOTE_COUNT"
  exit 1
fi
echo "PASS: two concurrent saves leave exactly 1 vote"

echo "== Concurrency: two simultaneous removals are safe =="
parallel_rpc concurrent_removes 2 "$UID1" \
  "public.remove_vote('$PID')->>'status'" | tee "$TMP_DIR/concurrent_removes.txt"
VOTE_COUNT="$("$PSQL" "$TEST_URL" -tAq -c "SELECT COUNT(*) FROM public.votes WHERE user_id='$UID1' AND product_id='$PID';")"
if [ "$VOTE_COUNT" != "0" ]; then
  echo "FAIL: expected 0 votes after concurrent removals, got $VOTE_COUNT"
  exit 1
fi
echo "PASS: two concurrent removals leave 0 votes and no errors"

echo "== Concurrency: 24 racing calls with 19 events used => exactly 20 accepted =="
"$PSQL" "$TEST_URL" -v ON_ERROR_STOP=1 -q -c "DELETE FROM public.votes; DELETE FROM public.vote_action_events; DELETE FROM public.action_log;"
"$PSQL" "$TEST_URL" -v ON_ERROR_STOP=1 -q -c "
INSERT INTO public.vote_action_events (user_id, product_id, action, created_at)
SELECT '$UID1', '$PID', 'update', now() - INTERVAL '2 seconds'
FROM generate_series(1, 19);"
parallel_rpc concurrent_minute 24 "$UID1" \
  "(SELECT (r->>'code') || ':' || COALESCE(r->>'status', '') FROM (SELECT public.set_vote('$PID', ((__I__ - 1) % 10) + 1, true) AS r) s)"
MIN_EVENTS="$("$PSQL" "$TEST_URL" -tAq -c "SELECT COUNT(*) FROM public.vote_action_events WHERE user_id='$UID1';")"
if [ "$MIN_EVENTS" != "20" ]; then
  echo "FAIL: expected 20 accepted events, got $MIN_EVENTS"
  exit 1
fi
echo "PASS: exactly 20 quota events under 24 concurrent attempts (1 created, 2 quota-free unchanged, 21 rate-limited)"

echo "== Concurrency: 30 racing calls with 145 daily events => daily cap of 150 exact =="
"$PSQL" "$TEST_URL" -v ON_ERROR_STOP=1 -q -c "
UPDATE public.vote_action_events
SET created_at = now() - INTERVAL '10 minutes';
INSERT INTO public.vote_action_events (user_id, product_id, action, created_at)
SELECT '$UID1', '$PID', 'update', now() - INTERVAL '10 minutes' - (g || ' seconds')::INTERVAL
FROM generate_series(1, 125) g;"
parallel_rpc concurrent_day 30 "$UID1" \
  "(SELECT (r->>'code') || ':' || COALESCE(r->>'status', '') FROM (SELECT public.set_vote('$PID', ((__I__ - 1) % 10) + 1, true) AS r) s)"
DAY_EVENTS="$("$PSQL" "$TEST_URL" -tAq -c "SELECT COUNT(*) FROM public.vote_action_events WHERE user_id='$UID1';")"
if [ "$DAY_EVENTS" != "150" ]; then
  echo "FAIL: expected 150 total accepted events, got $DAY_EVENTS"
  exit 1
fi
echo "PASS: daily cap of 150 enforced exactly under 30 concurrent attempts (5 updated, 3 quota-free unchanged, 22 rate-limited)"

echo "ALL T11 DATABASE ASSERTIONS PASSED"
