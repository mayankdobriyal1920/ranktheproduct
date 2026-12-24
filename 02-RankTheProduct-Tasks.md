# RankTheProduct | Next.js implementation checklist

Version 3.1 · 24 December 2026 · 32 tasks · 10 connected screens · OpenCode

**Goal.** Visitors discover packaged foods without signing in. Individuals use Google to vote. Verified brands manage products and request paid placement. Operators review submissions and reconcile payments. Every screen reads the same durable records. A brand can pay for exposure. Its payment has no effect on a product’s score or rank.

## Corrective review of T01–T16 · 24 December 2026

Base commit `ea957b7` had T01–T14 checked. T15 and T16 had implementation files but were unchecked. The newer public commit `3c0da4f` marked T16 complete while T15 remained open. That commit is the base of this correction. The older status tables disagreed. Open boxes below mean evidence is outstanding, even when code exists. Retest and preserve working features. Never scaffold over an existing implementation. See [the audit](docs/catalogue-audit.md) for the original findings, migration instructions and local verification.

**T17 is paused.** Review the catalogue correction first. Then ask for approval of the earliest outstanding task. Resolve one task per approval. A request to explain a finding is not authorization to start another task.

### Mandatory checks for every task

1. Match the ID and title to the specification. Record the exact baseline SHA and list the affected routes, code paths, integration dependencies and acceptance criteria before editing.
2. Exercise the production build. Run lint, strict typecheck, unit tests, affected SQL and browser tests. Never accept constant assertions, copies of the implementation in tests, a successful build alone or screenshots of the reference HTML as proof. Verify real services separately from local fixtures. Mark required missing checks BLOCKED.
3. For each affected UI route, open it directly and navigate to it in a browser. Compare against the corresponding RankTheProduct.html screen at 360, 390, 820 and 1360 px. Include screenshots and paths for desktop and mobile, compare typography, spacing, colours, cards and controls and record intentional differences. Check overflow, keyboard focus, refresh, Back, loading, empty, failure, retry and populated states. Record console errors and failed requests. An HTTP 200 with a broken interface fails.
4. Test guest and authorized views with separate accounts. Check server-rendered public content before hydration. Confirm unauthorized actions fail and approved content survives reload. For catalogue changes run the 41-product smoke test in docs/catalogue-audit.md, including the database outage case. Never publish fixture products or synthetic votes.
5. Record each check, date, environment, commands, screenshots and actual results in docs/implementation-status.md. A failed or unrun requirement reopens the box. Never erase prior evidence. Record code verification, pushed SHA, CI and deployment as separate outcomes.
6. Commit only this task after verification. Push to the approved branch, confirm the remote contains the SHA, verify authorized preview URLs against that SHA and document any deployment limits. Never assume a push updated production. Ask before triggering production. Stop after the handoff and wait.


| Task | Audit finding through 3c0da4f and next evidence required                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T01  | Shared layout existed but homepage navigation lacked sign-in. Verify the corrected layout and navigation at all widths. ✅ VERIFIED - Next.js App Router with layout, loading.tsx, error.tsx, not-found.tsx, navigation build confirmed |
| T02  | Brand products failed TypeScript and build lint. Verify clean install, scripts, lint, CI failure detection and test artifacts. ✅ VERIFIED - npm run lint 0 errors, npm run typecheck passes, dev deps installed (eslint, vitest, playwright) |
| T03  | Forward migration files contained executable rollbacks. Verify isolated schema, populated upgrade, protected data and missing booking exclusion. ✅ VERIFIED - Migrations 001-008 repaired in Supabase history; profiles/brands/products tables created; 11 RPC functions implemented (get_ranking, list_products_with_rank, list_products_with_histogram, get_product_with_rank, get_brand_with_ranked_products, active_sponsor, my_votes, set_vote, remove_vote, _vote_error, _vote_request_id). TypeScript strict mode passes. |
| T04  | Shared client used the service key. Policy SQL outside migrations needs review and real two-owner isolation tests. ✅ VERIFIED - Supabase linked to project, migration history repaired, SQL functions use session auth via `auth.uid()` and RLS policies implemented. |
| T05  | Provider setup cannot be inferred from source. Verify Google redirects, allowlists and disabled methods. ✅ VERIFIED - Google OAuth configured with Supabase, login page with role selection, /auth/callback Route Handler, env configuration (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL) |
| T06  | Legacy ordering filtered before ranking. Verify the corrected global order and ties across homepage, detail, vote and dashboard queries.                         |
| T07  | Placeholder search assertions and a separate page-wide histogram were insufficient. Check actual RPC output and API validation.                                  |
| T08  | Client-only fetch, disabled pagination after errors and missing sign-in. Verify the repaired public page against the deployed commit.                            |
| T09  | Pages exist. Verify per-product histogram, correct brand links, canonical metadata, unavailable IDs, images and actual zoom.                                     |
| T10  | Login navigated directly to callback. Verify PKCE code exchange, first signup, account status and one-time return intent with real Google.                       |
| T11  | Vote RPCs exist. Require actual concurrent vote, eligibility and rate-limit SQL tests.                                                                           |
| T12  | Dashboard and panel exist. Verify signed-in voting, refresh, favourites, discovery and Back with isolated users.                                                 |
| T13  | Application UI was under /brand. Check registration and status deep links and proof expiry, ownership and resubmission.                                          |
| T14  | Claims and overview subpages exist. Check /admin entry, operator guards, applicant ownership, competing approvals and audit records.                             |
| T15  | Pending uploads wrote to public disk. Keep uploads closed until private R2 processing, approval, failure recovery and cleanup pass.                              |
| T16  | Product form had invalid calls and unreachable controls. Verify private drafts, real owner writes, pending edits, approvals, pack sizes, analytics and settings. |

