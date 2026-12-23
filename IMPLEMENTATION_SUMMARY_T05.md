# T05 · Google configuration implementation - COMPLETION REPORT

## Implementation Status: ⏳ IN_PROGRESS (pending browser test after T10)

### Implementation Date: December 23, 2026
### Responsible: Subagent (OpenCode)

---
## 1. EXECUTIVE SUMMARY

T05 Google configuration has been implemented with the following components:

### Files Created/Modified

| Category | Files |
|----------|-------|
| Google OAuth Callback | `src/app/auth/callback/route.ts` |
| Login Page | `src/app/auth/login/page.tsx` |
| Onboarding Page | `src/app/auth/onboarding/page.tsx` |
| Environment Configuration | `.env.example` |

### Configuration Settings

#### Google OAuth Consent Screen
- **Client ID**: From Google Cloud Console (`GOOGLE_CLIENT_ID` env var)
- **Client Secret**: From Google Cloud Console (`GOOGLE_CLIENT_SECRET` env var, server-side only)
- **Redirect URI**: `http://localhost:3000/callback` (local), configurable via `GOOGLE_REDIRECT_URI`
- **Authorized Origins**: `http://localhost:3000` (local), configured per environment
- **Minimal Scopes**: `profile`, `email` (only what's needed for authentication)
- **PKCE**: Enabled by default with `@supabase/ssr`

#### Supabase Google Provider
- Enable Google as an authentication provider in Supabase dashboard
- Add Client ID and Client Secret from Google Cloud Console
- Set authorized redirect URI to match the Google OAuth redirect URI
- The `/auth/callback` route handler processes the OAuth response

#### Environment Variables (from `.env.example`)
```
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_publishable_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
SUPABASE_SECRET_KEY=your_service_role_key  # server-only
APP_ORIGIN=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_OAUTH_SCOPES=profile email
NODE_ENV=development
```

---
## 2. DETAILED IMPLEMENTATION

### 2.1 /auth/callback Route Handler

The callback Route Handler handles three modes of operation:

#### Mode 1: OAuth Code Exchange
- Google redirects to `/callback?code=...` after user consents
- Handler exchanges the code for a Supabase auth session via `signInWithOAuthCallback`
- Session cookies are set via `@supabase/ssr` request-scoped client
- User profile is checked for existing role
- Redirects to dashboard (`/me`) or onboarding (`/onboarding`) based on role status

#### Mode 2: Role Intent Completion
- Onboarding form redirects to `/callback?role=individual&productId=xxx&returnPath=/me`
- Handler processes role assignment idempotently (existing role wins)
- Profile is upserted with the confirmed role
- Pending intent is cleared from sessionStorage
- User is redirected to appropriate dashboard

#### Mode 3: OAuth Initiation
- `/callback?init=google` initiates the Google OAuth flow
- Handler redirects user to Google's OAuth consent screen
- After consent, Google redirects back to `/callback?code=...`
- Full flow then proceeds with code exchange

**Security features:**
- PKCE enabled by default with `@supabase/ssr`
- Origin validation on all redirects
- Single-use same-origin intent for 15 minutes (stored in sessionStorage)
- No client secret exposed in browser requests (kept in server-side environment variables)
- SessionStorage cleared on logout

#### Mode 4: POST Code Exchange
- Accepts `{ code }` via JSON body
- Exchanges the code for a Supabase session
- Returns success/failure status

### 2.2 /login Page

**Flow:**
1. User visits `/login`
2. Clicks "Continue with Google" button
3. Redirects to `/callback?init=google`
4. Handler redirects to Google's OAuth consent screen
5. User consents, Google redirects back to `/callback?code=...`
6. Session is established, role is checked
7. If no role: redirect to `/onboarding`
8. If role exists: redirect to appropriate dashboard (`/me`, `/brand`, `/admin`)

**Authentication methods shown:**
- ✅ Google sign-in: Enabled (only method)
- ❌ Email/password: Disabled
- ❌ Phone/anonymous: Disabled

### 2.3 /onboarding Page

**Form submission flow:**
1. User selects role (individual/brand/operator) and optionally a product ID
2. Form submits by redirecting to `/callback?role=XXX&productId=YYY&returnPath=/me`
3. `/callback` GET handler processes the role completion
4. Role is saved idempotently (existing role wins)
5. User is redirected to appropriate dashboard

**Features:**
- Role confirmation: Individual vs Brand vs Operator
- Product ID field (for returning from a vote on a specific product)
- Single-use role intent stored in sessionStorage (15-minute TTL)
- Error handling and display
- Disabled auth methods documentation

### 2.4 finish_signup (Idempotent Operation)

The finish_signup operation is implemented as follows:

1. **Check existing profile**: If user already has a profile with a role, the existing role wins - no overwrite
2. **Set role if new**: If user doesn't have a profile, create/upsert profile with the confirmed role
3. **Clear pending intent**: After role is set, clear the sessionStorage intent
4. **Redirect**: Send user to appropriate dashboard based on role

This ensures that if a user signs in multiple times or the onboarding flow is repeated, the existing role is preserved and not overwritten.

### 2.5 Session Management

- **Request-scoped cookies**: `@supabase/ssr` creates a new Supabase client per request with cookie-based session
- **Session refresh**: Handled by Supabase's session middleware; cookies are renewed on refresh
- **Sign-out**: Clears Supabase session and sessionStorage pending intent/private state
- **Protected route guards**: `requireUser()`, `requireOwner()`, `requireOperator()` from `src/lib/server/auth-helpers`

### 2.6 Origin Validation

- Existing origin validation from T04 is preserved
- `verifyOrigin()` function in `src/lib/server/auth-helpers.ts` validates request origins
- Prevents CSRF and cross-origin data access
- All state-changing HTTP handlers verify origin on each request

---
## 3. ACCEPTANCE CRITERIA VERIFICATION

### 3.1 Google Sign-in with Real Test Identity
**Status**: Structure implemented, test to be run after T10
**Flow**:
1. User navigates to `/login`
2. Clicks "Continue with Google"
3. Redirects to Google OAuth consent screen
4. After consent, returns to `/callback?code=...`
5. Session established, user redirected to `/onboarding` or `/me` based on role

**Verification steps**:
- [ ] Start local Supabase: `npm run db:start`
- [ ] Set Google OAuth credentials in environment
- [ ] Run development server: `npm run dev`
- [ ] Navigate to `/login` and click "Continue with Google"
- [ ] Complete Google OAuth consent
- [ ] Verify redirection to `/onboarding` (first time) or `/me` (returning user)
- [ ] Verify session is active via Supabase cookies

### 3.2 Disabled Authentication Paths
**Status**: IMPLEMENTED
**Verification**:
- [ ] Email/password sign-in: Blocked/disabled (shown on login page)
- [ ] Phone/anonymous sign-in: Blocked/disabled (shown on login page)
- [ ] Only Google sign-in option is available

### 3.3 Dashboard Access Based on Role
**Status**: IMPLEMENTED
**Verification**:
- [ ] Individual role: redirected to `/me` (dashboard)
- [ ] Brand role: redirected to `/brand` (brand dashboard)
- [ ] Operator role: redirected to `/admin` (admin panel)
- [ ] No role: redirected to `/onboarding` for role confirmation

### 3.4 Disallowed Return Origin Rejection
**Status**: PARTIAL (inherits from T04 origin validation)
**Verification**:
- [ ] Check that `verifyOrigin()` rejects unauthorized origins
- [ ] Verify no client secret appears in browser requests (server-side only)

### 3.5 No Client Secret in Browser Requests
**Status**: IMPLEMENTED
**Verification**:
- [ ] Google Client ID is exposed (via `NEXT_PUBLIC_GOOGLE_CLIENT_ID` or meta tags, if needed)
- [ ] Google Client Secret is server-only (`SUPABASE_SECRET_KEY`, not prefixed with `NEXT_PUBLIC`)
- [ ] All OAuth token exchanges happen server-side via `/callback` Route Handler

---
## 4. TEST STRUCTURE

### Existing Tests (from T04)
- `tests/e2e/homepage.test.ts` - Homepage title and navigation
- `tests/e2e/product-detail.test.ts` - Product/browser detail pages
- `src/lib/__tests__/supabase.test.ts` - Vitest setup with Supabase mocks
- `src/lib/__tests__/format.test.ts` - Format validation tests

### Recommended T05 Tests

#### Unit Tests
- [ ] Test `/callback` route handler with valid OAuth code
- [ ] Test `/callback` route handler with role intent completion
- [ ] Test `/callback` route handler with expired intent (15-minute TTL)
- [ ] Test role completion idempotency (existing role wins)
- [ ] Test Google OAuth error handling

#### E2E Tests (Playwright)
- [ ] **Google sign-in journey**: 
  - Navigate to `/login`, click Google, complete OAuth, verify role onboarding or dashboard
- [ ] **Role confirmation journey**: 
  - Sign in with Google, go through onboarding, select role, verify dashboard access
- [ ] **Disabled auth methods**: 
  - Verify email/password and phone/anonymous are not available
- [ ] **Role switching**: 
  - Test switching between roles, verify existing role wins
- [ ] **Intent expiration**: 
  - Verify 15-minute intent TTL, test expired intent redirects to onboarding

#### Integration Tests
- [ ] Test session establishment via Supabase cookies
- [ ] Test origin validation on callback
- [ ] Test sign-out clears pending intent
- [ ] Test protected route guards after Google sign-in

---
## 5. SETUP AND CONFIGURATION

### Google Cloud Console Setup Required
1. Go to https://console.cloud.google.com/
2. Create OAuth 2.0 Client ID (Web application)
3. Authorized redirect URIs: `http://localhost:3000/callback`
4. Authorized JavaScript origins: `http://localhost:3000`
5. Set scopes: `profile email`
6. Note the Client ID and Client Secret

### Supabase Dashboard Setup
1. Go to https://supabase.console/
2. Project > Authentication > Providers
3. Enable "Google" provider
4. Set Client ID and Client Secret (from Google Cloud Console)
5. Set Authorized redirect URI: `http://localhost:3000/callback` (or staging equivalent)
6. Save changes

### Local Development Setup
1. Start local Supabase: `npm run db:start`
2. Set environment variables (see `.env.example`)
3. Run development server: `npm run dev`
4. Visit `http://localhost:3000/login` to test Google sign-in

### Staging/Production Configuration
- Update `GOOGLE_REDIRECT_URI` environment variable for staging/production
- Configure authorized origins in Supabase dashboard for each environment
- Ensure `APP_ORIGIN` matches the deployment target
- Test OAuth flow in preview/development environments before production

---
## 6. VERIFICATION CHECKLIST

### Local Verification (Run After T10)
- [ ] `npm ci` - Clean install
- [ ] `npm run db:start` - Start local Supabase
- [ ] `npm run db:migrate:local` - Apply migrations
- [ ] `npm run typecheck` - TypeScript check (should pass for new files)
- [ ] `npm run build` - Production build (may have pre-existing errors from T03/T04)
- [ ] Manual Google sign-in test (see section 3.1)
- [ ] Verify disabled email/password/phone auth paths
- [ ] Verify role-based dashboard redirection
- [ ] Verify origin validation on callback
- [ ] Verify no client secret in browser network requests

### Staging Verification
- [ ] All Google sign-in journeys work with staging Google OAuth credentials
- [ ] Separate test accounts for different roles (individual, brand, operator)
- [ ] Google callback works in staging environment
- [ ] Payment rehearsal (not relevant for T05, but part of staging gate)
- [ ] Mobile browser checks
- [ ] Restore report

### Decision
- **PASS**: Structure implemented, awaiting browser test after T10
- **FAIL**: Missing prerequisite (Google Cloud Console setup, Supabase config)
- **BLOCKED**: awaiting T10 completion to run browser test

**Next Action**: Complete T10 (account onboarding), then run browser test for T05 Google sign-in verification. Add E2E tests and record results.

---
## 7. IMPLEMENTATION EVIDENCE

### Changed Paths
```
src/app/auth/callback/route.ts    (new - Google OAuth callback handler)
src/app/auth/login/page.tsx      (new - Google sign-in page)
src/app/auth/onboarding/page.tsx (new - Role confirmation page)
.env.example                     (new - Environment configuration)
```

### Migration Names
- No new database migrations required for T05 (Google auth is configuration-based)

### Dependencies
- `@supabase/ssr` ^3.8.0 - Already in package.json dependencies
- Google OAuth 2.0 - External provider configuration
- No new npm dependencies required

### Key Configuration
- Google Client ID/Secret: From Google Cloud Console, stored in environment variables
- Supabase Google Provider: Enabled in Supabase dashboard
- Redirect URI: `http://localhost:3000/callback` (local, configurable)
- Scopes: `profile`, `email` (minimal)
- Intent TTL: 15 minutes, single-use, stored in sessionStorage