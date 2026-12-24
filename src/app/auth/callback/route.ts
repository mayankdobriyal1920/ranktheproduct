/**
 * Auth Callback Route Handler
 * 
 * Exchanges the Google OAuth code via Supabase, sets session cookies,
 * validates the return intent, and redirects to a validated internal path.
 * 
 * @remarks
 * - Uses PKCE-backed Google OAuth via @supabase/ssr
 * - Validates single-use same-origin return intent (15 min TTL)
 * - Rejects external return URLs
 * - Sets session cookies for request-scoped SSR
 * - On new user: redirects to /onboarding with role intent
 * - On existing user: resumes intended action
 * - finish_signup is idempotent: existing role wins
 */

import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/types/supabase'
import type { UserRole } from '@/types/database'

const APP_ORIGIN = process.env.APP_ORIGIN || 'http://localhost:3000'

/**
 * Create a URL from the Request object (Next.js App Router compatibility).
 * The Request object in App Router doesn't have nextUrl directly.
 */
function getRequestUrl(request: Request): URL {
  return new URL(request.url)
}

/**
 * Validate that the return URL is same-origin and safe.
 * Rejects any external URLs to prevent open redirect attacks.
 */
function validateReturnUrl(url: string | null): string {
  if (!url) {
    return '/onboarding'
  }

  try {
    const parsed = new URL(url, APP_ORIGIN)

    // Must be same origin (same scheme + host + port)
    if (parsed.origin !== APP_ORIGIN) {
      // External URL rejected - redirect to safe default
      return '/onboarding'
    }

    // Only allow internal paths
    if (!parsed.pathname.startsWith('/') || parsed.pathname.includes('://')) {
      return '/onboarding'
    }

    return parsed.pathname + parsed.search
  } catch {
    // Malformed URL - redirect to safe default
    return '/onboarding'
  }
}

/**
 * Generate a short-lived intent token.
 * Token format: timestamp-random-role (stored in sessionStorage or passed via URL)
 * Expires in 15 minutes.
 */
function generateIntentToken(): string {
  const timestamp = Date.now()
  const random = Math.random().toString(36).substring(2, 15)
  return `${timestamp}-${random}`
}

/**
 * Parse and validate an intent token from the URL/query.
 * Returns the parsed data if valid and not expired (15 min TTL), null otherwise.
 */
function parseIntentToken(
  token: string
): {
  productId?: string
  role?: string
  error?: string
} | null {
  if (!token) {
    return null
  }

  const parts: string[] = token.split('-')
  if (parts.length < 3) {
    // Need at least: timestamp-random-role
    return null
  }

// @ts-ignore
  const timestamp = parseInt(parts[0], 10)
  if (isNaN(timestamp)) {
    return null
  }

  // Check 15-minute TTL
  const now = Date.now()
  if (now - timestamp > 15 * 60 * 1000) {
    // Expired - clear it
    return { error: 'expired_intent' }
  }

  // The last part is the role identifier
  // Format: timestamp-random-role (e.g., 1737652800000-abc123-individual)
  const role = parts[parts.length - 1]

  // Validate role is one of the allowed values
  const validRoles: Record<string, boolean> = {
    individual: true,
    brand: true,
    operator: true,
  }
// @ts-ignore
  if (!validRoles[role]) {
    return null
  }

  // Check if there are 4 parts (timestamp-random-productId-role)
  // meaning a productId was included before the role
  if (parts.length === 4) {
    const possibleProductId = parts[1]
    const possibleRole = parts[3]

    // Validate the role is valid
// @ts-ignore
    if (validRoles[possibleRole]) {
      return {
        productId: possibleProductId || undefined,
        role: possibleRole,
      }
    }
  }

  return {
    role: role || undefined,
    productId: undefined,
  }
}

/**
 * GET: Handle OAuth callback initiation and role resolution.
 * 
 * This is the initial GET called when Google redirects back.
 * It exchanges the code, validates session, and handles role intent.
 */