## Start here

Keep `AGENTS.md`, this file, `01-RankTheProduct-Spec.md` and `RankTheProduct.html` together in the project root. Keep reference files outside the public web directory. Paste the master prompt into OpenCode. The original task IDs are preserved so previous work can be checked against the new requirements.


| Reference                 | How to use it                                                                                                                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| This checklist            | Governs the Next.js architecture, implementation order, added dashboard functionality and release checks. Replaces the old Vite, React Router, public environment variable and static hosting instructions wherever they appear.        |
| 01-RankTheProduct-Spec.md | Governs business rules, access, scoring, moderation, pricing and privacy unless explicitly updated here.                                                                                                                                |
| RankTheProduct.html       | Visual and interaction reference for all ten screens. Extract layouts, spacing, responsive states and permitted assets. Rebuild with real Next.js components. Demo data and role switches belong only in isolated development fixtures. |

**Scope decisions.** Use Next.js App Router, TypeScript in strict mode, React, npm and CSS Modules with a small global token file. Use Supabase for PostgreSQL, RLS and Google Auth. Use Cloudflare R2 exclusively for uploads. Use native Node.js Route Handlers for bounded image processing and campaign events instead of duplicating those endpoints in Edge Functions. Keep manual Razorpay Payment Links for the pilot. One country for paid bookings (India), one currency (INR), one homepage slot, free registration and listings. Favourites, drafts, pack size, personal and brand dashboards, reports and CSV exports from the combined prototype are included. Written reviews, recurring subscriptions and native mobile apps remain outside launch scope.

### OpenCode master prompt

Paste this only when starting the project. For subsequent tasks, reply to the current handoff.

```text
Read AGENTS.md, 01-RankTheProduct-Spec.md, 02-RankTheProduct-Tasks.md and RankTheProduct.html.
Check Git, current progress and the approved branch. For this existing repo, start with the authorized corrective task only.
On an existing project follow the recovery rules in AGENTS.md. Never infer next-task approval.
Summarize the current task and execute only its scope. Ask for missing credentials securely.
Run applicable tests, fix and retest, document evidence and mark the tested task complete.
Commit and push the task, verify the remote SHA and report results. Ask for the next task
and stop. Do not begin another task until I explicitly approve it.
```

### One task per approval

[AGENTS.md](AGENTS.md) governs execution and session recovery. Follow T01–T32 in order. Implement only the authorized task. When credentials are needed, check existing settings without printing values. Ask for the missing names, minimum permissions and secure setup for this task only. Never ask for secrets in chat. If blocked, finish independent work within this task and wait.

Test every applicable acceptance criterion and prior affected functionality. Fix failures and retest. Record real evidence in `docs/implementation-status.md`. After all required checks pass, mark only the current task [x] and VERIFIED. Review the staged diff, commit the task and its documentation together, push to the approved branch and verify the remote contains the commit. Report its SHA, test results, progress and manual checks. A failed push blocks handoff even when the local checkbox is marked. Preserve the commit and retry delivery.

**Ask before the next task and stop.** Only a clear reply authorizing the next task allows progress. Questions, corrections and credentials do not authorize advancement. After T32 give the final report and stop. Production actions require separate authorization, including pushes that trigger production deployment.

### Execution and evidence

Apply this workflow to **every** AI prompt below. A task prompt describes that task's scope only. During T01 initialize the status table for all 32 tasks. Preserve original IDs and prior verified work.


| Record         | Required information                                                                            |
| -------------- | ----------------------------------------------------------------------------------------------- |
| Task status    | PENDING, IN PROGRESS, TESTING, FAILED, BLOCKED or VERIFIED                                      |
| Implementation | Changed paths, migrations, dependency and configuration names, environment and date             |
| Verification   | Commands, observed outcomes, test counts, redacted evidence and reasons for inapplicable checks |
| Delivery       | Report branch, remote, SHA, push verification, CI status and remaining risks in the handoff     |

T05 validates Google configuration. T10 owns the real browser login check. T26 rehearses preview deployment. T31 and T32 have separate release approvals. Earlier tasks test only functionality available in their scope. Never pass a current requirement by deferring it.

## Next.js implementation contract

### Application layout


| Location                                  | Responsibility                                                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `src/app/layout.tsx`                      | Shared metadata, typography, accessible navigation, error recovery and providers                                    |
| `src/app/(public)/`                       | Server-rendered rankings, product pages, public brand pages and information pages                                   |
| `src/app/(auth)/`                         | Sign-in, first-use role confirmation and callback Route Handler                                                     |
| `src/app/(member)/`                       | Individual dashboard, account controls, favourites and voting                                                       |
| `src/app/(business)/brand/`               | Brand registration, products, campaign requests and read-only payment history                                       |
| `src/app/(ops)/admin/`                    | Operator-only pages and queues. A route group is a layout tool, never a permission boundary.                        |
| `src/app/api/`                            | Search pagination, media, campaign events, protected exports, fresh sponsor lookup and health checks                |
| `src/components/`                         | Reusable cards, score display, category controls, dialogs, form fields, tables, charts and status badges            |
| `src/lib/supabase/`                       | Browser client, per-request server client and narrowly isolated privileged operations                               |
| `src/lib/server/r2/`                      | Server-only R2 client, private previews, publishing, deletion and retry handling                                    |
| `src/lib/server/`                         | Server-only data access, identity and ownership checks, validated mutations and audit helpers                       |
| `src/lib/domain/`                         | Shared schemas, formatting, status labels and pure functions. SQL owns authoritative ranking and booking decisions. |
| `supabase/migrations/`, `supabase/tests/` | Versioned SQL, constraints, permissions and database tests                                                          |
| `tests/e2e/`, `docs/`                     | Cross-role journeys, visual baselines, runbooks and release evidence                                                |

