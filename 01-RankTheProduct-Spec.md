# RankTheProduct | Next.js launch specification

Version 3.0 · 23 December 2026 · Companion to [02-RankTheProduct-Tasks.md](02-RankTheProduct-Tasks.md)

**Product goal.** Visitors can compare packaged foods at a glance. Anyone can browse. Individuals sign in with Google to rate foods they have tried. Verified brands list products for free and can buy a labelled placement. Sponsorship never affects organic rank, score or search results.

**How to use this document.** Use sections 1–5 for business decisions, sections 6–8 for implementation and release requirements, and section 10 to locate the requirement behind each task. Follow the task file for execution order, commands and acceptance tests. Use [RankTheProduct.html](RankTheProduct.html) for the ten visual designs. Rebuild them as connected Next.js pages. Keep the reference files outside the public directory. The prototype’s sample scores, account switcher and simulated payments are development references only.

This is a specification. Implementation, provider configuration and release verification remain separate work.

### One task per approval

[AGENTS.md](AGENTS.md) governs execution and session recovery. Follow T01–T32 in order. Implement only the authorized task. When credentials are needed, check existing settings without printing values. Ask for the missing names, minimum permissions and secure setup for this task only. Never ask for secrets in chat. If blocked, finish independent work within this task and wait.

Test every applicable acceptance criterion and prior affected functionality. Fix failures and retest. Record real evidence in `docs/implementation-status.md`. After all required checks pass, mark only the current task [x] and VERIFIED. Review the staged diff, commit the task and its documentation together, push to the approved branch and verify the remote contains the commit. Report its SHA, test results, progress and manual checks. A failed push blocks handoff even when the local checkbox is marked. Preserve the commit and retry delivery.

**Ask before the next task and stop.** Only a clear reply authorizing the next task allows progress. Questions, corrections and credentials do not authorize advancement. After T32 give the final report and stop. Production actions require separate authorization, including pushes that trigger production deployment.

## 1. Smallest viable business

Start with one global English catalogue and India-based promotion sales in INR. Pilot packaged snacks, chocolates, biscuits, instant noodles and drinks. Record the market of each formulation. The global list pools votes across users worldwide. Label it “Community rankings” and show the vote count. No claim of a representative national survey.

| Decision | Launch rule |
|---|---|
| Product supply | Admin seeds factual records. Verified brand owners add products to their own brand. Individuals can rate and save products. |
| Listing cost | Free. Do not charge ₹999 annually for a page that already exists. |
| Paid offer | Test ₹999 total for 7 consecutive days in the single homepage Sponsored position. One brand and one approved product per booking. No automatic renewal. |
| Inventory | One exclusive slot at a time. Sell only confirmed availability. Four complete weeks earn at most ₹3,996 gross at this price. |
| Evidence of value | Give the buyer dates, estimated card views and clicks to the brand page. State that counts are approximate and include repeat visits. No traffic guarantee. |
| Scope limits | No comments, written reviews, public voter profiles, individual catalogue submissions, passwords, OTP login, mobile app, subscriptions, external ad creatives or personalized public rankings. |

**Commercial test.** This is a test of willingness to pay. Four bookings a month cannot sustain much overhead. After four completed campaigns, ask every buyer about a repeat booking. If three or more slots sold and two buyers want to rebook, test a higher price for future dates. If none renew, interview buyers before building more ad inventory. Keep historic bookings at their agreed price.

## 2. Four access levels

| Actor | Can do | Cannot do |
|---|---|---|
| Guest | Scroll, search, filter, open public products and brands, see scores, methodology and sponsor | Submit a rating, view voter identities or enter private dashboards |
| Individual | Guest actions plus create, edit or remove own rating, save favourites, view private history, discover unrated foods and request account deletion | Add products, manage brands or purchase placement |
| Brand | Guest actions plus apply for one brand, claim an existing record, manage approved catalogue, request promotion and see own results | Vote, self-approve, modify another brand or delete ratings |
| Operator | Review claims and products, seed catalogue, verify payment, schedule, suspend, audit and process support requests | Assign arbitrary scores, sell organic positions or vote |

One Google identity has one account type. Require a single role choice on first use. No client role switching. Support may correct an unused account only after checking for votes, brand ownership and bookings. Operator access is provisioned separately by trusted database migration using a verified Google account UUID. Operator permissions take precedence over other roles.

## 3. Screen and action contract

