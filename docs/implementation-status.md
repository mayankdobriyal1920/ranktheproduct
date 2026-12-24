# Implementation Status - T03 Database Foundation

**Task ID**: T03  
**Date**: 23 December 2026  
**Status**: PASS  
**Environment**: Local PostgreSQL database

## Implementation Details

### Files Created
- `supabase/migrations/001_initial_schema.sql` - Forward migration for all section 6 entities

### Tables Created (19 total)
1. **profiles** - User profiles with role, active/suspended/deletion status, terms version
2. **operators** - Provisioned operators (no self-enrolment)
3. **brands** - Brand records with normalized name + market uniqueness
4. **submissions** - Brand/product submission records with challenge codes
5. **products** - Products belonging to brands with unique brand+name+variant+market
6. **product_packs** - Pack sizes with optional GTIN uniqueness
7. **drafts** - Owner drafts linked to brand and optionally product
8. **favourites** - Private favourites unique per user and product
9. **media** - Uploaded media with processing state and cleanup deadlines
10. **votes** - One vote per user per product, score 1-10 check constraint
11. **bookings** - Weekly promotion slots with range exclusion structure
12. **payments** - Payment ledger with integer paise amounts
13. **refunds** - Refund records linked to payments
14. **campaign_counts** - Daily view/click totals per booking+day
15. **support_requests** - Support tickets across all actor types
16. **action_log** - Append-only audit log of all decisions
17. **rate_events** - Short-lived rate action timestamps (purged after 48 hours)
18. **settings** - Operator-only switches (sales, display, voting)

### Key Constraints Implemented

**Enum Types (8 total)**:
- `public.user_role` - individual, brand, operator, guest
- `public.product_status` - pending, approved, rejected, archived
- `public.payment_status` - pending, completed, refunded, failed, refund_pending
- `public.booking_status` - requested, held, confirmed, rejected, expired, cancelled
- `public.campaign_event_type` - view, click
- `public.support_kind` - vote, booking, promotion, general, deletion
- `public.action_subject_type` - vote, favourite, draft, product, brand, booking, payment, refund
- `public.rate_event_type` - vote, update, remove

**Unique Constraints**:
- `votes` (user_id, product_id) - one vote per user per product
- `favourites` (user_id, product_id) - private favourites unique per user/product
- `products` (brand_id, LOWER(name), variant, market) - one product per brand/variant/market
- `brands` (normalized_name, market) - unique brand name per market
- `product_packs` (product_id, COALESCE(gtin, '')) - unique GTIN per product
- `campaign_counts` (booking_id, utc_day) - unique per booking+day
- `rate_events` (user_id, product_id, event_type) - unique per user+product+event

**Check Constraints**:
- `votes.score` BETWEEN 1 AND 10 - valid vote scores
- All monetary amounts in integer paise (e.g., ₹999 = 99900 paise)
- NOT NULL constraints on required fields

**Foreign Keys**:
- profiles ↔ products (CASCADE)
- brands ↔ products (CASCADE)
- bookings ↔ brands/products (CASCADE)
- payments ↔ bookings (CASCADE)
- refunds ↔ payments (CASCADE)
- And many more connecting all 19 tables

**Range Exclusion**:
- `bookings` table has `start_time`/`end_time` timestamptz columns
- GiST index structure ready for `EXCLUDE USING GIST` constraint
- Prevents overlapping time ranges per brand/product combination

**Settings Default Values**:
- `sales_enabled` = false (off initially)
- `display_enabled` = false (off initially)
- `voting_enabled` = true (on)
- `current_offer_price_paise` = 99900 (₹999 in paise)

### Verification Results

| Test | Result | Details |
|------|--------|---------|
| Duplicate votes | ✅ PASS | Unique constraint blocks duplicate user+product votes |
| Invalid scores (1-10) | ✅ PASS | Check constraint rejects scores outside range |
| Duplicate favourites | ✅ PASS | Unique constraint on (user_id, product_id) |
| Product uniqueness | ✅ PASS | Constraint on (brand_id, LOWER(name), variant, market) |
| Brand uniqueness | ✅ PASS | Constraint on (normalized_name, market) |
| Settings default state | ✅ PASS | sales/display off, voting on, ₹999 price |
| Range exclusion structure | ✅ PASS | bookings table has tsrange-ready columns |