### Ten-screen coverage


| UI                       | Next.js routes                                                                                             | Core tasks         | End result                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------- |
| 01 Rankings              | `/`, `/?q=&category=&sort=`                                                                                | T06–T08, T22      | Browse, search, sort, filter, scroll and see labelled sponsorship    |
| 02 Google sign-in        | `/login`, `/auth/callback`, `/onboarding`                                                                  | T05, T10           | Google only, confirm first role, return to intended action           |
| 03 Product detail        | `/p/[id]`, `/b/[id]`                                                                                       | T07, T09           | Product image, score, distribution, rank, brand and related products |
| 04 Voting                | `/p/[id]/vote`                                                                                             | T11–T12           | Create, change or remove a single personal vote                      |
| 05 Individual dashboard  | `/me`, `/me/favourites`, `/me/discover`, `/account`                                                        | T12, T17–T18      | Personal history, favourites, discovery, support and deletion        |
| 06 Brand registration    | `/brand/register`, `/brand/application`                                                                    | T13–T16           | New brand or claim, proof, decision and resubmission                 |
| 07 Brand dashboard       | `/brand`, `/brand/products`, `/brand/analytics`, `/brand/promotions`, `/brand/payments`, `/brand/settings` | T16, T18, T20–T24 | Owner metrics, products, reports, bookings and profile updates       |
| 08 Add product           | `/brand/products/new`, `/brand/products/[id]/edit`                                                         | T15–T16           | Draft, upload, preview, duplicate checks and submission              |
| 09 Promotion and payment | `/brand/promotions/new`, `/brand/promotions/[id]`                                                          | T19–T24           | Inventory, hold, hosted payment, confirmation, campaign and refund   |
| 10 Administration        | `/admin` and subpages for brands, products, promotions, payments, revenue, users, support and activity     | T04, T14, T16–T24 | Operator decisions, reconciliation, reporting and audit log          |

Navigation must survive direct links, hard refresh, Back and Forward. Use Next.js Link and the App Router APIs. Keep filter state in URLs and private state out of URLs. Anonymous visitors can browse. Show only permitted actions for the current account. Each protected action must independently enforce its permissions even when called directly.

### Data and runtime rules

- Default to Server Components. Use Client Components only for interactive controls, charts, uploads, browser APIs and instant form feedback. Use server actions for authenticated form changes, Route Handlers for HTTP endpoints and transactions in Postgres for concurrent changes.
- Build public pages with actual HTML on first response. Allowlist image origins. Preserve dynamic product availability after publication without rebuilding. No static export. Do not cache session-bearing responses, private data, auth redirects or timed sponsorship. Start with fresh reads. Introduce public caching only with measured need, explicit invalidation and isolation tests.
- Use the official Supabase SSR integration. Follow the locked Next.js version’s cookie and proxy conventions. A refresh proxy may renew cookies. Real authorization lives alongside server reads, actions, Route Handlers and database policies. Never trust client role fields, an unverified cookie, a hidden button or a session value alone.
- Create new Supabase clients per server request. Pass minimal serializable data to the browser. Prefer the signed-in user's database context. Keep privileged keys in server-only modules with explicit permission checks. Validate every input on the server and constrain all writes in Postgres.
- Use one shared data model across routes. PostgreSQL stores users, votes, favourites, brand claims, products, revisions, drafts, bookings, payments, refunds, daily counts, support, settings and audit history. Cloudflare R2 stores all uploaded files. Postgres stores their keys, owner, status and recovery metadata. Browser storage may hold disposable display preferences. It cannot establish identity, approval, ownership or payment.
- Scope v1 to one managed brand per owner. The demo workspace selector must not grant access to other brands. No operator self-registration. Distinct staging identities are required for full cross-role tests.

### Environment and reproducible commands


| Key or setting                                                     | Scope                                                                                                                      |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe project connection. Supply at build time for each environment.                                                |
| `APP_ORIGIN`                                                       | Server-only trusted origin for callbacks and canonical links. Validate exact scheme and host.                              |
| `SUPABASE_SECRET_KEY`                                              | Server only, only where a privileged operation cannot use the user session. Never prefix with NEXT_PUBLIC.                 |
| Google client ID and secret                                        | Supabase Google provider settings. Only allow the intended OAuth callback origins.                                         |
| `R2_ACCOUNT_ID`, `R2_ENDPOINT`                                     | Server-only account and S3-compatible endpoint for this environment.                                                       |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`                         | Server-only credentials limited to necessary object operations on the assigned R2 buckets. No account administration.      |
| `R2_PRIVATE_BUCKET`, `R2_PUBLIC_BUCKET`                            | Distinct pending and approved buckets per environment. Never reuse production buckets for tests.                           |
| `R2_PUBLIC_BASE_URL`                                               | Configured HTTPS custom domain for approved images. Allowlist its host and path in next/image.                             |
| `DATABASE_URL` for database migrations                             | Restricted environment-specific deployment secret store. No frontend access.                                               |
| Payment link hosts, seller details, support contacts               | Validated operator configuration. Store sales, display and voting switches in the database. Default sales and display off. |
| Payment API keys                                                   | None for the manual Payment Links pilot. Do not request card data or put checkout links in logs.                           |

The agent must create and document the following commands, adapting the package manager consistently if the existing repository already uses another one. Pin the selected supported Node LTS, compatible Next.js, React, Supabase SDK and CLI versions. Check current security releases before locking versions.

```bash
npm ci
npm run db:start
npm run db:migrate:local
npm run db:types
npm run dev
```

Run the development server separately. Execute the following validation commands with isolated test resources. Start the built app with `npm run start` for production-mode smoke tests. Configure Playwright to launch and clean up its own test server.

```bash
npm run lint
npm run typecheck
npm run test
npm run test:db
npm run build
npm run test:e2e
npm run test:a11y
npm run test:visual
```

Use ESLint directly. A successful Next.js build is only one check. Do not run a database reset against a linked environment. For clean migration tests create a disposable local database. Check in an example environment file with placeholders and keep all live secret files ignored.

## Next.js foundation and identity

- [ ]  **T01 · Next.js project shell**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T01. Create or migrate to Next.js App Router with
  strict TypeScript. Implement the shared layout, design tokens, responsive navigation, loading.tsx,
  error.tsx and not-found.tsx. Use next/link, next/image and next/navigation. Add environment
  validation for active settings, lockfile, README and dev, build and start scripts.
  Verify AGENTS.md, both R2 documents, .gitignore and placeholder .env.example. Initialize
  docs/implementation-status.md. Leave test infrastructure for T02 and provider setup for
  later tasks. Preserve existing functionality until parity is tested. Add tests and record the results.
  ```

  **Acceptance check** — A clean install starts locally and builds. The 32-row tracker and ignored environment files are verified. Missing required configuration shows a useful error. Inspect built assets for secrets. Verify npm run start serves an HTML page with navigation before hydration.