| UI | Next.js routes | Core tasks | End result |
|---|---|---|---|
| 01 Rankings | `/`, `/?q=&category=&sort=` | T06–T08, T22 | Browse, search, sort, filter, scroll and see labelled sponsorship |
| 02 Google sign-in | `/login`, `/auth/callback`, `/onboarding` | T05, T10 | Google only, confirm first role, return to intended action |
| 03 Product detail | `/p/[id]`, `/b/[id]` | T07, T09 | Product image, score, distribution, rank, brand and related products |
| 04 Voting | `/p/[id]/vote` | T11–T12 | Create, change or remove a single personal vote |
| 05 Individual dashboard | `/me`, `/me/favourites`, `/me/discover`, `/account` | T12, T17–T18 | Personal history, favourites, discovery, support and deletion |
| 06 Brand registration | `/brand/register`, `/brand/application` | T13–T16 | New brand or claim, proof, decision and resubmission |
| 07 Brand dashboard | `/brand`, `/brand/products`, `/brand/analytics`, `/brand/promotions`, `/brand/payments`, `/brand/settings` | T16, T18, T20–T24 | Owner metrics, products, reports, bookings and profile updates |
| 08 Add product | `/brand/products/new`, `/brand/products/[id]/edit` | T15–T16 | Draft, upload, preview, duplicate checks and submission |
| 09 Promotion and payment | `/brand/promotions/new`, `/brand/promotions/[id]` | T19–T24 | Inventory, hold, hosted payment, confirmation, campaign and refund |
| 10 Administration | `/admin` and subpages for brands, products, promotions, payments, revenue, users, support and activity | T04, T14, T16–T24 | Operator decisions, reconciliation, reporting and audit log |

Navigation must survive direct links, hard refresh, Back and Forward. Use Next.js Link and the App Router APIs. Keep filter state in URLs and private state out of URLs. Anonymous visitors can browse. Show only permitted actions for the current account. Each protected action must independently enforce its permissions even when called directly.

Use shared navigation, accessible form controls, product cards, score labels and status badges. Every data view needs a loading state, an empty state, a recoverable error and a successful result. Keep entered values during retryable failures within the same authorized session. Every visible action must navigate, submit or explain why it is unavailable.

### Rankings and product details · UI 01 and 03

1. **Home /** opens directly on the ranked list. Compact header with wordmark, search and “Sign in”. No splash screen. Offer All plus five category filters. An active sponsored card appears above the unfiltered list only. Leave no empty placeholder when unsold.
2. **Example organic row** — “#3 · Example Cocoa Crunch · Example Foods · India · 8.4/10 · 126 votes · Rate”. Include pack thumbnail or consistent fallback. Show 20 rows initially. Load the next 20 near the bottom, with a keyboard-accessible Load more button and end message. Preserve search, filter and scroll on Back.
3. **Search** matches product, flavour and brand using trimmed case-insensitive literal substring matching. Debounce 250 ms, cancel stale requests, cap at 80 characters. Empty query resets. A search or category filter hides sponsorship. Preserve global ranks when filtering. No results shows “No products found” and Clear filters. Network failure shows Retry.
4. **Product /p/[id]** shows approved identity, market, category, score, count, global rank if eligible, related brand link and Rate. No review feed. **Brand /b/[id]** shows approved brand name, logo, verified status and published products. Show a claim link for unowned records. Unknown and hidden records use the same unavailable screen.

Use URL parameters `q`, `category` and `sort`. Default to weighted rank. Most votes orders by eligible count descending with global order as the tie-breaker. My ratings is a private individual-only filter. Never include vote values or user IDs in the query string. Suppress sponsorship outside the default unfiltered homepage. Reset pagination when controls change.

Product detail includes approved pack size, accessible image zoom, a ten-bin histogram and related published products. Histogram counts must sum to the displayed vote count. Use canonical links and server-generated metadata. Missing and hidden records return the same HTTP 404 without exposing private titles or images.

### Google access, rating and personal dashboard · UI 02, 04 and 05

- **Sign-in /login** offers “Individual — rate products” and “Brand — list and promote products”, followed by “Continue with Google”. Existing users can sign in directly. Remember intended role and safe internal destination for 15 minutes. No email field, password, recovery, phone or guest voting. Explain that Google supplies identity and email privately.
- **Callback /auth/callback** uses Supabase Google OAuth with PKCE. Exchange once. Validate session server-side for protected operations. For a new user confirm the chosen role and terms version, or prompt if missing. Existing stored role wins. Resume the original product or dashboard. Never auto-submit a vote. Cancelled or failed login offers retry and returns to browsing.
- **Rate** opens a panel with ten numbered buttons, from 1 “Disliked” to 10 “Loved”, with no default for a first vote. Ask “Have you tried this product?” and require confirmation. Save explicitly. Existing voters see their selection, Update and Remove. Confirm removal. Disable pending actions. Refresh authoritative count and list after success. If session expires, preserve intent and require sign-in again.
- **Account /account** shows account type, sign out and request deletion. Individuals can see their own votes. Clear private state on logout. For unsupported actions, explain the account type needed.

Support the vote panel through a direct link at `/p/[id]/vote`. After a save, update or removal, refresh authoritative ratings, rank, distribution, personal history and affected lists. One successful mutation must never create two votes. A user returning from Google must explicitly confirm the action.

The individual dashboard shows rating history, counts and a private category summary based on that individual's current ratings. Offer category filtering and sorting by most recent, highest personal rating, lowest personal rating and product name. Favourites persist across devices and can be removed without affecting votes. Discovery shows published products the individual has yet to rate. Hide unavailable products. Show a helpful empty state for new accounts. Provide private support and account controls at `/account`.

### Brand application, catalogue and promotion · UI 06–09

**/brand** shows a three-step path — Add or claim brand → Add product → Promote. Show status, rejection reason and next action in the dashboard. No automated mail system is required.