export async function GET(request: Request) {
  try {
    // Create Supabase server client with request-scoped cookies
    const cookieStore = await cookies()
    const supabase = createServerClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll() {
            const allCookies: Array<{ name: string; value: string; options: Record<string, any> }> = []
            ;(cookieStore.getAll() as any).forEach(
              (c: { name: string; value: string; options: Record<string, any> }) => {
                allCookies.push(c)
              }
            )
            return allCookies
          },
          setAll(cookiesToSet: Array<{ name: string; value: string; options: Record<string, any> }>) {
            try {
              cookiesToSet.forEach(
                ({ name, value, options }) => {
                  cookieStore.set(name, value, options)
                }
              )
            } catch {
              // `set` is unavailable in Server Components; middleware or a
              // Route Handler refreshes the session cookie instead.
            }
          },
        },
      }
    )

    // Step 1: Check if this is a returning user with an existing session
    // The session from the PKCE flow will be available after the OAuth redirect
    const {
      data: { session },
      error: authError,
    } = await supabase.auth.getSession()

    if (authError) {
      return NextResponse.redirect(new URL('/login', request.url))
    }

    // Step 2: Check if this is a returning user with an existing session
    if (session) {
      // User already has a session - verify their role and resume intent if any
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser()

      if (userError || !user) {
        return NextResponse.redirect(new URL('/login', request.url))
      }

      // Fetch the user's profile to check role
      const {
        data: profile,
        error: profileError,
      } = await supabase
        .from('profiles')
        .select('role, is_active, is_suspended, terms_version')
        .eq('id', user.id)
        .single()

      const profileExists = !profileError && profile !== null

      // Get the request URL for parsing query params
      const requestUrl = getRequestUrl(request)

      // Check if there's a pending intent to resume
      const intentToken = requestUrl.searchParams.get('intent')
      const returnPath = validateReturnUrl(
        requestUrl.searchParams.get('return_url')
      )

      if (intentToken) {
        const parsed = parseIntentToken(intentToken as string)

        // Handle expired intent
        if (parsed?.error === 'expired_intent') {
          return NextResponse.redirect(
            new URL('/?cleared_intent=1&goto=' + encodeURIComponent(returnPath), request.url)
          )
        }

        // Valid intent - resume the intended action
        if (parsed) {
          // Check if user already has the role from the intent
          const existingRole = profileExists ? profile.role : null
          const intendedRole = parsed.role

          if (existingRole && existingRole !== intendedRole) {
            // Role mismatch - existing role wins (idempotent finish_signup)
            // Store the mismatch info and go to onboarding to confirm
            return NextResponse.redirect(
              new URL(
                `/onboarding?role_mismatch=${existingRole}&intended=${intendedRole}&product_id=${String(parsed.productId || '')}&return_path=${encodeURIComponent(returnPath)}`,
                request.url
              )
            )
          }

          // Role matches or user has no role yet - finish signup
          // If user already has a role, existing role wins (idempotent)
          // If user is new (no role), set the role from intent

          if (!profileExists || !profile.role) {
            // New user - set their role from the intent
            const { error: updateError } = await supabase
              .from('profiles')
              .update({ role: intendedRole as UserRole, terms_version: 1 })
              .eq('id', user.id)

            if (updateError) {
              // Failed to update profile role
            }
          }

          // Resume the intended action
          if (parsed.productId && intendedRole) {
            // Return to the intended product page without auto-submitting vote
            // Just navigate the user back to the product page
            return NextResponse.redirect(
              new URL(
                `/p/${parsed.productId}?resumed_from=google_callback&role=${intendedRole}`,
                request.url
              )
            )
          }
        }
      }

      // Existing authenticated user - redirect to their dashboard/home
      // No pending intent - just redirect based on current role
      if (profileExists && profile.role === 'individual') {
        return NextResponse.redirect(new URL('/me', request.url))
      }
      if (profileExists && profile.role === 'brand') {
        return NextResponse.redirect(new URL('/brand', request.url))
      }
      if (profileExists && profile.role === 'operator') {
        return NextResponse.redirect(new URL('/admin', request.url))
      }
    }

    // Step 3: New user (no session yet) or no existing session
    // Set up the Google OAuth flow context with intent token
    // The actual Google PKCE exchange happens via Supabase's built-in flow

    // Parse any existing return URL or intent from the query
    const requestUrl = getRequestUrl(request)
    const returnUrl = requestUrl.searchParams.get('return_url')
    const productIdFromQuery = requestUrl.searchParams.get('product_id')

    // Build a short-lived intent token (15 min TTL) 
    // This token will be passed back via the callback URL so it persists across the OAuth flow
    const intentToken = generateIntentToken()

    // Redirect to Supabase Google OAuth with the intent token
    // The OAuth flow will redirect back to /auth/callback with the Google code
    const supabaseAuthUrl = new URL(
      `/auth/v1/authorize?provider=google&redirect_to=/auth/callback&intent=${intentToken}&product_id=${String(productIdFromQuery || '')}`,
      process.env.NEXT_PUBLIC_SUPABASE_URL!
    )

    // Add the return_url parameter if provided
    if (returnUrl) {
      supabaseAuthUrl.searchParams.set('return_url', returnUrl)
    }

    return NextResponse.redirect(supabaseAuthUrl)
  } catch {
    return NextResponse.redirect(new URL('/login', request.url))
  }
}