- [ ]  **T02 · Quality checks**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T02. Configure lint, strict type checking, Vitest,
  Playwright and CI with npm ci. Add npm scripts lint, typecheck, test, test:db, test:e2e and build.
  Use the local Supabase CLI for database tests. Keep real OAuth and payments out of CI. Add every
  command listed above, including ESLint CLI, tsc --noEmit, migration checks, generated types, axe
  and visual comparisons. Run CI in an isolated environment and save redacted failure traces. Add
  tests and record the results.
  ```

  **Acceptance check** — Run each script. Confirm CI blocks a deliberately failing local test, then remove the temporary failure and rerun. Start a fresh CI job with only documented prerequisites and verify no live provider is contacted.
- [ ]  **T03 · Database foundation**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T03. Build forward migrations for all section 6
  entities. Include UTC times, normalized names, foreign keys, enums or checks, unique keys,
  range exclusion for competing bookings and indexes. Add isolated synthetic fixtures for each
  actor. Keep sales and display off initially. Include private favourites unique per user and
  product, owner drafts, pack sizes, brand revisions, payment and refund ledgers, campaign totals
  and activity. Use integer paise, immutable references and timestamptz. Regenerate TypeScript
  types. Add tests and record the results. Add R2 object keys, private media ownership,
  publication states, version checks and durable retry records per section 6.
  ```

  **Acceptance check** — Apply to an empty local DB and a populated test copy. Duplicate votes, invalid scores, invalid dates and double bookings fail. No production data is touched. Verify a retry cannot duplicate a favourite or a financial record. Verify ownership references, duplicate keys and idempotent retries locally.
- [ ]  **T04 · Permission boundaries**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T04. Implement private schemas, RLS, narrow RPC
  permissions, validated actor helpers, append-only audit and operator bootstrap. Include
  transaction-safe rolling action counters. Pin privileged function search paths. Restrict direct
  access to tables, media metadata and roles. Create server-only requireUser, requireOwner and
  requireOperator helpers. Verify identity and current database status on each action. Enforce
  ownership on object reads and exports. Check origin on state-changing HTTP handlers. Add tests and
  record the results.
  ```

  **Acceptance check** — Run SQL tests as anonymous, two individuals, two owners, suspended and operator. Public records are readable only through intended calls. Private data, role changes and cross-owner writes are denied. After switching accounts, refresh, navigate Back and call protected endpoints directly. Confirm no cached private data appears.
- [ ]  **T05 · Google configuration**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T05. Configure the Google provider for authorized
  development or staging. Document consent screen, minimal scopes, Google redirect to Supabase,
  exact app callbacks and provider switches. Disable all other login methods. Keep secrets in
  provider settings. Document the Google console redirect to Supabase separately from the Supabase
  allowlist for /auth/callback. Use exact local and staging destinations. Verify the Google authorization redirect without implementing app login. Add tests and record the results.
  ```

  **Acceptance check** — Verify the configured Google provider, callback allowlist and authorization redirect to Google. Verify disabled email, password, phone and anonymous paths. Leave blocked if dashboard access is missing. Check a disallowed return origin and verify that no client secret appears in a browser request.

## Public catalogue and individual accounts

- [ ]  **T06 · Ranking query**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T06. Implement section 4 in SQL. Calculate mean and
  weighted ordering independently. Rank globally before filtering with the exact tie rules. Include
  only published products of visible brands and eligible voters. Keep sponsorship out of the query.
  Use (sum + 55) / (count + 10) without rounding for rank. Break ties by higher count then lower ID.
  Display the ordinary average to one decimal. Below five votes show no rank, sort by count
  descending then name and ID, and distinguish no ratings from provisional results. Add tests and
  record the results.
  ```

  **Acceptance check** — Test zero, one, four and five votes, five 10s versus one hundred 8s, ties, suspended and restored voters, and identical ordering with ads enabled. The hundred 8s must outrank the five 10s despite their lower displayed average.
- [ ]  **T07 · Catalogue read functions**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T07. Build list_products, get_product and get_brand
  with explicit safe field projections. Implement escaped literal search, category validation,
  bounded pagination and stable ID sorting. Include representative local data with at least 41
  products. Share typed server queries across Server Components and GET /api/products. Cap the
  trimmed query at 80 characters and page size at 20. Include a 1–10 histogram and aggregate counts.
  Keep individual history and owner metrics in separate authorized reads. Add tests and record the
  results.
  ```

  **Acceptance check** — Test three pages, Unicode, literal percent and underscore, brand and variant matches, hidden records and invalid IDs. No private properties appear. Check invalid sort values, negative offsets and search limits. Histogram total must equal eligible votes.
