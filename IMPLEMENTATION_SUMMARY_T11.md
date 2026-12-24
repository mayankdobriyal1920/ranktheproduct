# T11 · Vote functions implementation - COMPLETION REPORT

## Identity

| Field | Value |
|-------|-------|
| Task ID | T11 · Vote functions |
| Revision | `003_vote_functions.sql` (git working tree) |
| Date | 24 December 2026 |
| Responsible | Subagent (OpenCode) |
| Decision | **PASS** |

---

## 1. Implementation

### RPC functions (`supabase/migrations/003_vote_functions.sql`)

| Function | Signature | Purpose |
|----------|-----------|---------|
| `my_votes()` | `() -> JSONB` | Private personal vote history for active individuals; published products of approved brands only, including favourite flag. |
| `set_vote` | `(p_product UUID, p_score INTEGER, p_tried BOOLEAN DEFAULT false) -> JSONB` | Atomic upsert (`ON CONFLICT (user_id, product_id) DO UPDATE`) of one rating, with full validation, transactional rolling limits, abuse audit and authoritative refresh. |
| `remove_vote` | `(p_product UUID) -> JSONB` | Idempotent removal; a second call returns `already_absent` without consuming quota. |

Internal SQL helpers: `_vote_request_id`, `_vote_error` (commits `action_log` audit for abuse decisions), `_vote_authorize_write` (locks `profiles` row `FOR UPDATE` to serialize a user's changes), `_vote_check_limits`, `_vote_limits_remaining`, `_vote_refresh_payload` (recomputes weighted score, ordinary mean, provisional state, display text, global rank, 10-bin distribution and personal vote from committed rows after every mutation).

### Guards and limits

- Active individual with `is_active = true`, `is_suspended = false`, `is_deletion_requested = false`, and not in `operators` (operator precedence).
- Published target: `products.status = 'approved'` and `brands.status = 'approved'`.
- Integer score 1–10, explicit `tried = true` confirmation, valid product UUID.
- Global `settings.voting_enabled` switch blocks both save and remove.
- Transactional rolling counters via `public.vote_action_events`: **20 changes / rolling minute** and **150 changes / rolling day** per account. Profile row lock serializes concurrent attempts; rejected attempts consume no quota.
- Audit: normal decisions (`vote_created`, `vote_updated`, `vote_removed`) and abuse decisions (`*_denied_*`, `*_limited_minute`, `*_limited_day`) written to `action_log`. 25 new ratings on one product in 10 minutes triggers one `vote_spike_flagged_for_review` entry without removing votes.
- Direct writes to `votes`, `action_log`, `rate_events` and `vote_action_events` revoked from `anon`/`authenticated`; RLS restricts `votes` to own rows and `action_log` to own actor or operators. All mutations go through the SECURITY DEFINER RPCs.
- Stable error codes: `LOGIN_REQUIRED`, `FORBIDDEN`, `INVALID_INPUT`, `UNAVAILABLE`, `VOTING_DISABLED`, `RATE_LIMITED`, `RETRYABLE`, each with an actionable message, `retry_after_seconds` where applicable, and `request_id`. No raw SQL or provider errors are returned.

### Validated server actions and wrappers

| File | Role |
|------|------|
| `src/lib/domain/votes.ts` | Pure validation (`validateSetVoteInput`, `validateRemoveVoteInput`), constants, stable error codes, safe messages, HTTP status mapping. |
| `src/lib/server/vote-actions.ts` | `'use server'` actions `setVoteAction`, `removeVoteAction`, `myVotesAction`; wrap SQL RPCs and call `revalidatePath` for `/`, `/api/products`, `/p/[id]`, `/p/[id]/vote`, `/b/[brandId]`, `/me`, `/me/favourites`, `/me/discover`, `/api/votes/my-vote` after commit. |
| `src/lib/server/rpc-helpers.ts` | `rpcSetVote`, `rpcRemoveVote`, `rpcGetMyVote` rewritten to call the SQL RPCs; in-memory rate limiter removed. |
| `src/app/api/votes/route.ts`, `src/app/api/votes/remove/route.ts`, `src/app/api/votes/my-vote/route.ts` | Origin-validated Route Handlers returning the stable code/message/retry/request_id contract. |

### Pre-existing SQL syntax fixes required to apply the migration chain

Verified against PostgreSQL 18.4; three earlier migration statements were invalid SQL and were corrected minimally:

- `supabase/migrations/001_initial_schema.sql`: `tsrange(timestamptz, ...)` → `tstzrange(...)`; `GRANT ALL ON ALL TABLES IN PUBLIC` → `IN SCHEMA public`.
- `supabase/migrations/002_ranking_query.sql`: removed unused invalid `_vote_threshold ALIAS FOR 5;`; removed one extra `)` in `list_products_with_rank` search predicate.

Test-infrastructure fixes: `vitest.config.ts` gained the `@` alias and excluded `tests/e2e/**` (Playwright-owned); minimal type/lint fixes in `src/lib/__tests__/auth-callback.test.ts` and `tests/e2e/auth-onboarding.test.ts` unblocked `npm run typecheck`.

---

## 2. Verification

### Commands run and observed results

| Command | Result |
|---------|--------|
| `npm run test:db:t11` (`bash tests/db/run-t11-db-tests.sh`) | **PASS** — 16 sequential SQL assertions + 4 concurrency scenarios against real PostgreSQL 18.4 in an isolated scratch DB (`ranktheproduct_t11_test`, dropped on exit). |
| `npm run test` | **PASS** — 9 files, 53 tests (including 14 new T11 tests in `src/lib/__tests__/t11-votes.test.ts`). |
| `npm run typecheck` | **PASS** — 0 errors. |
| `npx eslint <T11 TS files>` | **PASS** — 0 errors/warnings in all T11 TypeScript files. |
| `npm run build` | **PASS** — compiled and generated 16 static/dynamic pages. |
| `npm run lint` | **FAIL (pre-existing)** — 9 errors and 91 warnings in untouched T01–T10 files (`playwright.config.ts`, page components, `src/test/setup.ts`, `tests/e2e/auth-onboarding.test.ts`). No T11 file contributes an error or warning. |

### Acceptance check results

| Requirement | Evidence |
|-------------|----------|
| Two concurrent saves leave one vote | `1 updated`, `1 unchanged`; `COUNT(votes) = 1`. |
| Editing preserves count | `vote_count = 1`, weighted score `(10+55)/(1+10)`, mean `10.0`, refreshed distribution. |
| Removing twice is safe | Sequential: `removed` then `already_absent`; concurrent: `removed` + `already_absent`, 0 votes, no errors. |
| Disabled voting, invalid scores, guests, brands, operators | All blocked with `VOTING_DISABLED`, `INVALID_INPUT`, `LOGIN_REQUIRED`, `FORBIDDEN`; 0 rows mutated; denials audited in `action_log`. Operator precedence verified with profile role = individual. |
| 20/21 rolling minute + concurrent + expiry | 20 accepted, 21st `RATE_LIMITED` with `retry_after_seconds` and `set_vote_limited_minute` audit; after backdating events >60 s, quota restored. Under 24 concurrent attempts with 19 events used: exactly 20 quota events (1 created, 2 quota-free unchanged, 21 rate-limited). |
| 150/151 rolling day + concurrent + expiry | 150 accepted, 151st `RATE_LIMITED` with daily message and `set_vote_limited_day` audit; after backdating >24 h, quota restored. Under 30 concurrent attempts with 145 daily events: cap of 150 exact (5 updated, 3 quota-free unchanged, 22 rate-limited). |
| Abuse audit | Audit rows committed for all denied/limited decisions; 25-new-rating spike flagged once for review without deleting votes. |
| Direct table bypass | Direct `INSERT` into `votes` and `action_log` as `authenticated` fails with `insufficient_privilege`. |
| Refresh on commit | RPC returns freshly computed authoritative count, weighted/ordinary means, provisional state, display text, global rank, 10-bin distribution and personal vote; server actions call `revalidatePath` for list, product, brand and personal views. |
| Validation and retry messages | Stable codes, safe actionable messages, `retry_after_seconds`, `request_id`; no raw SQL or OAuth error leakage. |

---

## 3. Next action

T11 is complete. T12 (Rating interaction) can consume `setVoteAction`, `removeVoteAction` and `myVotesAction` directly. Repository-wide ESLint warnings from earlier tasks remain to be cleaned up separately before the local release gate.
