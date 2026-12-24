#!/usr/bin/env bash
# T12 database verification against a real PostgreSQL instance.
# Creates an isolated scratch database (never touches production data).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DB_NAME="${T12_TEST_DB:-ranktheproduct_t12_test}"
BASE_URL="${T12_PG_BASE_URL:-postgresql:///postgres}"
PSQL="${T12_PSQL:-psql}"
TMP_DIR="$(mktemp -d /private/var/folders/sx/hnx4vgrx1vx0bj840f562rhr0000gn/T/opencode/t12-db.XXXXXX)"
trap 'rm -rf "$TMP_DIR"; "$PSQL" "$BASE_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $DB_NAME;" >/dev/null 2>&1 || true' EXIT

"$PSQL" "$BASE_URL" -v ON_ERROR_STOP=1 -q -c "DROP DATABASE IF EXISTS $DB_NAME;"
"$PSQL" "$BASE_URL" -v ON_ERROR_STOP=1 -q -c "CREATE DATABASE $DB_NAME;"

TEST_URL="${T12_PG_BASE_URL:-postgresql:///}${DB_NAME}"

# Extract the -- +goose Up section of each migration
for migration in 001_initial_schema.sql 002_ranking_query.sql 003_vote_functions.sql 004_rating_interaction.sql; do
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
for migration in 001_initial_schema.sql 002_ranking_query.sql 003_vote_functions.sql 004_rating_interaction.sql; do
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

INSERT INTO public.products (id, brand_id, name, category, market, status) VALUES
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Example Cocoa Crunch', 'chocolates', 'global', 'approved'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaab', 'Hidden Biscuit', 'biscuits', 'global', 'approved'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Pending Noodles', 'noodles', 'global', 'pending'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbe', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Salted Crisps', 'snacks', 'global', 'approved'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbf', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Vanilla Waves', 'biscuits', 'global', 'approved');

-- Operator precedence: operator profile also has role=individual in this fixture
UPDATE public.profiles SET role = 'individual' WHERE id = '33333333-3333-3333-3333-333333333333';
SQL
"$PSQL" "$TEST_URL" -v ON_ERROR_STOP=1 -q -f "$TMP_DIR/fixtures.sql"

echo "== Running T12 behavioural SQL assertions =="
set +e
"$PSQL" "$TEST_URL" -v ON_ERROR_STOP=1 -q -f "$ROOT/tests/db/t12_rating_assertions.sql" > "$TMP_DIR/assertions.out" 2>&1
PSQL_STATUS=$?
set -e
grep -E 'PASS:|FAIL:|ERROR:' "$TMP_DIR/assertions.out" || true
if [ "$PSQL_STATUS" -ne 0 ]; then
  echo "T12 DATABASE ASSERTIONS FAILED (psql exit $PSQL_STATUS)"
  exit "$PSQL_STATUS"
fi

echo "ALL T12 DATABASE ASSERTIONS PASSED"