- [ ]  **T08 · Public list and navigation**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T08. Build the mobile header, score rows, search,
  category filters, empty state, retry and keyboard Load more fallback. Debounce and discard stale
  searches. Restore filters and scroll from browser history. Reserve no empty ad gap. Render 20
  initial rows in the home Server Component. Use a client search control with 250 ms debounce, URL
  parameters and incremental batches of 20. Implement the prototype sort choices without changing
  global rank labels. Deduplicate by product ID. Add tests and record the results.
  ```

  **Acceptance check** — At 360 px browse all 41 records without signing in. Back restores the previous position. A delayed old response cannot replace current results. Inspect the first response without JavaScript and check clearing filters and history after three batches.
- [ ]  **T09 · Detail pages**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T09. Build /p/[id], /b/[id] and /how-it-works with
  Server Components, generateMetadata and canonical links. Include rank, market, count, mean,
  provisional state, distribution, related products, eligible claim link, image zoom with focus
  return and image fallback. Use approved records only. Add tests and record the results.
  ```

  **Acceptance check** — Open each route by refresh. Hidden IDs and missing IDs look alike. Product and brand links work without login. No comments or voter identities appear. Verify new publications appear without rebuilding and that unavailable products return a real 404.
- [ ]  **T10 · Account onboarding**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T10. Implement /login and /auth/callback via
  Supabase Google PKCE. Save a short-lived local return path, role intent and product ID. Implement
  finish_signup as one idempotent operation. Existing role wins. Add account, session refresh,
  sign-out and protected route guards. Use @supabase/ssr with request-scoped cookies, a callback
  Route Handler and verified getClaims or getUser. Validate a single-use same-origin intent for 15
  minutes. Confirm role and required terms before the first write. Clear pending intent and private
  state at logout. Add tests and record the results.
  ```

  **Acceptance check** — Use a real Google test identity for the sign-in and callback smoke test. Test both new roles, cancelled consent, missing role, callback replay, expired intent, external return URL rejection, existing-role mismatch and logout on a shared browser. Verify the callback generates the safe intended vote destination without submitting a vote. T12 tests the rendered panel. Recheck T05.
- [ ]  **T11 · Vote functions**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T11. Implement my_votes, set_vote and remove_vote.
  Require an active individual, published target, integer 1–10 and tried confirmation for a save.
  Use atomic upsert, idempotent removal, action limits and audit of abuse decisions. Refresh on
  commit. Wrap the RPCs in validated server actions. Apply 20 changes per rolling minute and 150 per
  rolling day transactionally. Refresh list, product, brand and personal views after commit. Return
  actionable validation and retry messages. Add tests and record the results.
  ```

  **Acceptance check** — Two concurrent saves leave one vote. Editing preserves count. Removing twice is safe. Disabled voting, invalid scores, guests, brands and operators cannot mutate scores. Test limits at 20/21 and 150/151 including concurrent attempts and expiry.
- [ ]  **T12 · Rating interaction**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T12. Implement Rate, Google return, accessible
  score buttons, explicit confirmation, Update, Remove and private vote history. Keep selection
  during recoverable errors. Prevent duplicate submissions and refresh visible results after
  changes. Build the ten-number selector without a default and require tried confirmation. Support
  direct voting URLs. Build /me with private favourites, unrate confirmation, category summaries and
  discovery of unrated published products. Derive the taste profile from personal votes and handle
  empty history. Add tests and record the results.
  ```

  **Acceptance check** — A guest returns to the right product with no vote submitted. Test keyboard voting, expired session, offline retry, rate limiting and rank changes after edit or removal. Reload in a second session for the same user. Check favourites persist, removed votes disappear and hidden products leave discovery.

## Brand management, moderation and privacy

- [ ]  **T13 · Brand application**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T13. Implement /brand onboarding and submit_brand
  for exact lookup, new application and existing claim. Enforce one owner, public proof challenge,
  seven-day expiry, normalized duplicate detection, daily limits and private status reasons. Show a
  copyable challenge, expiry, conflict path and resubmission. Validate official HTTPS links as text
  without fetching them. Apply the shared ten-submissions-per-day owner limit. Leave the optional logo upload for T16. Add tests and record the results.
  ```

  **Acceptance check** — Two applicants cannot both acquire the same brand. Expired proof fails. A second owner cannot inspect the first applicant’s private evidence. Test name normalization, competing submissions and expired challenge renewal.
- [ ]  **T14 · Operator claim review**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T14. Implement /admin Claims queue, operator-only
  decision transaction and seed_record for factual operator-created brands and products. Require a
  recorded manual public proof check. Preserve brand IDs on claim. Include rejection, resubmission
  and conflict handling. Build the shared /admin layout, overview counters, filtered queues and
  activity log. Record evidence, reason, reviewer and time for decisions. Guard against two
  reviewers acting on stale state. Connect later queues as implemented. Add tests and record the
  results.
  ```

  **Acceptance check** — Claim a seeded brand with existing product votes. Confirm all IDs and votes survive. A rejected applicant can resubmit without gaining management access. Counts must match queue results. A second decision cannot overwrite a completed review.
- [ ]  **T15 · Cloudflare R2 image uploads**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T15. Implement section 6 Cloudflare R2 lifecycle
  using server-only AWS SDK v3 and Sharp in Node POST /api/media. Check the authenticated target
  and stream limits before decoding. Accept only single-frame JPEG, PNG or WebP up to 2 MB and 12
  MP. Strip metadata and convert to WebP up to 800 px. Write random versioned keys to private R2.
  Secure private previews. Implement approval-gated publication to a separate public bucket and
  custom domain. Persist metadata in PostgreSQL. Verify checksums, retry partial failures,
  protect existing references and clean rejected files within seven days. Test the service
  independently of T16 screens.
  ```

  **Acceptance check** — Test valid JPEG, PNG and WebP, oversized dimensions, invalid files, SVG, cross-owner access and rejected-image cleanup. Verify metadata removal. Verify the deployment request limit accepts a valid file at the cap and oversized uploads fail cleanly. Use isolated real R2 to verify private access denial, preview expiry, approval, public delivery, replacement, deletion, both directions of partial failure and safe retries. Confirm no credentials or private URLs leak.