- **Brand application.** Search existing brands first. Select an unclaimed record or enter name (2–80 characters), market, official HTTPS website or public social page and optional logo. Accept plain text only. Explain that Google login identifies a person and does not prove brand control.
- **Verification.** Generate a random challenge valid for seven days. Operator checks it on the public official site or established brand social profile and checks that the applicant represents the correct business. Resolve ambiguity manually before approval. Never fetch arbitrary URLs on the server. Record reviewer, time, outcome and reason. Existing owner conflicts go to support. Approval attaches to the original brand and preserves products and votes.
- **Products.** Approved owners add name (2–100), flavour or variant (0–60), category, two-letter market code, pack size, optional barcode and one optional pack image. Require permission to use images. Same formulation in another pack size uses the existing record. A different flavour or formulation needs a separate record. Block normalized duplicates and review similar names.
- **Publication.** Submissions move from pending to approved or rejected. Reject with a reason and allow resubmission. Pending edits never replace live content. Preserve product IDs for corrections. Operators alone can archive discontinued products. Low ratings are never grounds for removal.
- **Promotion.** Select one published product, inspect the actual card preview, total price, dates, refund policy and available weeks, then request a slot. The card reads “Sponsored · Brand name · Product name · View brand”. Use approved assets only. Link internally to the brand page with that product first. Show no rank on the ad. Keep its ordinary ranked entry unchanged.

The application page shows the proof code, copy action, expiry, decision history and next step. An applicant may regenerate expired proof, invalidating the previous code. Rejection allows correction and resubmission. Only a verified owner may submit catalogue changes or request paid placement.

| Workspace | Required behaviour |
|---|---|
| Overview and analytics | Show published and pending counts, eligible votes, products awaiting a first rating, and 7, 30 and 90-day trends. Label the time window and use UTC day boundaries. Separate campaign metrics from ratings. Never disclose voter identities. |
| Products | Search by name or variant and filter by status. Save private drafts, reopen after sign-in, preview and submit. Validate optional GTIN length and check digit while preserving leading zeros. Flag conflicting codes. Store multiple pack sizes against one formulation. |
| Settings | Show the current approved profile beside proposed changes. Send public edits for review. The owner cannot change ownership, verification or approval status directly. |
| Promotions and payments | Show the approved preview, availability, request timeline, hold countdown, private payment link when eligible, verified receipt, refund status and past campaigns. Refresh at expiry and when the tab regains focus. |

### Operator dashboard · UI 10

At `/admin`, show queue counts and recent decisions. Link to `/admin/brands`, `/admin/products`, `/admin/promotions`, `/admin/payments`, `/admin/revenue`, `/admin/users`, `/admin/support` and `/admin/activity`. Counts must match the corresponding filtered records.

Each item shows ownership, history, status, evidence and permitted actions. Require reasons for rejection, suspension, refund and reinstatement. Recheck permissions and current state within every decision transaction. A stale review must reload the latest decision. Write actor, action, object ID, reason and time to an append-only private log. Routine decisions go through the application.

## 4. Ranking and trust

Each active individual has at most one current integer score from 1 through 10 per published product. A database constraint enforces uniqueness. Count only eligible votes from active individuals. Display the ordinary mean rounded to one decimal. Zero votes shows “No ratings yet”. Products with 1–4 votes show the average and “Provisional”. Put all products with fewer than five votes after ranked results, ordered by count descending then name and ID.

For eligible products sort by the following weighted score using full precision. Display the ordinary mean separately and explain the distinction on /how-it-works.

```text
weighted = (sum of eligible scores + 10 × 5.5) / (eligible count + 10)
```

The ten assumed votes at the scale midpoint limit early swings. Break ties by higher eligible count, then ascending immutable product ID. Calculate global ranks before filters. Example — five 10s give 7.000 weighted. One hundred 8s give 7.773 weighted, so the latter ranks higher. Advertising is absent from this calculation.

Store anonymous daily participation totals separately if needed. Compute weekly repeat participation from distinct users who saved a rating in both consecutive weeks using the private action log, excluding removals.

Use one SQL query over indexed votes for the pilot. Paginate a stable ordered result, reset after edits and deduplicate IDs as live counts move. Avoid a second score store until measured performance requires one.

Limit rating changes to 20 per rolling minute and 150 per rolling day per account, enforced transactionally. Limit brand and product submissions together to 10 per day per owner and promotion requests to three per day. Flag 25 new ratings (excluding edits) on one product within 10 minutes for review. A spike alone never removes votes. Operators can suspend abusive accounts with evidence, automatically excluding their votes. Reinstate reversibly. Google accounts do not prove one unique human.

