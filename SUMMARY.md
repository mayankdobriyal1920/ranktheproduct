# RankTheProduct - Comprehensive Project Summary

## 1. Project Structure

### Root Directory Key Files
- `package.json` - Project configuration with scripts and dependencies
- `tsconfig.json` - TypeScript strict project config
- `.eslintrc.json` - ESLint configuration
- `vitest.config.ts` - Vitest test runner configuration
- `playwright.config.ts` - Playwright E2E test configuration
- `next.config.mjs` - (NOT FOUND - needs to be created)
- `supabase/` - Supabase database/configuration directory
- `src/` - Source code following Next.js App Router
- `public/` - Static assets
- Documentation: `01-RankTheProduct-Spec.md`, `02-RankTheProduct-Tasks.md`

### Directory Layout
```
src/app/                    # Next.js App Router
  layout.tsx               # Root layout with metadata
  page.tsx                 # Home page
  loading.tsx              # Loading component
  error.tsx                # Error boundary
  (public)/                # Public routes (empty)
  (auth)/                  # Auth routes (empty)
  (member)/                # Member/dashboard routes (empty)
  (business)/brand/        # Brand routes (empty)
  (ops)/admin/             # Admin routes (empty)
  not-found/               # Not found page

src/lib/                   # Library modules
  domain/                  # Domain schemas (empty)
  server/                  # Server utilities (empty)
  supabase/                # Supabase clients (empty)

src/components/            # React components (empty)
src/test/                 # Test setup
  setup.ts                 # Vitest mock setup

public/                    # Static assets
  manifest.json

.gitignore                # Excludes .next/, node_modules/, etc.
```

## 2. package.json Scripts

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `next dev` | Start development server |
| `build` | `next build` | Build for production |
| `start` | `next start` | Start production server |
| `lint` | `eslint . --max-warnings 0` | Run ESLint |
| `typecheck` | `tsc --noEmit` | TypeScript type check |
| `test` | `vitest run` | Run Vitest unit tests |
| `test:db` | `echo "DB tests placeholder"` | DB test placeholder |
| `test:e2e` | `playwright test` | Run Playwright E2E tests |
| `test:a11y` | `axe-cli` | Accessibility tests |
| `db:start` | `supabase start` | Start local Supabase |
| `db:migrate:local` | `supabase migration deploy local` | Deploy migrations |
| `db:types` | `supabase gen types --project-id local --lang typescript` | Generate types |

## 3. Configuration Files

### ESLint (.eslintrc.json)
- **Extends**: `next/core-web-vitals`, `eslint:recommended`, `plugin:react/recommended`, `plugin:@next/next/recommended`, `plugin:testing-library/recommended`
- **Plugins**: `react`, `testing-library`, `simple-import-sort`, `unused-imports`
- **Rules**: Comprehensive - 90+ rules covering React, imports, TypeScript patterns, testing
- **Settings**: React 18.3, Next.js 14
- **Note**: Version mismatch with package.json (Next.js ^15.1.6, React ^19.0.0)

### TypeScript (tsconfig.json)
- Target: ES2017
- Libraries: dom, dom.iterable, esnext
- strict: false (lenient)
- noEmit: true
- module: esnext, jsx: preserve
- Includes: next-env.d.ts, .next/types, all .ts and .tsx files
- Excludes: node_modules

### Vitest (vitest.config.ts)
- Environment: jsdom
- Globals: true
- Cache: shared
- Test includes: `**/*.{test,spec}.{ts,tsx}`, `**/__tests__/**/*.{ts,tsx}`
- Setup: `src/test/setup.ts`
- Coverage: text, json, html; excludes node_modules, .next, src/test/
- **Note**: References `./next.config.mjs` which doesn't exist

### Playwright (playwright.config.ts)
- testDir: `./tests/e2e` (doesn't exist yet)
- timeout: 30s
- headless: true
- webServer: `npm run start`, url: http://localhost:3000
- browsers: chromium (headless, 1280x720)
- Reporter: list + html (never open)

## 4. Database Setup (Supabase)

### Local Development
- `supabase/migrations/` - Currently EMPTY
- `supabase/tests/` - Not found/empty

### Supabase CLI Commands (from package.json)
- `db:start` → `supabase start` - Start local Supabase emulator
- `db:migrate:local` → `supabase migration deploy local` - Deploy migrations
- `db:types` → `supabase gen types --project-id local --lang typescript` - Generate TS types

### Database Schema (from Spec - 19 entities)
Key tables:
- `profiles` - auth user UUID, role, status, terms
- `operators` - auth UUID only (no self-enrolment)
- `brands` - name, normalized key, market, logo, owner, verified status
- `products` - brand, name, variant, category, market, image, status
- `votes` - user+product PK, score, timestamps
- `bookings` - brand, product, start/end, price in paise, status, hold deadline
- `favourites` - user+product pair, creation time
- `campaign_counts` - booking+day, views, clicks

### Environment Variables (required)
- `NEXT_PUBLIC_SUPABASE_URL` - Browser-safe connection
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` - Browser key
- `APP_ORIGIN` - Server-origin for callbacks
- `SUPABASE_SECRET_KEY` - Server-only (never NEXT_PUBLIC)
- Google OAuth client ID and secret

## 5. Test Files

### Vitest Setup (`src/test/setup.ts`)
Mocks provided:
- `next/navigation` - useRouter, useSearchParams, usePathname
- `next/image` - Reduced mock component
- `@supabase/ssr` - createClient with mocked RPC, auth, storage
- `react-dom` - Async import mock
- `@supabase/storage` - Mock storage client

### No test files currently exist
- No `.test.tsx` or `.spec.tsx` files found
- No Playwright test files in `tests/e2e/`
- `test:db` script is a placeholder

## 6. Missing/Needs Attention

### Critical Gaps
1. **`next.config.mjs`** - Referenced in vitest.config.ts but doesn't exist
2. **ESLint/TypeScript version mismatch** - Config targets Next.js 14/React 18.3, package has ^15.1.6/^19.0.0
3. **Empty route groups** - `(auth)`, `(member)`, `(business)/brand`, `(ops)/admin`, `(public)` all empty
4. **No migrations** - `supabase/migrations/` is empty
5. **No test files** - No actual test files beyond setup.ts
6. **No docs/** directory - Referenced in spec but doesn't exist

### To Implement (per Task Order)
- T01: Next.js project shell (layout, navigation, etc.)
- T02: Quality checks (lint, typecheck, test configs)
- T03: Database foundation (migrations, types)
- T04: Permission boundaries (RLS, helpers)
- T05: Google configuration (Supabase Google auth)
- T06-T32: Full implementation per task checklist

## 7. Verification Status
- `npm run lint` - Would run ESLint (config exists)
- `npm run typecheck` - Would run tsc (config exists)
- `npm run test` - Would run vitest (config exists, no tests)
- `npm run test:e2e` - Would run playwright (config exists, no tests)
- `npm run build` - Would build Next.js (needs next.config.mjs)
- `npm run db:start` - Would start Supabase CLI