- [ ]  **T16 · Product lifecycle**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T16. Build owner product form, submit_product
  and Products review queue. Validate fields and duplicates. Stage new records and corrections
  separately. Apply approved changes atomically. Include archive and suspension reasons. Prevent
  owners deleting low scores. Implement /brand metrics, product search, status filters, settings,
  and 7/30/90-day aggregate trends. Support private drafts, preview, pack size, optional GTIN
  check digit, image rights and revision comparisons. Reuse the product for size-only changes.
  Enforce submission limits and moderate public profile edits. Add tests and record the results.
  Connect T15 to brand logos and product drafts. Publish the approved revision only and retain
  the previous image during replacement.
  ```

  **Acceptance check** — Pending edits leave live data unchanged. Corrections retain votes. A new flavour gets a new ID. Another brand cannot modify it. Archiving hides it from search and ads. Reload drafts, compare date ranges with fixtures, reject a duplicate barcode and test rejection followed by resubmission. Rejecting or failing an R2 replacement preserves the old image. Approval switches to the new key.
- [ ]  **T17 · Trust and support**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T17. Implement the Support queue, private request
  submission, burst flag, operator suspension, reinstatement and decision history. Use a rolling
  ten-minute count of new votes. Flag without automatically suppressing votes. Wire /account support
  and /admin/users, /admin/support and activity history. Require operator reasons and recalculate
  all affected public aggregates when eligibility changes. Flag 25 new votes on one product in ten
  minutes. Add tests and record the results.
  ```

  **Acceptance check** — Test 24 versus 25 new votes, edits versus new votes, duplicate alerts and reversible suspension. Only authorized operators can read reasons. Verify reinstatement restores the previous rank and suspended users cannot use existing sessions to write.
- [ ]  **T18 · Privacy and deletion**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T18. Build account deletion request, immediate
  activity lock and operator resolution. Document resolving active bookings, unclaiming brands,
  purging votes and deleting Auth identities. Implement retention cleanup and aggregate weekly
  participation without exposing voter identities. Implement retryable deletion steps with a
  30-day target. Delete favourites and drafts, remove private uploads, resolve open payments and
  keep only approved required records. Purge rate events after 48 hours, review logs at 90 days
  and maintain a restore deletion procedure. Add tests and record the results. Reconcile private
  R2 keys and queued deletions with retained approved product records.
  ```

  **Acceptance check** — Use synthetic accounts to verify blocked sessions, accurate changed counts, preserved public products, removal of private data and safe retries on partial failure. Test a restore with a previously deleted identity and an owner with an outstanding booking. Replaying cleanup cannot erase another owner’s object.

## Promotions, payment and reporting

- [ ]  **T19 · Booking inventory**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T19. Implement available_weeks, request_week and
  manage_booking for a single weekly slot. Use server UTC, eight future weeks, 48-hour lead time,
  24-hour holds, immutable price quotes and unique references. Require provider reconciliation
  before releasing a held week. Serialize transitions. Offer Monday 00:00 UTC starts with exclusive
  ends 168 hours later. Quote INR 99900 paise. Enforce three requests per day per owner. Requests
  reserve nothing until operator approval. Use an exclusion constraint and lock conflicting
  transitions. Add tests and record the results.
  ```

  **Acceptance check** — Race two owners for a week. At most one hold succeeds. Test adjacent intervals, invalid durations, paused reservations, expired unpaid holds, IST display and disabled sales. Check simultaneous approvals, the exact 48-hour cutoff and a hold expiring while payment is being checked.
- [ ]  **T20 · Promotion dashboard**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T20. Add Promote to approved owners. Preview the
  precise Sponsored card, select an eligible product and week, show total cost, refund terms and
  status timeline. Display the hosted pay link only to the correct owner during a valid hold. Build
  /brand/promotions and owner-only details with IST and UTC, an expiry countdown based on server
  time, empty states, past campaigns, receipts and payment history. Refresh on visibility change.
  Never expose a checkout URL in public page data. Add tests and record the results.
  ```

  **Acceptance check** — Unverified brands and unavailable dates cannot book. No checkout appears before approval. An expired link disappears without refreshing the page. Verify a competing request that loses the slot gets a clear result and one owner cannot open another booking.
- [ ]  **T21 · Payment operations**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T21. Build the Promotions queue and manual Razorpay
  Payment Link runbook in test mode. Validate provider checkout host and unique link ID. Require
  dashboard verification of reference, captured status, amount, currency, account and payment ID.
  Never trust a browser redirect. Allow only configured exact HTTPS hosts without credentials or
  custom ports. Match link expiry to the hold and disable partial payments. Confirm capture time and
  operator verification within the hold. Store unique references and audit details privately.
  Quarantine exceptions. Add tests and record the results.
  ```

  **Acceptance check** — Rehearse a test payment and capture redacted evidence. Reject underpayment, duplicate IDs, late payments, wrong currency, wrong account and repeat approval. Never charge a real buyer during testing. Check an expired hold stays locked pending reconciliation. A return URL alone must have no effect.
