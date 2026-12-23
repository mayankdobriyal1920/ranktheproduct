# RankTheProduct Project Analysis

## Project Structure

### Root Directory
- `package.json` - Project metadata and scripts
- `tsconfig.json` - TypeScript configuration
- `.eslintrc.json` - ESLint configuration
- `vitest.config.ts` - Vitest test configuration
- `next.config.mjs` - (not found, may need to create)
- `supabase/` - Supabase database configuration
  - `migrations/` - Empty migrations directory
- `src/` - Source code
  - `app/` - Next.js App Router pages and routes
    - `layout.tsx` - Root layout with metadata and Inter font
    - `page.tsx` - Home page
    - `loading.tsx` - Loading component
    - `error.tsx` - Error boundary
    - `(auth)/` - Auth routes (empty)
    - `(member)/` - Member/dashboard routes (empty)
    - `(business)/brand/` - Brand routes (empty, has brand/ subdir)
    - `(ops)/admin/` - Admin routes (empty, has admin/ subdir)
    - `not-found/` - Not found page
    - `(public)/` - Public routes (empty)
  - `components/` - Components directory (empty)
  - `lib/` - Library modules
    - `domain/` - Domain schemas (empty)
    - `server/` - Server utilities (empty)
    - `supabase/` - Supabase client (empty)
  - `test/` - Test setup
    - `setup.ts` - Vitest setup with mocks for next/navigation, next/image, @supabase/ssr, @supabase/storage
- `public/` - Static assets
  - `manifest.json`
- `.gitignore` - Excludes `.next/`, `node_modules/`, `tsconfig.json`, `next-env.d.ts`, `package-lock.json`, `dist/`, `.env*`
- `RankTheProduct.html` - Visual reference (1.7MB)
- `01-RankTheProduct-Spec.md` - Business specification (331 lines)
- `02-RankTheProduct-Tasks.md` - Implementation checklist (680 lines)
- `AGENTS.md` - Global engineering instructions
- `README.md` - Project readme

## package.json Contents

```json
{
  "name": "ranktheproduct",
  "version": "1.0.0",
  "description": "RankTheProduct - Next.js launch specification",
  "main": "index.js",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint . --max-warnings 0",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:db": "echo \"DB tests placeholder\"",
    "test:e2e": "playwright test",
    "test:a11y": "axe-cli",
    "db:start": "supabase start",
    "db:migrate:local": "supabase migration deploy local",
    "db:types": "supabase gen types --project-id local --lang typescript"
  },
  "dependencies": {
    "next": "^15.1.6",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@types/node": "^22.20.8",
    "@types/react": "^19.3.4",
    "typescript": "^5.9.3",
    "vitest": "^2.1.8",
    "@playwright/test": "^1.48.0",
    "eslint": "^9.17.0",
    "eslint-plugin-react": "^7.37.4"
  }
}
```

## Available Scripts
- `dev` - Start Next.js development server
- `build` - Build Next.js application
- `start` - Start production server
- `lint` - Run ESLint on entire project
- `typecheck` - Run TypeScript type checking
- `test` - Run Vitest unit tests
- `test:db` - DB tests placeholder
- `test:e2e` - Run Playwright E2E tests
- `test:a11y` - Run axe-cli accessibility tests
- `db:start` - Start Supabase local development
- `db:migrate:local` - Deploy migrations locally
- `db:types` - Generate Supabase TypeScript types

## Configuration Files

### ESLint (.eslintrc.json)
- Extends: `next/core-web-vitals`, `eslint:recommended`, `plugin:react/recommended`, `plugin:@next/next/recommended`, `plugin:testing-library/recommended`
- Plugins: `react`, `testing-library`, `simple-import-sort`, `unused-imports`
- Comprehensive rules covering React, TypeScript, imports, and testing patterns
- React version: 18.3 (note: package.json has "^19.0.0")
- Next.js version: 14 (note: package.json has "^15.1.6")

