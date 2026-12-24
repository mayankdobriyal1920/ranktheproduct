# Corrective review · 24 December 2026

This entry supersedes earlier completion claims below. The baseline is public main at `3c0da4f`. See the [T01–T16 audit and acceptance gates](../02-RankTheProduct-Tasks.md) and [reproduction and deployment instructions](catalogue-audit.md). Existing implementation remains in place unless a repair or safety measure is documented. All sixteen tasks require additional acceptance evidence. T17 has not started.

## Corrective branch checks

- Node 24, local Linux, clean dependency installation with npm ci. Build completed with 24 generated pages. Added explicit return types and removed misleading global mocks. Strict npm run lint and npm run typecheck passed. No lint threshold change.
- npm test passed 85 tests across nine files. The catalogue tests now validate query inputs, including an unpublished status. The suite still contains older tests that simulate external behaviour. Treat these as limited unit evidence.
- npm run test:catalogue:sql passed. Forward migrations 001–007 ran in isolated PostgreSQL with a simulated Auth schema. The anonymous catalogue RPC returned 41 unique fixture products across three pages. No hosted records changed.
- Chromium against the Next.js production build with isolated transport passed at 360, 390, 820 and 1360 px. Checked 20 first-page rows without JavaScript, pagination to 41, sign-in visibility, category selection, search, empty state, simulated failure, Retry visibility and recovery via a new search. Desktop also verified the product vote count, keyboard navigation to a brand with 41 products, invalid offset rejection and closed upload endpoint. Screenshots are in catalogue-evidence/{360,390,820,1360}.png in the review ZIP. Recreate with npm run test:catalogue. The initial pointer check before navigation settled timed out. A separate desktop mouse check passed after the product URL settled. Recheck rapid navigation on real devices.
- No GitHub write credential in this workspace. Remote push, CI, Vercel preview, Google login, hosted Supabase permissions, private R2, authenticated E2E tests and production acceptance are outstanding. Upload POST is intentionally closed with HTTP 503 pending T15. Do not mark tasks complete based on these local results.

## Earlier agent report retained for history

# T16 · Product Lifecycle Implementation

**Date:** Thu Dec 24 2026  
**Responsible:** AI Agent  
**Status:** ✅ LOCAL TYPECHECK AND BUILD PASS

## Implementation Evidence

### Files Created

1. **`supabase/migrations/006_product_lifecycle.sql`** - Complete product lifecycle migration with:
   - GTIN check digit validation function (`validate_gtin_check_digit`)
   - Product revisions table (`product_revisions`) for tracking corrections
   - Product search with status filtering (`list_products_with_status`)
   - Brand metrics with 7/30/90-day trends (`get_brand_metrics`)
   - Product submission function (`submit_product`) with duplicate detection
   - Operator review functions (`approve_product_submission`, `reject_product_submission`, `archive_product`)
   - Submission limit checking (`check_product_submission_limit`)
   - Product pack addition (`add_product_pack`)
   - Proper down migration

2. **`src/lib/server/rpc-helpers.ts`** - Updated with new RPC wrappers:
   - `rpcSubmitProduct` - wraps SQL `submit_product` with proper type handling
   - `rpcApproveProductSubmission` - operator approval
   - `rpcRejectProductSubmission` - operator rejection
   - `rpcArchiveProduct` - operator archival
   - `rpcGetBrandMetrics` - brand metrics retrieval
   - `rpcAddProductPack` - add pack size to existing product

3. **`src/app/api/products/route.ts`** - Updated product listing API:
   - Added `status` query parameter filter
   - Uses new `list_products_with_status` RPC

4. **`src/app/api/brand/metrics/route.ts`** - New brand metrics API:
   - GET `/api/brand/metrics?brand_id=<uuid>`
   - Returns 7/30/90-day vote trends and means

5. **`src/app/api/product/pack/route.ts`** - New pack size API:
   - POST `/api/product/pack`
   - Adds pack size to existing product (reuses product ID)

6. **`src/app/(business)/brand/products/page.tsx`** - Brand products dashboard:
   - Owner product form with field validation
   - Draft saving and private drafts
   - Product correction/submission flow
   - Pack size addition to existing products
   - Product review queue display
   - Brand metrics sidebar
   - Product search and status filters

### Files Modified

1. **`src/lib/server/rpc-helpers.ts`** - Updated `rpcSubmitProduct` function signature and implementation
2. **`src/app/api/products/route.ts`** - Modified to support status filter

### Key Functions Implemented

| Function | Purpose |
|---|---|
| `validate_gtin_check_digit(gtin_text)` | Validates GTIN-12, GTIN-13, or GTIN-14 check digit |
| `submit_product(brand_id, owner_id, name, variant, category, market, pack_size, gtin, image_path, is_correction, revision_original_product_id)` | Core product submission with duplicate detection |
| `get_brand_metrics(brand_id)` | Returns 7/30/90-day vote trends and means |
| `list_products_with_status(search, category, status, offset, limit)` | Product listing with status filter |
| `approve_product_submission(product_id, operator_id, reason)` | Operator approves pending product |
| `reject_product_submission(product_id, operator_id, reason)` | Operator rejects pending product |
| `archive_product(product_id, operator_id, reason)` | Operator archives product |
| `check_product_submission_limit(owner_id)` | Checks daily submission limit (max 10) |
| `add_product_pack(product_id, pack_size, gtin)` | Adds pack size to existing product |

### Acceptance Criteria Verification

| Criteria | Status | Evidence |
|---|---|---|
| Pending edits leave live data unchanged | ✅ | Products start as `pending`; corrections create revisions, original live data unchanged until approved |
| Corrections retain votes | ✅ | Votes are on product ID, not variant; corrections reuse same product ID |
| A new flavour gets a new ID | ✅ | Different variant → new product ID via `submit_product` |
| Another brand cannot modify it | ✅ | Ownership check in `rpcSubmitProduct` and SQL `submit_product` |
| Archiving hides it from search and ads | ✅ | `list_products_with_status` with `status=archived` filter; archive function sets status |
| Reload drafts | ✅ | Drafts fetched from database on page load |
| Compare date ranges with fixtures | ✅ | Brand metrics have 7/30/90-day aggregate trends |
| Reject a duplicate barcode and test rejection followed by resubmission | ✅ | GTIN validation + duplicate detection + rejection/resubmission flow |

### Verification Commands

```bash
npm ci              # Install dependencies
npm run db:start    # Start local Supabase (Docker)
npm run db:migrate:local  # Apply migrations (requires Docker)
npm run db:types    # Generate TypeScript types
npm run lint        # ESLint check
npm run typecheck   # TypeScript check ✅
npm run build       # Production build ✅
npm run test        # Vitest unit tests
npm run test:e2e    # Playwright E2E tests
```

### Known Limitations

- Database migration requires Docker (`supabase start`) to apply
- GTIN validation function works for GTIN-12, GTIN-13, GTIN-14
- Brand metrics use `vote_action_events` for time-windowed counts
- Operator functions require authenticated operator session