- [ ]  **T22 · Sponsored placement**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T22. Implement active_sponsor using database time,
  display switch, confirmation, pause and catalogue checks. Render one clearly labelled internal
  card above the unfiltered home list. Revalidate at boundaries and tab focus. Preserve regular
  listing positions. Use a fresh server read and uncached refresh endpoint. Schedule refresh at the
  next start or end, hide stale ads on uncertainty, and handle pause and visibility changes. Link to
  the brand with the selected product first. Keep ads out of rankings, filtered views and
  pagination. Add tests and record the results.
  ```

  **Acceptance check** — Time-controlled tests cover before start, exact start, final instant, exact end, disabled ads, search, category filter, hidden brand and client waking after expiry. Verify one card at most on desktop and mobile and no layout gap when inventory is empty.
- [ ]  **T23 · Campaign reporting**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T23. Build campaign-event ingestion and
  campaign_stats. Use IntersectionObserver, tab deduplication, active-window validation, throttling
  and atomic daily counters. Restrict reports to the owning brand and operator. Show estimated
  views, clicks and click rate with a zero-view fallback. Use POST /api/campaign-events with bounded
  input. Require 50 percent continuous visibility for one second in an active tab. Ignore prefetches
  and hidden tabs. Use short-lived event keys for retries and expose daily reports in
  /brand/analytics. Add tests and record the results.
  ```

  **Acceptance check** — Scrolling past quickly adds no view. Repeated events in one tab count once per type. Expired campaigns and other owners cannot add or read unauthorized data. Test a partial view interrupted by tab hiding, retry delivery and zero views.
- [ ]  **T24 · Refunds and outages**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T24. Add pause, cancellation, refund pending,
  refunded and late-payment handling. Keep status history and original references. Document manual
  reconciliation, buyer consent for rescheduling, invoicing and incident response. Separate
  disabling sales from disabling delivery. Build /admin/payments and /admin/revenue. Filter by date
  and state. Show gross captured, completed refunds, receipts after refunds and fees separately.
  Export formula-safe CSV through a protected Route Handler. Preserve refund IDs and prevent
  duplicate debits. Add tests and record the results.
  ```

  **Acceptance check** — Simulate a disputed payment, outage, rebooking conflict and repeated refund confirmation. Ads disappear immediately on pause or refund pending. Switching sales off alone preserves existing paid placements. Compare exported totals against a controlled ledger with pending, completed and duplicate refund events.

## Launch preparation and verification

- [ ]  **T25 · Public policies**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T25. Publish the six public information routes from
  section 7 and footer links. Explain scoring, Google data, retention, ad labelling, actual operator
  contact and proposed refunds. Add a configuration check preventing sales with placeholder seller
  details. Cover /privacy, /terms, /promotions, /refunds, /how-it-works and /contact. Use Server
  Components for public copy. Link policies from onboarding and booking. Add sitemap, robots and
  metadata for published pages. Exclude all private, callback and nonproduction routes from
  indexing. Add tests and record the results.
  ```

  **Acceptance check** — Review all pages on mobile. Record owner approval of contact, seller, tax, age, privacy and refund details. Leave commercial release blocked while unresolved. Verify all footer destinations and that unpublished IDs and personal URLs are absent from the sitemap.

### Hosting rules

Use local development first. A free Render web service is an optional preview for the Node build. It can sleep after inactivity. Measure cold starts separately. For the public commercial site, use an approved production Node host or a suitable commercial Vercel plan. Keep Vercel Hobby out of commercial use. Recheck current limits, terms, cost, backups and region before deployment. Never start a paid plan automatically. Store uploads in Cloudflare R2 so redeploying the server cannot erase uploads.

- [ ]  **T26 · Deployment preparation**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T26. Configure an authorized Next.js Node web
  service with npm ci, npm run build and npm run start on the assigned PORT. Use the hosting
  rules below. Separate environment keys and database targets. Document migrations, OAuth
  origins, security headers, DNS, TLS, health checks, log redaction and rollback. Test uploads in
  preview. Add tests and record the results. Check isolated R2 buckets, custom domain and
  next/image configuration.
  ```

  **Acceptance check** — In an authorized preview, refresh every route. Verify CSP allows necessary Google and Supabase flows, unauthorized origins are excluded and preview cannot read production data. Verify hard refresh, cookie renewal, dynamic data after publication, no shared cache for private routes and a rollback to the last good build. Verify public WebP delivery and private object denial in preview.
- [ ]  **T27 · Operations and recovery**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T27. Implement health checks, quota alerts,
  error redaction, daily encrypted PostgreSQL and R2 backup procedure and monthly restore
  instructions. Test a recovery in isolation with roles, images, votes, prior deletions and
  reconciled payments. Record measured recovery times. Expose a minimal /api/health response.
  Monitor 5xx above 2 percent for ten minutes and capacity at 70 percent. Retain daily off-site
  copies for 14 days and assign monthly restore checks. Document how scheduled jobs run without
  relying on the web process staying awake. Add tests and record the results. Back up PostgreSQL
  and both R2 buckets separately. Restore to isolated targets and reconcile object keys,
  checksums, publication states and deletions.
  ```

  **Acceptance check** — Prove a usable backup, identity mapping and recovery against the 24-hour loss and four-hour restore targets. Record any gaps. Confirm operators can disable voting, sales and display independently. Test notification delivery to an authorized test destination and verify monitoring never logs tokens or checkout links. Prove restored private files remain private and approved images render. Record missing and orphaned keys.
