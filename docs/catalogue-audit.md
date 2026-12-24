# RankTheProduct · catalogue recovery · 24 December 2026

Based on public main at `3c0da4fed6f6865d90aaaa632795195683ad19f1`. The first pass reviewed `ea957b7eb3f2a3505457b374a545e7fa8f0880e6`. This is a corrective branch. The T01–T16 table in [the checklist](../02-RankTheProduct-Tasks.md) records the scope reviewed. No live database writes or production deployment were performed.

## What went wrong

The existing homepage rendered no product rows on the server. It called a Server Action from an effect. Its shared Supabase client depended on the service-role variable, unlike the documented session configuration. Missing configuration could throw, and the action collapsed SQL errors into empty results. The old RPC also rounded a text expression, ranked after filtering and had output-column ambiguities. The deployed request's exact cause still needs the private runtime log and matching deployment SHA.

The homepage now queries a dedicated public projection with the publishable key, first-page HTML, explicit retry and empty states. SSR and incremental batches share the same query. The list uses database ranks and counts. The new product page reads a product-specific histogram. The brand page links back to public products. An initial browser run reached the product but stalled on client navigation to its brand. Use a direct brand link and disable automatic prefetch of the product and voting links on list rows. The existing T16 page had type and lint errors and called a server helper from browser code. A server action now handles its submission request. This does not certify brand mutations or their access policies.

The original upload handler put both pending and approved files under public/. POST /api/media is intentionally unavailable until the private R2 workflow passes T15. Check any previously published private objects with the owner. No production files were removed.

## Reproduce locally

Use a clean checkout with Node 24 and npm. The catalogue test builds the project with loopback-only settings. Use a disposable checkout without any production secrets. It needs Chromium installed by Playwright or a path in CHROMIUM_PATH. It writes screenshots to catalogue-evidence/. Do not deploy the resulting local test build.

```bash
npm ci
npx playwright install chromium
npm run test:catalogue:sql
npm run test:catalogue
npm run typecheck
npm test
npm run lint
```

The isolated fixture runs forward migrations in PGlite, a local PostgreSQL engine. It simulates the Auth schema and HTTP transport and calls the actual SQL functions as an anonymous role. The fixture contains 41 synthetic products. No fixture endpoint is shipped inside the Next.js app. It cannot certify hosted Supabase, Google login, R2 or role isolation.

## Before preview or deployment

1. Confirm the target branch and compare Vercel's deployment SHA with the intended commit. Check runtime logs for the failing homepage request. Redact credentials and personal data.
2. Confirm the deployed database schema and migration ledger. Original files mixed Goose Up and Down statements. Forward files now separate those rollbacks into supabase/rollback. Never run the rollback directory as a migration set. Never reset or replay baseline migrations against an existing project.
3. For an existing compatible preview with tables from 001 and the ranking helper from 004, review the schema and apply the additive 007_public_catalogue.sql under change control before serving the new UI. Reconcile differences to older migrations through reviewed forward changes. Installing 007 alone does not update existing legacy functions or repair a missing schema. Back up first. Verify anon RPC access, published-only data, role boundaries and counts in staging.
4. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for the intended environment before building. Set APP_ORIGIN to the exact app origin. Configure R2_PUBLIC_BASE_URL only for approved images. Rebuild after setting public configuration. Do not use a privileged key as a workaround.
5. Inspect guest rankings, search, reload, filters, the final batch, detail and brand navigation. Verify a genuinely empty database shows the empty message. If unavailable, inspect server logs for the catalogue error code. Check that approved products belong to approved brands. Never seed fake votes into production.
6. Require separate approval for any production action. Keep paid features disabled. Do not proceed to T17 until the reopened gates pass.

## Remaining work

T02 scripts and CI need cleanup. Some older tests contain hardcoded assertions, including brand and callback tests. Media tests mock processing and do not prove a real upload. Review policies in src/lib/server/rls-policies.sql before any deployment. They are outside the migration chain. Recheck protected routes and database grants with isolated accounts. Google, signed-in voting, full brand registration, staging of edits, moderation, GTIN and admin reporting remain unverified. The clean schema install checks syntax and dependencies. Exercise each mutation separately. In particular check the submission kind enum against the product flow and verify what a signed-in owner can write directly.