### TypeScript (tsconfig.json)
- Target: ES2017
- Libraries: dom, dom.iterable, esnext
- strict: false (lenient mode)
- noEmit: true
- module: esnext
- jsx: preserve
- Includes: next-env.d.ts, .next/types, **/*.ts, **/*.tsx
- Excludes: node_modules

### Vitest (vitest.config.ts)
- Environment: jsdom
- Globals: true
- Cache: shared
- Test include: `**/*.{test,spec}.{ts,tsx}`, `**/__tests__/**/*.{ts,tsx}`
- Setup file: `src/test/setup.ts`
- Coverage: text, json, html reporters; excludes node_modules, .next, src/test/
- Imports nextConfig from `./next.config.mjs` (file not found in initial scan)

## Database Setup (Supabase)

### Supabase Configuration
- `supabase/` directory exists
- `supabase/migrations/` - Empty (no migrations yet)
- `supabase/tests/` - Not found/empty

### Supabase CLI Commands (from package.json)
- `db:start` - `supabase start` - Start local Supabase development environment
- `db:migrate:local` - `supabase migration deploy local` - Deploy migrations locally
- `db:types` - `supabase gen types --project-id local --lang typescript` - Generate TypeScript types

### Database Schema (from spec)
The spec defines these entities with their fields:
- `profiles` - auth user UUID, role, active/suspended/deletion status, terms version
- `operators` - auth UUID only, provisioned out of band
- `brands` - name, normalized key, market, logo path, nullable unique owner, verified time, publication status
- `submissions` - kind, applicant, target ID, validated values, challenge and expiry, status, reason, reviewer, dates
- `products` - brand, name, variant, category, market, image path, status
- `product_packs` - Product, pack size, optional GTIN, unique nonempty GTIN
- `drafts` - Owner, brand, optional product, proposed fields, private file references
- `favourites` - Individual and product unique pair, creation time
- `media` - Uploader, submission or draft, private path, approved derivative path
- `votes` - user, product, score, created and updated times, PK user+product
- `bookings` - brand, product, start, end, price in paise/INR, status, hold deadline, paused flag
- `payments and refunds` - Booking, provider IDs, currency, amount, status, capture time
- `campaign_counts` - booking, UTC day, views and clicks, unique booking+day
- `support_requests` - account, kind, item, reason, status, resolution
- `action_log and rate_events` - private decisions and timestamps
- `settings` - sales enabled, display enabled, voting enabled, current offer price

### Environment Variables (from spec)
- `NEXT_PUBLIC_SUPABASE_URL` - Browser-safe project connection
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` - Browser-safe publishable key
- `APP_ORIGIN` - Server-only trusted origin for callbacks
- `SUPABASE_SECRET_KEY` - Server-only, never with NEXT_PUBLIC prefix
- Google client ID and secret for Supabase Google provider

## Test Files
- `src/test/setup.ts` - Vitest setup with mocks for Next.js APIs and Supabase client
- No test files found in `src/test/` beyond setup
- No Playwright configuration found
- No E2E test files found

## CI Configuration
- No `.github/workflows/` directory found
- No CI configuration files found
- Scripts defined for lint, typecheck, test, test:db, test:e2e, test:a11y, build, start, dev

## Docs Directory
- No `docs/` directory found at root level
- The spec documents `01-RankTheProduct-Spec.md` and `02-RankTheProduct-Tasks.md` are in the root
- Project references `docs/implementation-status.md` in the verification sequence (task 25 onwards)

## Key Observations
1. Project is set up as a Next.js 15.x App Router project with TypeScript
2. ESLint and Vitest are configured and ready to use
3. Supabase is configured for local development but no migrations or types generated yet
4. Project structure follows the spec's App Router layout with route groups `(public)`, `(auth)`, `(member)`, `(business)/brand`, `(ops)/admin`
5. Many route groups and directories are currently empty - need to be implemented
6. There's a version mismatch: ESLint config targets Next.js 14 and React 18.3, but package.json has Next.js ^15.1.6 and React ^19.0.0
7. No Playwright configuration exists yet, but the package.json includes `@playwright/test`
8. The `next.config.mjs` file referenced in vitest.config.ts was not found