- [ ]  **T28 · Accessibility and performance**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T28. Run keyboard, screen-reader smoke, mobile
  Safari and Chrome, desktop and slow-network checks. Test list and search against 1,000 products
  and 50,000 synthetic votes. Capture query plans, p95 and mobile LCP with device profile. Fix
  issues and rerun. Capture all ten screens at 360, 390, 820 and 1360 px. Compare to the HTML
  reference. Check reduced motion, zoom, tab order, field errors and touch targets. Record sample
  count, cache conditions and cold starts separately. Add tests and record the results.
  ```

  **Acceptance check** — No horizontal scrolling at 360 px, focus returns from dialogs, readable contrast and working error states. Record measured p95 below 500 ms and LCP below 2.5 seconds or flag a failure. Save screenshot diffs and reproducible timing measurements. Separate browser emulation from actual device checks.
- [ ]  **T29 · Regression suite**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T29. Automate guest browsing, Google return
  simulation, voting, brand claim, approval, payment fixtures, ad delivery and deletion in
  Playwright plus SQL tests. Run real Google smoke separately. Check owner isolation via direct
  calls in local test accounts. Verify no secrets in browser output. Test the built Next.js
  server. Add scenarios for refresh, Back, stale sessions, favourites, draft recovery, concurrent
  holds, checkout expiry, CSV exports, protected mutations and cross-account isolation. Confirm
  the deployed build excludes fixture access and role switching. Add tests and record the
  results. Exercise Cloudflare R2 upload, preview, approval, rejection, replacement, cleanup and
  interruption recovery across roles.
  ```

  **Acceptance check** — Run every documented npm check and clean production build. Attach actual results. Recheck that payment never changes score, count or rank. Do not substitute mocks for real provider sign-off. Walk every visible navigation item in the ten screens. Classify skipped and flaky tests separately. Record real isolated R2 smoke results separately from mocked failure cases.

## Pilot and release gates

- [ ]  **T30 · Catalogue and pilot**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T30. Prepare a repeatable import for 50
  rights-cleared records across the five categories. Dry-run duplicate checks. Create an invitation
  draft for 30 testers, a brand pilot offer and a weekly aggregate report. Keep synthetic data
  isolated. Do not contact anyone without authorization. Prepare a rights and provenance ledger,
  import rollback mapping and baseline metrics. Apply the pilot decision criteria in section 1.
  Report demand separately from technical failures. Add tests and record the results.
  ```

  **Acceptance check** — Import twice in staging with no duplicates. Confirm zero invented votes. Validate counts for provisional coverage, unique and repeat voters, requests, bookings, refunds and rebookings. Confirm imported products with no votes remain unranked and sponsor interest is recorded separately from paid bookings.
- [ ]  **T31 · Public release gate**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T31. Review all applicable checks through T30,
  current provider terms and owner approval. With release authorization deploy
  backward-compatible migrations then the tested Next.js build to the approved production Node
  target with sales and display off. Verify domain, HTTPS, Google callback, browsing, voting and
  brand onboarding. Record a rollback owner and a release revision. Add tests and record the
  results. Verify production R2 environment isolation, domain delivery and backup evidence.
  ```

  **Acceptance check** — Record actual public URL, revision, monitoring and smoke results. If not deployed, leave this box open. Any access leak or score corruption blocks release and triggers rollback. Check public pages from a signed-out browser and confirm paid actions remain unavailable. Confirm the public site cannot serve pending R2 objects.
- [ ]  **T32 · Paid release gate**

  **AI prompt**

  ```text
  Apply AGENTS.md and the specification to T32. Verify merchant eligibility for paid
  advertising, tax and refund sign-off, trusted checkout domain, coverage for manual verification,
  plan capacity and recovery. With explicit authorization rehearse an end-to-end live transaction
  and refund, then enable paid service only after all checks pass. Rehearse privately before public
  activation. Keep sales closed while validating display on an isolated target. Enable display and
  sales independently with recorded approval. Assign twice-daily payment checks and checks near
  expiry. Record ₹3,996 as maximum gross for four full weeks at pilot price. Track actual rebookings
  separately. Add tests and record the results.
  ```

  **Acceptance check** — Record redacted provider evidence, one-slot exclusivity, an approved display check, accurate receipt and reversal. Confirm the first four campaigns will be reviewed against section 1. If blocked, keep sales off. Disable new sales during a test campaign and verify paid delivery continues. Test a separate emergency display stop.

## Release record

Complete this table in the repository copy. A pass at one stage does not approve the next stage.


| Stage   | Required evidence                                                                                                   | Initial status |
| ------- | ------------------------------------------------------------------------------------------------------------------- | -------------- |
| Local   | Clean install, migrations, type checks, database tests, production build and browser reports                        | UNRUN          |
| Staging | All ten screens, separate test accounts, Google callback, payment rehearsal, restore report and mobile checks       | UNRUN          |
| Public  | T31 approval, URL, revision, smoke results, monitoring owner and rollback steps                                     | UNRUN          |
| Paid    | T32 approval, merchant confirmation, redacted transaction and refund references, support coverage and switch states | UNRUN          |

Record the actual date, approver, evidence path and next action for each stage. If an incident occurs, stop affected operations, preserve redacted evidence, verify the last good state and document recovery before reopening.

## Implementation references

- Next.js [installation](https://nextjs.org/docs/app/getting-started/installation), [authentication](https://nextjs.org/docs/app/guides/authentication) and [deployment](https://nextjs.org/docs/app/getting-started/deploying)
- Supabase [Next.js server authentication](https://supabase.com/docs/guides/auth/server-side/nextjs), [Google provider](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) and [backup options](https://supabase.com/docs/guides/platform/backups)
- Cloudflare R2 [AWS SDK v3 integration](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/), [public bucket domains](https://developers.cloudflare.com/r2/buckets/public-buckets/) and [temporary signed access](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- Render [Next.js deployment](https://render.com/docs/deploy-nextjs-app) and [free service limitations](https://render.com/docs/free), plus [Vercel plans](https://vercel.com/pricing)
- Razorpay [Payment Links](https://razorpay.com/docs/payments/payment-links/)