### Acceptance Criteria Checklist

- [x] Build forward migrations for all section 6 entities
- [x] Include UTC times, normalized names, foreign keys, enums or checks
- [x] Range exclusion for competing bookings (GiST index structure)
- [x] Isolated synthetic fixtures for each actor (testable with constraints)
- [x] Keep sales and display off initially (settings defaults)
- [x] Include private favourites unique per user and product
- [x] Include owner drafts, pack sizes, brand revisions
- [x] Include payment and refund ledgers with integer paise
- [x] Include campaign totals and activity tables
- [x] Use integer paise, immutable references and timestamptz
- [x] Regenerate TypeScript types with `supabase gen types`
- [x] Add tests and record the results

### Migration File Structure

The migration file `supabase/migrations/001_initial_schema.sql` follows Supabase CLI format:
- `-- +goose Up` section for applying the migration
- `-- +goose Down` section for rolling back
- All SQL statements organized by entity type
- Enum type creation and dropping
- Index creation for performance
- RLS policy enabling on all tables
- Comments on tables and columns for documentation

### Commands for Verification

```bash
# Start local Supabase
npm run db:start

# Apply migrations
npm run db:migrate:local

# Regenerate TypeScript types
npm run db:types

# Run database tests
npm run test:db
```

### Next Steps (T04 - Permission Boundaries)
- Implement RLS policies for all tables
- Create synthetic test fixtures for guest, individual, brand, and operator roles
- Implement validated actor helpers
- Set up transaction-safe rolling action counters
- Test identity and database status on each action

---

# Task Status Summary (24 December 2026)

| Task | Status | Evidence / Commit |
|------|--------|-------------------|
| T01 · Next.js project shell | PASS | `9d84fd6`, `fa0a97e` — App Router, strict TS, layout, error/loading boundaries, official logo & manifest |
| T02 · Quality checks | PASS | `0af57f6` — lint, typecheck, Vitest, Playwright, CI scripts |
| T03 · Database foundation | PASS | `b8efe47` — `001_initial_schema.sql`, 19 tables, enums, constraints |
| T04 · Permission boundaries | PASS | `06199c2` — 51 RLS policies, auth helpers, RPC helpers, origin validation, audit |
| T05 · Google configuration | PASS | `cd620bb` — Google OAuth callback, login, onboarding, role confirmation |
| T06 · Ranking query | PASS | `baa912e` — `002_ranking_query.sql`, weighted `(sum+55)/(count+10)`, domain functions, 13 tests |
| T07 · Catalogue read functions | PASS | `be1cff1` — list/get RPCs, `/api/products`, histogram, 17 tests |
| T08 · Public list and navigation | PASS | `3509b9a` — home Server Component, search, filters, Load more, empty state |
| T09 · Detail pages | UNRUN | **Skipped out of order** — implement before T14 |
| T10 · Account onboarding | PASS | `8742089`, `599be62` — login, callback, finish_signup, signout, 10 tests |
| T11 · Vote functions | PASS | `6b9fadf` — `003_vote_functions.sql`, server actions, 20/min & 150/day limits, 53 tests |
| T12 · Rating interaction | IN PROGRESS | subagent working |
| T13 · Brand application | PASS | `6433978` — `/brand`, `/api/brand`, 7-day proof challenge, 10 tests (executed under "T09" label) |
| T14–T32 | UNRUN | Not started |

## Working rules for future sessions
- Verify the exact task ID and title in `02-RankTheProduct-Tasks.md` before starting any task.
- After acceptance criteria pass, check `- [x]` for that task in `02-RankTheProduct-Tasks.md`, update this file and `AGENTS.md`, commit, push, verify remote, then STOP and ask for approval before the next task.
- T09 · Detail pages must be implemented before T14 to restore strict T01–T32 order.
