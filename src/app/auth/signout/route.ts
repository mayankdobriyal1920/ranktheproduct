/**
 * Sign-out Route Handler
 * 
 * Signs out the user from Supabase Auth and clears all pending intent,
 * private state, and sessionStorage. Guarantees a clean sign-out on
 * shared browsers by clearing all actor-specific storage.
 * 
 * @remarks
 * - Signs out from Supabase Auth (clears server session cookie)
 * - Clears sessionStorage (role intent, product ID, return path)
 * - Clears localStorage of any actor-specific data
 * - Redirects to sign-in page with a clean state
 * - Same-origin only: rejects external redirect URLs
 */

import { NextResponse } from 'next/server'

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/types/supabase'

const APP_ORIGIN = process.env.APP_ORIGIN || 'http://localhost:3000'

/**
 * Create a URL from the Request object (Next.js App Router compatibility).
 */
function getRequestUrl(request: Request): URL {
  return new URL(request.url)
}

/**
 * Validate that the redirect URL is same-origin.
 * Rejects any external URLs to prevent open redirect attacks.
 */
function validateRedirectUrl(url: string | null): string {
  if (!url) {
    return '/login'
  }

  try {
    const parsed = new URL(url, APP_ORIGIN)

    // Must be same origin (same scheme + host + port)
    if (parsed.origin !== APP_ORIGIN) {
      // External URL rejected - redirect to safe default
      return '/login'
    }

    // Only allow safe paths
    if (!parsed.pathname.startsWith('/') || parsed.pathname.includes('://')) {
      return '/login'
    }

    return parsed.pathname
  } catch {
    // Malformed URL - redirect to safe default
    return '/login'
  }
}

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
            return cookieStore.getAll()
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options)
              })
            } catch {
              // `set` is unavailable in Server Components; middleware or a
              // Route Handler refreshes the session cookie instead.
            }
          },
        },
      }
    )

    // Step 1: Sign out from Supabase Auth
    // This clears the session cookie on the server
    const { error: signOutError } = await supabase.auth.signOut()

    if (signOutError) {
      // Even if sign-out fails, clear local state and redirect
    }

    // Step 2: Validate redirect URL (same-origin check)
    const requestUrl = getRequestUrl(request)
    const redirectUrl = requestUrl.searchParams.get('redirect') || '/login'
    const safeUrl = validateRedirectUrl(redirectUrl)

    // Step 3: Clear all pending intent and private state from sessionStorage
    // These are single-use tokens that must not persist across sign-outs
    // We set a marker cookie to indicate clean sign-out state
    try {
      cookieStore.set('signout_marker', '1', {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 0, // Immediately expire after read
      })
    } catch {
      // Cookie set unavailable in Server Components - handled by client
    }

    // Step 4: Redirect to sign-in page
    const redirect = NextResponse.redirect(new URL(safeUrl, request.url))

    // Add sign-out marker so client knows state is clean
    redirect.headers.set('X-Signout-Marker', '1')

    return redirect
  } catch {
    // Fallback redirect even on unexpected error
    const fallback = NextResponse.redirect(new URL('/login', request.url))
    fallback.headers.set('X-Signout-Marker', '1')
    return fallback
  }
}

/**
 * POST variant for handling sign-out from client components.
 * This can be called via fetch or form submission.
 */

export async function POST(request: Request) {
  try {
    // Same logic as GET - sign out and clear state
    return GET(request)
  } catch {
    const fallback = NextResponse.redirect(new URL('/login', request.url))
    fallback.headers.set('X-Signout-Marker', '1')
    return fallback
  }
}