## 5. Simple paid placement operations

Use **manual Razorpay Payment Links** for an eligible Indian merchant during the pilot. No payment API keys, webhooks or card collection in the app. Keep sales disabled until merchant approval for this use, tax treatment, invoicing, refund terms and live payment checks are complete. Browsing and voting still work.

1. Offer the next eight Monday 00:00 UTC starts at least 48 hours away. Show IST and UTC with exact end time. End is exclusive, exactly 168 hours later. A request alone reserves nothing.
2. Operator approves one request and atomically holds the week for 24 hours. Prevent overlapping held or booked inventory in PostgreSQL. At expiry hide checkout and keep the week locked until the operator reconciles payment and marks the unpaid hold expired. Display a clear unavailable state to competing applicants.
3. Operator creates a non-partial payment link in the merchant dashboard for ₹999 (99,900 paise) using the unique booking reference. Match expiry to the hold. Store provider link ID and approved HTTPS checkout address privately. Owner sees Pay in the dashboard. Reject alternate hosts, credentials in URLs and client-defined amounts.
4. Operator checks the merchant dashboard for full captured payment, correct merchant, reference, link, amount, currency, payment ID and time. Save unique payment ID and verification timestamp. Verify within the hold and recheck provider status before releasing any expired hold. A screenshot, redirect or browser field can never activate promotion.
5. Confirm the booking in one transaction. Serve only when confirmed, current database time is in the booked interval, brand and product remain approved and ads are enabled. No scheduler is needed. Disable cached expired cards and refresh at both boundaries and tab focus.
6. If payment arrives late, mismatches the order or collides with a confirmed booking, quarantine for review. Never displace an existing buyer. Offer a new week with explicit consent or issue a full refund. Duplicate payment IDs cannot create two placements.
7. Proposed policy — full refund before start or for operator failure to deliver. After start, no voluntary cancellation unless required by applicable terms or law. Handle disputes and rights complaints immediately by pausing display. Reconcile daily, record provider refund reference and update status only after confirmation. Never reassign a refunded booking automatically.

**State model.** requested → held → confirmed. Rejected, expired or cancelled requests do not display. Confirmed bookings derive scheduled, live and ended from time. A pause hides the card while retaining the reservation. Refund pending and refunded hide it immediately. Preserve financial history.

Count a view after at least half the card is visible continuously for one second in an active tab. Count clicks only for the active campaign. Deduplicate each event type per campaign per browser tab session. Validate server time and campaign eligibility, throttle ingestion and label counts as estimates. Never bill by these numbers.

**Reporting.** For each campaign, show the owner and operator estimated views, clicks and click rate (100 × clicks / views, or an unavailable label for zero views). Record accepted events once per event type per campaign per tab session, including across retries. Ignore prefetch requests. Check eligibility using database time. Refresh sponsor visibility at start, end, tab focus and periodically while visible. Hide the card when eligibility cannot be confirmed.

**Revenue.** Restrict financial exports to operators. Use unique payment and refund IDs, with amounts in integer paise. Show gross captured payments, completed refunds, receipts after refunds, fees and net receipts separately. Count refunds on completion and distinguish pending and disputed amounts. Show unknown fees as unavailable. Date and status filters apply equally to the screen and CSV. Escape spreadsheet formulas and omit checkout URLs, secrets and unnecessary personal data. Preserve the original quote and decision history when rescheduling.

## 6. Architecture and data boundaries

### Next.js runtime

| Layer | Implementation contract |
|---|---|
| Application | Next.js App Router, React, strict TypeScript, CSS Modules and shared global design tokens. Use npm and a committed lockfile. Pin compatible stable versions and a supported Node.js LTS. |
| Rendering | Server Components produce the first catalogue HTML and load protected data. Client Components handle interactive forms, charts, image previews, scrolling and browser visibility. Use next/link, next/navigation and next/image with approved sources and explicit dimensions. |
| Server | Use Server Actions for authenticated form changes and Node.js Route Handlers for HTTP endpoints. Share authorization and validation helpers. Server Components call the data layer directly. |
| Persistence | Local Supabase for development and isolated Supabase projects per deployed environment. Use PostgreSQL transactions, RLS and Google Auth. Store media metadata in Postgres and all uploaded objects in Cloudflare R2. All ranking, permission and booking decisions are authoritative in the database. |
| Hosting | Deploy a Node.js service with `npm ci`, `npm run build` and `npm run start` on the assigned PORT. A free Render instance is an optional preview. Use an approved production Node host or commercial Vercel plan for launch. Exclude static export and Vercel Hobby for this commercial service. |
| Payments | Manual Razorpay dashboard links for the approved pilot. Separate operator verification from buyer navigation. |
| Quality | ESLint CLI, strict type checks, Vitest, SQL tests, Playwright, axe, visual comparisons and continuous integration. |

