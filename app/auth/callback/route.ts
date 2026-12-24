import { type NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function GET(request: NextRequest) {
  // We'll build the response progressively
  const res = new NextResponse(null, {
    status: 302,
    headers: {
      'Location': '/',
    },
  })

  const origin = process.env.NEXT_PUBLIC_APP_URL || request.headers.get('origin') || 'http://localhost:3000'

  // Create Supabase client with cookie handling for this request
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              request.cookies.set(name, value)
              res.cookies.set(name, value, options)
            })
          } catch {
            // If we can't set cookies, continue without them
          }
        },
      },
    }
  )

  // The user is being redirected back from Google after authorization.
  // Supabase automatically processes the OAuth callback when the user
  // is redirected back to /auth/callback with the session cookie set.
  
  // Get the session that was created by the OAuth flow
  const { data, error } = await supabase.auth.getSession()

  if (error) {
    // Log error for debugging (suppress in production)
    // In production, errors are tracked via sentry or similar
    // console.error('Google OAuth callback error:', error.message)
    return NextResponse.redirect(new URL('/login?error=auth_failed', origin))
  }

  // If no session after OAuth, something went wrong
  if (!data.session) {
    return NextResponse.redirect(new URL('/login?error=no_session', origin))
  }

  // Session exists - user is now signed in via Google
  // Ensure the profile exists in our database
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.session.user.id)
    .single()

  if (profileError && profileError.code !== 'PGRST116') {
    // PGRST116 is "no rows returned" which is OK if profile doesn't exist yet
    // Profile fetch error handled without console logging
    return NextResponse.redirect(new URL('/login?error=profile', origin))
  }

  // If profile doesn't exist, create one with default role 'individual'
  if (!profile) {
    const { error: createError } = await supabase
      .from('profiles')
      .insert({
        id: data.session.user.id,
        role: 'individual',
        is_active: true,
        is_suspended: false,
        is_deletion_requested: false,
        terms_version: 0,
      })

    if (createError) {
      // Profile creation error handled without console logging
      return NextResponse.redirect(new URL('/login?error=profile_create', origin))
    }
  }

  // Check for stored role from the login page (passed as query param)
  const url = new URL(request.url)
  const storedRole = url.searchParams.get('role')

  // If a role was stored before the OAuth flow, use it to update the profile
  if (storedRole === 'individual' || storedRole === 'brand') {
    const targetRole = storedRole as 'individual' | 'brand'
    if (profile.role !== targetRole) {
      await supabase
        .from('profiles')
        .update({ role: targetRole })
        .eq('id', data.session.user.id)
    }
  }

  // Determine the redirect destination
  let redirectTo = '/'

  // If there's a stored return path from before the login, use it
  const storedReturnPath = url.searchParams.get('return_path')
  if (storedReturnPath) {
    redirectTo = storedReturnPath
  }

  return NextResponse.redirect(new URL(redirectTo, origin))
}