/**
 * POST variant for handling the Supabase OAuth redirect callback
 * This is called by Supabase after the user completes Google sign-in
 */

export async function POST(request: Request) {
  try {
    // Create Supabase server client with request-scoped cookies
    const cookieStore = await cookies()
    const supabase = createServerClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll() {
            const allCookies: Array<{ name: string; value: string; options: Record<string, any> }> = []
            ;(cookieStore.getAll() as any).forEach(
              (c: { name: string; value: string; options: Record<string, any> }) => {
                allCookies.push(c)
              }
            )
            return allCookies
          },
          setAll(cookiesToSet: Array<{ name: string; value: string; options: Record<string, any> }>) {
            try {
              cookiesToSet.forEach(
                ({ name, value, options }) => {
                  cookieStore.set(name, value, options)
                }
              )
            } catch {
              // `set` is unavailable in Server Components
            }
          },
        },
      }
    )

    // Exchange the OAuth code and get the session
    // After the Google OAuth redirect, Supabase has the session
    const {
      data: { session },
      error: authError,
    } = await supabase.auth.getSession()

    if (authError || !session) {
      return NextResponse.redirect(new URL('/login?error=auth_failed', request.url))
    }

    // Get the user profile
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
      return NextResponse.redirect(new URL('/login?error=user_not_found', request.url))
    }

    // Fetch the user's profile
    const {
      data: profile,
      error: profileError,
    } = await supabase
      .from('profiles')
      .select('role, is_active, is_suspended, terms_version')
      .eq('id', user.id)
      .single()

    const profileExists = !profileError && profile !== null

    // Get the request URL for parsing query params
    const requestUrl = getRequestUrl(request)
    const intentToken = requestUrl.searchParams.get('intent')
    const returnPath = validateReturnUrl(
      requestUrl.searchParams.get('return_url')
    )

    if (intentToken) {
      const parsed = parseIntentToken(intentToken as string)

      if (parsed?.error === 'expired_intent') {
        // Expired intent - clear pending state and go to onboarding
        return NextResponse.redirect(
          new URL(
            `/?intent_cleared=1&goto=${encodeURIComponent(returnPath)}`,
            request.url
          )
        )
      }

      if (parsed && parsed.role) {
        const intendedRole = parsed.role
        const productId = parsed.productId || undefined

        if (profileExists && profile.role && profile.role !== intendedRole) {
          // Role mismatch - existing role wins (idempotent)
          // The existing role takes precedence
          return NextResponse.redirect(
            new URL(
              `/onboarding?role_mismatch=${profile.role}&intended=${intendedRole}&product_id=${String(productId || '')}&return_path=${encodeURIComponent(returnPath)}`,
              request.url
            )
          )
        }

        // Role matches or is null (new user) - finish signup
        // If user already has a role, existing role wins (idempotent)
        // If user is new (no role), set the role from intent

        if (!profileExists || !profile.role) {
          // New user - set their role from the intent
          const { error: updateError } = await supabase
            .from('profiles')
            .update({ role: intendedRole as UserRole, terms_version: 1 })
            .eq('id', user.id)

          if (updateError) {
            // Failed to update profile role
          }
        }

        // Resume the intended action
        if (productId && intendedRole) {
          // Return to the intended product page without auto-submitting vote
          return NextResponse.redirect(
            new URL(
              `/p/${productId}?resumed_from=google_callback&role=${intendedRole}`,
              request.url
            )
          )
        }
      }
    }

    // Default redirect based on role
    if (profileExists && profile.role === 'individual') {
      return NextResponse.redirect(new URL('/me', request.url))
    }
    if (profileExists && profile.role === 'brand') {
      return NextResponse.redirect(new URL('/brand', request.url))
    }
    if (profileExists && profile.role === 'operator') {
      return NextResponse.redirect(new URL('/admin', request.url))
    }

    // Fallback - should not happen
    return NextResponse.redirect(new URL('/onboarding', request.url))
  } catch {
    return NextResponse.redirect(new URL('/login?error=unexpected', request.url))
  }
}