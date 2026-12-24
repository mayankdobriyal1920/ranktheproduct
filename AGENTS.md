# Agent Instructions

Version 1.0 · 23 December 2026 (updated 24 December 2026)

## Permanent working rules (apply to every task)

1. **Verify the exact task ID before starting.** Read the matching `- [ ] **TNN · Title**` entry in `02-RankTheProduct-Tasks.md` and use its prompt and acceptance checks. Do not rely on a remembered task title; IDs can drift.
2. **Check the checkbox after completion.** Only when the task's acceptance criteria pass, change `- [ ] **TNN ·` to `- [x] **TNN ·` in `02-RankTheProduct-Tasks.md`, record concise evidence in `docs/implementation-status.md`, then commit and push all changes and verify the remote push.
3. **One task at a time.** After completing a task, STOP and ask the user for approval before starting the next. Never automatically proceed to the next task.
4. **Keep the checklist and AGENTS.md status table current** so a fresh session can resume the first incomplete task.

## Current Task Status

| Task | Status | Implementation | Next |
|------|--------|----------------|------|
| T01 · Next.js project shell | ✅ Complete | Next.js App Router with strict TypeScript, layout, navigation, environment validation | T02 |
| T02 · Quality checks | ✅ Complete | lint, typecheck, Vitest, Playwright, CI scripts | T03 |
| T03 · Database foundation | ✅ Complete | 19 tables migration with enums, constraints, indexes, synthetic fixtures | T04 |
| T04 · Permission boundaries | ✅ Complete | RLS policies, requireUser/requireOwner/requireOperator, RPC helpers, rate limiting, origin validation, audit triggers | T05 |
| T05 · Google configuration | ✅ Complete | Google OAuth callback, login page, onboarding, role confirmation, supabase deps | T06 |
| T06 · Ranking query | ✅ Complete | `002_ranking_query.sql`, weighted/mean ordering, tie rules, domain functions, 13 tests | T07 |
| T07 · Catalogue read functions | ✅ Complete | list_products, get_product, get_brand, `/api/products`, histogram, 17 tests | T08 |
| T08 · Public list and navigation | ✅ Complete | Home Server Component, header, debounced search, filters, Load more, empty state | T09 |
| **T09 · Detail pages** | ⏳ **Pending (out of order)** | `/p/[id]`, `/b/[id]`, `/how-it-works` with metadata, canonicals, histogram, claim link, image zoom | **Do next after T12** |
| T10 · Account onboarding | ✅ Complete | `/login`, `/auth/callback`, finish_signup, signout, 10 tests | T11 |
| T11 · Vote functions | ✅ Complete | `003_vote_functions.sql`, server actions, rolling limits, audit, 53 tests | T12 |
| T12 · Rating interaction | 🔄 In progress | Rate panel, favourites, `/me`, `/me/favourites`, `/me/discover`, `/account` | T13 |
| T13 · Brand application | ✅ Complete (done ahead of T09) | `/brand`, `/api/brand`, proof challenge, duplicate detection, 10 tests | T14 |
| T14–T32 | ⏳ Pending | Not started | — |

### Known order discrepancy
During the first pass, the T13 (Brand application) prompt was executed under the "T09" label. T13 is complete and checked in `02-RankTheProduct-Tasks.md`; **T09 · Detail pages remains unchecked and must be implemented before T14** to restore strict T01–T32 order.

## Implementation Gates

Each task has specific acceptance criteria that must pass before moving forward:

- **Local gate**: Clean install, migrations, type checks, database tests, production build
- **Staging gate**: All ten screens, separate test accounts, Google callback, payment rehearsal
- **Public gate**: T31 approval, URL, revision, smoke results, monitoring owner, rollback steps
- **Paid gate**: T32 approval, merchant confirmation, redacted transaction, refund references, switch states

## Key Directories

| Location | Responsibility |
|----------|----------------|
| `src/app/layout.tsx` | Shared metadata, typography, navigation, error recovery, providers |
| `src/app/(public)/` | Rankings, product pages, public brand pages |
| `src/app/(auth)/` | Sign-in, role confirmation, callback |
| `src/app=(member)/` | Individual dashboard, account controls |
| `src/app=(business)/brand/` | Brand registration, products, campaigns |
| `src/app=(ops)/admin/` | Operator pages and queues |
| `src/app/api/` | Protected Route Handlers |
| `src/lib/server/` | Server-only data access, identity checks, validated mutations |
| `src/lib/domain/` | Shared schemas, formatting, pure functions |
| `src/lib/supabase/` | Browser/client, per-request server client |
| `supabase/migrations/` | Versioned SQL, permissions, tests |
| `tests/e2e/` | Cross-role journeys, visual baselines |
| `docs/` | Implementation status, release evidence |

## Execution Commands

```bash
npm ci              # Install dependencies
npm run db:start    # Start local Supabase
npm run db:migrate:local  # Apply migrations
npm run dev         # Development server
npm run build       # Production build
npm run start       # Serve production
npm run lint        # ESLint check
npm run typecheck   # TypeScript check
npm run test        # Vitest unit tests
npm run test:e2e    # Playwright E2E tests
npm run ci          # Full pipeline
```

## Evidence Recording

For each task, record in the repository copy:
- Identity: Task ID, revision, date, responsible person/agent
- Implementation: Changed files, migration names, settings, dependencies
- Verification: Commands run, expected vs observed outcomes
- Decision: PASS, FAIL, BLOCKED, or UNRUN

## Release Record

| Stage | Required evidence | Initial status |
|-------|-------------------|----------------|
| Local | Clean install, migrations, type checks, database tests, production build and browser reports | UNRUN |
| Staging | All ten screens, separate test accounts, Google callback, payment rehearsal, restore report and mobile checks | UNRUN |
| Public | T31 approval, URL, revision, smoke results, monitoring owner and rollback steps | UNRUN |
| Paid | T32 approval, merchant confirmation, redacted transaction and refund references, support coverage and switch states | UNRUN |

Record actual date, approver, evidence path and next action for each stage.

## Important Notes

- Never publish, charge, refund real money without authorization
- Never change production data without backup
- Never disclose credentials or secrets in logs
- Keep sales disabled until T31 gate passes
- Keep display disabled until T31 gate passes
- Use synthetic users and fixtures for automated tests
- Respect permissions at all times
- Never substitute mocks for real provider sign-off

## Task Progression

Work through tasks T01-T32 in order. Each task must be fully complete (including acceptance checks) before starting the next. On restart, inspect evidence and current code, then resume the first incomplete task.

Reopen tasks invalidated by a change. Keep original task IDs.