import { type NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function GET(request: NextRequest) {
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

  // Get the session from Supabase (set by Google OAuth redirect)
  const { data, error } = await supabase.auth.getSession()

  if (error) {
    return NextResponse.redirect(new URL('/login?error=auth_failed', origin))
  }

  // If no session after OAuth callback, something went wrong
  if (!data.session) {
    return NextResponse.redirect(new URL('/login?error=no_session', origin))
  }

  // Session exists - user is now signed in via Google
  // Ensure profile exists in database
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.session.user.id)
    .single()

  if (profileError && profileError.code !== 'PGRST116') {
    return NextResponse.redirect(new URL('/login?error=profile', origin))
  }

  // Create profile if it doesn't exist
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
      return NextResponse.redirect(new URL('/login?error=profile_create', origin))
    }
  }

  // Read role from URL query param (set during signInWithOAuth redirectTo)
  const url = new URL(request.url)
  const storedRole = url.searchParams.get('role')

  // Update profile role if role was specified
  if (storedRole === 'individual' || storedRole === 'brand') {
    const targetRole = storedRole as 'individual' | 'brand'
    // Need to check current profile role first
    if (!profile || profile.role !== targetRole) {
      await supabase
        .from('profiles')
        .upsert({
          id: data.session.user.id,
          role: targetRole,
          is_active: true,
          is_suspended: false,
          is_deletion_requested: false,
          terms_version: profile?.terms_version ?? 0,
        }, { onConflict: 'id' })
    }
  }

  // Redirect to home page after successful login
  return NextResponse.redirect(new URL('/', origin))
}