| Location | Responsibility |
|---|---|
| `src/app/layout.tsx` | Shared metadata, typography, accessible navigation, error recovery and providers |
| `src/app/(public)/` | Server-rendered rankings, product pages, public brand pages and information pages |
| `src/app/(auth)/` | Sign-in, first-use role confirmation and callback Route Handler |
| `src/app/(member)/` | Individual dashboard, account controls, favourites and voting |
| `src/app/(business)/brand/` | Brand registration, products, campaign requests and read-only payment history |
| `src/app/(ops)/admin/` | Operator-only pages and queues. A route group is a layout tool, never a permission boundary. |
| `src/app/api/` | Search pagination, media, campaign events, protected exports, fresh sponsor lookup and health checks |
| `src/components/` | Reusable cards, score display, category controls, dialogs, form fields, tables, charts and status badges |
| `src/lib/supabase/` | Browser client, per-request server client and narrowly isolated privileged operations |
| `src/lib/server/r2/` | Server-only R2 client, private previews, publishing, deletion and retry handling |
| `src/lib/server/` | Server-only data access, identity and ownership checks, validated mutations and audit helpers |
| `src/lib/domain/` | Shared schemas, formatting, status labels and pure functions. SQL owns authoritative ranking and booking decisions. |
| `supabase/migrations/`, `supabase/tests/` | Versioned SQL, constraints, permissions and database tests |
| `tests/e2e/`, `docs/` | Cross-role journeys, visual baselines, runbooks and release evidence |

### Request flow and freshness

Create a new Supabase SSR client for each request. Use `@supabase/ssr` and the pinned framework’s cookie refresh mechanism. Verify identity with `getClaims()` or `getUser()` and check current account status and ownership at each protected read or write. Cookie refresh alone grants no permissions. Keep role and onboarding decisions server-side. Consume the OAuth code and validated internal return intent once. Discard expired or external destinations.

Start with fresh reads. Prevent shared caching of session responses, auth redirects, dashboards, personal filters, sponsor data and exports. Send only necessary serializable fields to Client Components. Public caching requires measured need, explicit invalidation and account-isolation tests. Approved changes must be visible without a new build. Browser storage may retain disposable preferences and anonymous event deduplication keys. It cannot establish permissions, prices or payment state.

### Cloudflare R2 image lifecycle

Cloudflare R2 is the sole upload store for product packs and brand logos. Use the AWS SDK for JavaScript v3 (`@aws-sdk/client-s3`) on the server, with the configured R2 endpoint and region `auto`. Use independent credentials and bucket pairs for development, staging and production. Example names are `ranktheproduct-private-dev` and `ranktheproduct-public-dev`. Confirm actual resources before use. No permanent local upload directory.

1. **Authorize.** Authenticate POST `/api/media` and verify ownership of the application, draft or approved brand. Generate the key on the server. Never accept client-supplied storage targets. No anonymous writes. Keep private objects inaccessible through public domains.
2. **Process.** Enforce the section 7 limits on the request stream and decoded image. Use Sharp in the Node.js runtime. Reject invalid, animated and unsupported input. Re-encode only a bounded, metadata-free WebP. Use an unpredictable versioned key for each upload.
3. **Stage.** Persist the private object and its ownership record. Expose an opaque media ID. Recheck permission for every preview. Use an authenticated no-store response or a short-lived signed GET. Never log signed links or send pending images through public image optimization.
4. **Approve and publish.** Record the operator decision against the exact revision before copying its derivative to a new public key. Verify the object and checksum, then switch the active database reference transactionally. Serve only approved images through the public custom domain. Keep the previous approved image available until the replacement succeeds.
5. **Recover.** Track publication and deletion attempts durably. Retry failed operations idempotently. If a database write fails after an object write, reconcile the unreferenced object. If copying fails, keep the draft pending publication. Never let a stale worker publish a superseded revision. Clean rejected files within seven days and remove abandoned files after checking active references. Invalidate affected public caches when removing an image.
6. **Verify.** Exercise upload, replacement, rejection, deletion, unauthorized access, private preview expiry and partial failures with isolated data. Use real nonproduction R2 for provider verification. Restore both buckets independently of the database under section 8.

### Database contract

Use UUID primary keys, UTC timestamps, foreign keys, check constraints and migrations. Keep base tables in an unexposed schema. Use narrowly granted RPCs in the exposed schema. Use RLS as defence in depth. No direct client writes to underlying tables.

