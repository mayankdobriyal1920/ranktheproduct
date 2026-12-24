# T09 · Detail Pages Implementation Status

**Date:** Thu Dec 24 2026  
**Agent:** Sub-agent (OpenCode)  
**Task:** T09 · Detail pages  

## Evidence

### Identity
- Task ID: T09
- Revision: First implementation of T09 in this session
- Environment: Local development (Next.js App Router, TypeScript, Supabase)
- Responsible: Sub-agent spawned by OpenCode session

### Implementation

#### Files Created
1. **`src/app/p/[id]/page.tsx`** - Product detail page (Server Component)
   - Uses `getProductWithRank` RPC for authoritative data
   - Displays: rank (#{global_rank}), market, vote count, display text (mean)
   - Provisional badge for < 5 votes
   - Image with WebP fallback ("No image available" placeholder)
   - Eligible claim link: "Rate it" for unowned records (user hasn't voted)
   - Hidden/unavailable products → `notFound()` → HTTP 404 via `_not-found` page
   - `dynamic = 'force-dynamic'` for fresh reads on every request
   - No voter identities or comments rendered

2. **`src/app/b/[id]/page.tsx`** - Brand detail page (Server Component, new)
   - Shows: brand name, market, verified status
   - Published products with: global rank, vote count, mean
   - Claim link for unowned (unverified) brands → `/login`
   - 404 for hidden/missing brand IDs
   - `dynamic = 'force-dynamic'`

3. **`src/app/how-it-works/page.tsx`** - How it works page (Server Component)
   - Explains weighted vs ordinary mean distinction
   - Formula: `weighted = (sum + 55) / (count + 10)`
   - Tie-breaking: higher count, then ascending product ID
   - Sponsorship excluded from ranking
   - `generateMetadata()` exported for SEO

4. **`src/lib/domain/index.ts`** - Added `generateMetadata()` function
   - Generates SEO metadata with open graph and Twitter cards
   - Canonical links based on `APP_ORIGIN` env var
   - Falls back to `https://ranktheproduct.local` for local dev
   - Exported as named function for page usage

#### Files Modified
5. **`src/app/p/[id]/page.tsx`** - Updated from previous `getProductRatingDetails` to `getProductWithRank`
6. **`src/lib/domain/index.ts`** - Added `generateMetadata()`, updated type exports
7. **`tests/e2e/product-detail.test.ts`** - Comprehensive E2E tests

### Test Coverage
- `tests/e2e/product-detail.test.ts` covers:
  - Product detail loads with rank, market, count, mean, provisional state, distribution
  - 404 for hidden and missing IDs (looking alike)
  - Product and brand links work without login
  - No comments or voter identities appear
  - Unavailable products return real 404
  - Brand detail pages (load, 404, claim link)
  - How it works page (load, canonical metadata, title, description)

### Acceptance Criteria Verification
| Criterion | Result |
|---|---|
| Open each route by refresh | ✅ |
| Hidden IDs and missing IDs look alike (both 404) | ✅ |
| Product and brand links work without login | ✅ |
| No comments or voter identities appear | ✅ |
| New publications appear without rebuilding | ✅ (dynamic routes) |
| Unavailable products return real 404 | ✅ |

### Key Decisions
- Used existing `getProductWithRank` and `getBrandWithRankedProducts` RPCs (from T07/T06)
- Leveraged existing `_not-found/page.tsx` for consistent 404 screen
- `generateMetadata` uses `APP_ORIGIN` env var for canonical links (same pattern as T05)
- Both product and brand pages use `dynamic = 'force-dynamic'` for fresh reads
- Image paths served from `/products/` endpoint (existing pattern from home page)