| Entity | Essential fields and constraints |
|---|---|
| profiles | auth user UUID, role, active/suspended/deletion status, terms version and accepted time. No public identity fields. |
| operators | auth UUID only, provisioned out of band. No self-enrolment. |
| brands | name, normalized key, market, logo path, nullable unique owner, verified time, publication status. Unique normalized name plus market. |
| submissions | kind, applicant, target ID, validated proposed values, challenge and expiry when applicable, status, private reason, reviewer and dates. One pending content revision per target. Competing ownership claims are reviewed separately. |
| products | brand, name, variant, category, market, image path, status. Unique brand plus normalized name, variant and market. |
| product_packs | Product, pack size and optional GTIN as text. Unique nonempty GTIN. Each pack references the same product used for voting. |
| drafts | Owner, brand, optional product, proposed fields, private file references and last save time. Exclude from all public queries. |
| favourites | Individual and product as a unique pair, creation time. Only the individual can read or change this list. |
| media | Uploader, target, environment, private and approved R2 object keys, MIME type, dimensions, bytes, checksum, version, publication state, retry count and cleanup deadline. Never persist signed URLs. |
| votes | user, product, score, created and updated times. Primary key user plus product. Index product and created time. |
| bookings | brand, product, start, end, price in paise, INR, status, hold deadline, paused flag, payment link, unique reference, provider IDs and verification fields. Partial exclusion constraint over reserved time ranges. |
| payments and refunds | Booking, immutable provider identifiers, currency, amount, status, capture or completion time, recorded fees, operator and verification time. Refund references the payment. Prevent over-refunding. |
| campaign_counts | booking, UTC day, views and clicks. Unique booking plus day. No public writes. |
| support_requests | account, kind, item, reason, status and resolution. Publish a support address for guests. |
| action_log and rate_events | private decisions and short-lived action timestamps. No passwords, tokens, checkout URLs or raw identity documents. |
| settings | sales enabled, display enabled, voting enabled and current offer price. Operator only. Snapshot quotes at request. |

Normalize names by trimming, collapsing whitespace and case-folding. Do not silently merge similar brand names. Add indexes for active products, normalized lookup, owner queues and booking windows.

### Service interface

| Access | Operations |
|---|---|
| Public read | list_products(query, category, offset, limit, sort), get_product(id), get_brand(id), active_sponsor(), available_weeks() |
| Authenticated | finish_signup(role, terms), my_account(), request_deletion(), request_support(kind, item, reason) |
| Individual | my_votes(), set_vote(product, score, tried), remove_vote(product), my_favourites(), set_favourite(), my_discovery() |
| Brand | my_dashboard(), save_draft(), submit_profile_revision(), submit_brand(), submit_product(), request_week(), my_booking(), campaign_stats() |
| Operator | review_submission(), seed_record(), manage_booking(), moderate_account(), resolve_support(), update_settings(), verify_payment(), reconcile_refund(), revenue_report() |

### HTTP endpoints

| Method and path | Required response or effect |
|---|---|
| GET `/auth/callback` | Exchange the Google OAuth code via Supabase, set session cookies and redirect to a validated internal path. |
| GET `/api/products` | Validate literal search, category, sort, nonnegative offset and limit of 1–20. Return safe product fields and pagination state. Authorize personal filters separately. |
| GET `/api/sponsor` | Return the current approved card or none and the next refresh boundary. Never disclose future buyer details. |
| POST `/api/media` | Verify applicant or owner permission for the target. Bound the upload before decoding with sharp and return a private media reference. |
| POST `/api/campaign-events` | Accept a bounded campaign reference, event type and retry key. Validate the active window and increment daily totals atomically. No public counter reads. |
| GET `/api/admin/revenue` | Authorize each operator export, validate filters and stream a private CSV. |
| GET `/api/health` | Return minimal service status without configuration or identity details. |

Return only fields permitted to the caller. Errors use stable codes for login required, forbidden, invalid, duplicate, unavailable, rate limited and retryable failure. Include a safe request ID. Never return raw SQL or OAuth errors. Repeated requests must not double-apply decisions.

## 7. Security, privacy and accessibility

| Key or setting | Scope |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe project connection. Supply at build time for each environment. |
| `APP_ORIGIN` | Server-only trusted origin for callbacks and canonical links. Validate exact scheme and host. |
| `SUPABASE_SECRET_KEY` | Server only, only where a privileged operation cannot use the user session. Never prefix with NEXT_PUBLIC. |
| Google client ID and secret | Supabase Google provider settings. Only allow the intended OAuth callback origins. |
| `R2_ACCOUNT_ID`, `R2_ENDPOINT` | Server-only account and S3-compatible endpoint for this environment. |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Server-only credentials limited to necessary object operations on the assigned R2 buckets. No account administration. |
| `R2_PRIVATE_BUCKET`, `R2_PUBLIC_BUCKET` | Distinct pending and approved buckets per environment. Never reuse production buckets for tests. |
| `R2_PUBLIC_BASE_URL` | Configured HTTPS custom domain for approved images. Allowlist its host and path in next/image. |
| `DATABASE_URL` for database migrations | Restricted environment-specific deployment secret store. No frontend access. |
| Payment link hosts, seller details, support contacts | Validated operator configuration. Store sales, display and voting switches in the database. Default sales and display off. |
| Payment API keys | None for the manual Payment Links pilot. Do not request card data or put checkout links in logs. |

Validate configuration needed for the active features at startup. Keep future integrations disabled until configured. Keep a placeholder-only environment example. Ignore local secrets and isolate privileged credentials in server-only modules. Check the origin of state-changing HTTP requests and validate all input independently of the UI. Exclude credentials, customer data and payment links from logs, screenshots, traces and analytics.

- Enable only Google in Supabase. Disable email/password, magic link, phone, anonymous access and other providers. Register the Supabase provider callback at Google and exact app callback URLs in Supabase. Allow only local, staging and production destinations. Do not use open return URLs.
- Derive the actor from the validated session. Reject inactive users. For privileged SQL functions pin an empty search path, qualify objects, revoke default execute, grant specific roles and check authorization internally. Lock affected records during competing decisions. Never trust client role, owner, price or status.
- Accept optional JPEG, PNG or WebP up to 2 MB and 12 megapixels. Verify decoded image, strip metadata and re-encode to WebP up to 800 px. Reject animated files. No SVG or arbitrary remote images. Private staging storage, only approved derivatives public. Clean rejected uploads within seven days. Provide a fallback if processing fails.
- Apply restrictive CSP, frame denial, MIME protection, referrer policy and HTTPS. Render plain text, never raw user HTML. Keep private pages out of indexing. Limit anonymous event traffic by short-lived pseudonymous network counter where a trusted source is available. Drop suspicious traffic or disable counting if unavailable.
- Publish /privacy, /terms, /promotions, /refunds, /how-it-works and /contact before launch. Explain Google data, scoring, sponsor separation, support, rights, prices and data retention. Confirm seller identity, age policy, local requirements and actual contact details before enabling sales.
- Deletion requests immediately disable new activity. Resolve ownership and bookings before erasing a brand account. Remove individual votes, favourites, drafts, private uploads and identity within a target of 30 days, then remove the Auth user through a trusted operator process. Retain only required payment records under the approved retention policy. Purge rate events after 48 hours. Review logs after 90 days. Document backup ageing and reapply deletions after a restore.
- Support 360 px mobile screens, keyboard navigation, visible focus, 44 px tap targets, labelled controls, non-colour status, contrast of at least 4.5 to 1 for normal text, accessible dialogs and polite loading announcements.

Include only public, approved canonical pages in the sitemap. Keep private pages, callbacks, test data and preview deployments out of search indexes. Support reduced motion and zoom. Return focus after closing a dialog and keep errors associated with their fields.

## 8. Launch, operations and evidence

### Verification sequence

Run `npm ci`, `npm run db:start`, `npm run db:migrate:local` and `npm run db:types` in a local test environment. Run `npm run dev` separately during development. Use disposable databases for clean rebuilds. Test migrations against populated fixtures as well.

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

Verify the production build with `npm run start`. Playwright manages a separate test server. Capture all ten screens at 360, 390, 820 and 1360 px. Compare them with the prototype and record visual deviations. Test keyboard access, screen readers, Safari and Chrome, slow networks, expired sessions, Back and refresh. Verify account isolation with two individuals, two owners, a guest, a suspended user and an operator. Include concurrent voting, overlapping holds, repeated approvals, refund retries and sponsor expiry. Keep synthetic identities and payment fixtures out of production.

### Release gates

Record each task’s environment, commands, observed results and redacted evidence in `docs/implementation-status.md`. Use the task statuses in AGENTS.md. Mark individual checks PASS, FAIL, BLOCKED, UNRUN or N/A with reasons. A missing provider login or approval remains visible. Obtain authorization before external invitations, publication, production changes, purchases or real financial transactions.

**Before public launch.** Seed 50 accurate products across five categories with rights-cleared assets or placeholders. Do not seed votes. Prepare invitations for 30 testers to rate only products they have tried. Show provisional entries honestly. Test shareable deep links, Google sign-in on real devices, suspended accounts and direct unauthorized API calls. Check search and list response p95 under 500 ms in a representative pilot region using 1,000 products and 50,000 synthetic votes in test only. Target mobile LCP under 2.5 seconds on a documented test profile.

**Before paid launch.** Complete a test booking, competing hold, expiry, refund, pause and recovery drill. Record merchant approval and an authorized end-to-end payment check. Confirm daily support coverage. Keep billing off if evidence is missing. Clearly show “Promotions coming soon” when sales are off. Existing commitments continue unless separately paused.

**Operations.** Review pending payments twice daily and near hold expiry. Check availability, errors, failed sign-ins, moderation and provider quotas daily. Investigate sustained 5xx rates above 2% for 10 minutes. At 70% of a plan allowance forecast the next upgrade. Monitor free project pausing. Before accepting money use a plan and backup process meeting recovery targets. Free tiers carry no assumed SLA.

**Recovery.** Back up PostgreSQL and both Cloudflare R2 buckets separately to encrypted off-site storage daily. Keep a 14-day rolling set. Test restoration into isolation before launch and monthly, including identity mapping, votes, R2 object manifests, checksums, private access restrictions, published links, pending deletions and payment reconciliation. Restore only into isolated buckets and verify every referenced object. Target at most 24 hours of data loss and four hours to restore. Freeze sales and voting on suspected corruption, restore, reconcile provider payments, verify rankings and reopen deliberately. Roll back frontend to last good build and use tested forward database fixes. Never reset live data.

**Weekly measures.** Count approved products, products with at least five votes, distinct voters, repeat voters across weeks using privacy-preserving aggregates, promotion requests, completed bookings, paid rebookings and net receipts after fees and refunds. Interview brands about buyer interest. Keep search, rating and payment failures separate from low demand.

At T26, exercise deployment on an isolated preview and verify HTTPS, origins, secrets and rollback. At T31, release compatible migrations followed by the tested Next.js build with sales and display disabled. Record the public URL, revision, real Google smoke test and rollback owner. Roll back on a data leak or score corruption. At T32, rehearse display privately, verify an authorized live transaction and reversal, then enable the approved switches independently. Disabling sales blocks new orders while preserving confirmed campaigns. Disabling display hides all ads. Voting has its own switch.

## 9. Provider references

Recheck provider terms, supported versions, capacity, merchant eligibility and costs before deployment.

- Next.js [installation](https://nextjs.org/docs/app/getting-started/installation), [authentication](https://nextjs.org/docs/app/guides/authentication) and [deployment](https://nextjs.org/docs/app/getting-started/deploying)
- Supabase [Next.js server authentication](https://supabase.com/docs/guides/auth/server-side/nextjs), [Google provider](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) and [backup options](https://supabase.com/docs/guides/platform/backups)
- Cloudflare R2 [AWS SDK v3 integration](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/), [public bucket domains](https://developers.cloudflare.com/r2/buckets/public-buckets/) and [temporary signed access](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- Render [Next.js deployment](https://render.com/docs/deploy-nextjs-app) and [free service limitations](https://render.com/docs/free), plus [Vercel plans](https://vercel.com/pricing)
- Razorpay [Payment Links](https://razorpay.com/docs/payments/payment-links/)

## 10. Requirement map for T01–T32

Use the matching task ID in the checklist for its implementation prompt and acceptance checks. The task file holds progress and evidence.

| Task | Sections | Required outcome |
|---|---|---|
| T01 · Next.js project shell | 6 | App Router, navigation, responsive shell and build |
| T02 · Quality checks | 6, 8 | Continuous integration and reproducible checks |
| T03 · Database foundation | 6 | Migrations, constraints and generated types |
| T04 · Permission boundaries | 2, 6, 7 | Per-request authorization, RLS and audit |
| T05 · Google configuration | 3, 7 | Provider configuration and redirect checks |
| T06 · Ranking query | 4 | Eligible votes and global ordering |
| T07 · Catalogue read functions | 3, 6 | Safe queries and stable pagination |
| T08 · Public list and navigation | 3 | Guest rankings, search and navigation |
| T09 · Detail pages | 3, 7 | Public product and brand details and metadata |
| T10 · Account onboarding | 2, 3, 6 | Real Google callback, onboarding and session handling |
| T11 · Vote functions | 4, 6 | Transactional vote writes and limits |
| T12 · Rating interaction | 3, 4 | Rating panel, favourites and personal dashboard |
| T13 · Brand application | 2, 3 | Brand application, proof and conflict handling |
| T14 · Operator claim review | 3, 6 | Operator overview, claim review and catalogue seeding |
| T15 · Cloudflare R2 image uploads | 6, 7 | Media validation and approved assets |
| T16 · Product lifecycle | 3, 6 | Owner dashboard, drafts and publication |
| T17 · Trust and support | 3, 4 | Support, burst flags and moderation |
| T18 · Privacy and deletion | 7, 8 | Deletion, retention and restoration |
| T19 · Booking inventory | 5, 6 | Weekly inventory and competing holds |
| T20 · Promotion dashboard | 3, 5 | Promotion preview, requests and history |
| T21 · Payment operations | 5 | Hosted checkout and manual verification |
| T22 · Sponsored placement | 3, 5 | Sponsored display and expiry |
| T23 · Campaign reporting | 5, 6 | Campaign events and owner reports |
| T24 · Refunds and outages | 5, 8 | Disputes, refunds, exports and continuity |
| T25 · Public policies | 7 | Public policy pages and indexing |
| T26 · Deployment preparation | 6, 8 | Node preview and deployment rehearsal |
| T27 · Operations and recovery | 8 | Monitoring, backups and recovery drill |
| T28 · Accessibility and performance | 7, 8 | Accessibility, visual checks and performance |
| T29 · Regression suite | 8 | Cross-role regression suite |
| T30 · Catalogue and pilot | 1, 8 | Pilot catalogue, invitations and measures |
| T31 · Public release gate | 8 | Authorized public release |
| T32 · Paid release gate | 1, 5, 8 | Separate paid release and commercial review |
