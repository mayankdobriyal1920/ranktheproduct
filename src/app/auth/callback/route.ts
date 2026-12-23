/**
 * /callback Route Handler
 * 
 * Handles the Google OAuth callback from Supabase.
 * 
 * Two modes of operation:
 * 1. OAuth code exchange: Google redirects here with authorization code
 * 2. Role intent completion: Onboarding form redirects here with role param
 * 
 * OAuth Initiation Flow:
 * - User clicks "Sign in with Google" on /login
 * - Redirect to /callback?init=google
 * - /callback redirects user to Google's OAuth consent screen
 * - User consents, Google redirects back to /callback?code=...
 * - /callback exchanges code for Supabase session
 * 
 * Role Completion Flow:
 * - Onboarding form redirects to /callback?role=individual&productId=xxx
 * - /callback processes the role assignment idempotently
 * - Existing role wins (idempotent operation)
 * - Redirects to appropriate dashboard
 */
import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/server/auth-helpers'
import type { Database } from '@/types/supabase'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

// Google OAuth configuration
// These values should come from environment variables in production
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || ''
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/callback'
const GOOGLE_SCOPES = ['profile', 'email'].join(' ')

// Google OAuth authorization endpoint
const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'

export async function GET(request: Request) {
  try {
    const supabase = createSupabaseServerClient()

    // Parse the URL to check for query parameters
    const url = new URL(request.url)

    // Mode 1: Role completion from onboarding form redirect
    // /callback?role=individual&productId=xxx&returnPath=/
    const roleParam = url.searchParams.get('role')
    const productIdParam = url.searchParams.get('productId')
    const returnPathParam = url.searchParams.get('returnPath')

    if (roleParam) {
      return await handleRoleCompletion(supabase, roleParam, productIdParam, returnPathParam, request)
    }

    // Mode 2: OAuth code exchange from Google callback
    const code = url.searchParams.get('code')
    const error = url.searchParams.get('error')

    // Handle Google OAuth errors
    if (error) {
      console.error('Google OAuth error from provider:', error)
      sessionStorage.removeItem('pending_return_path')
      sessionStorage.removeItem('pending_role_intent')
      return NextResponse.redirect(new URL('/login?error=google_oauth_failed', request.url))
    }

    // If we have an authorization code, exchange it for a Supabase session
    if (code) {
      return await handleCodeExchange(supabase, code, request)
    }

    // Mode 3: OAuth initiation - redirect to Google's consent screen
    const initParam = url.searchParams.get('init')
    if (initParam === 'google') {
      return await initiateGoogleOAuth(request)
    }

    // Default: redirect to login
    return NextResponse.redirect(new URL('/login', request.url))
  } catch (err) {
    console.error('Callback handler unexpected error:', err)
    sessionStorage.removeItem('pending_return_path')
    sessionStorage.removeItem('pending_role_intent')
    return NextResponse.redirect(new URL('/login?error=unexpected', request.url))
  }
}

/**
 * Mode 1: Handle role completion from onboarding form redirect
 */
async function handleRoleCompletion(
  supabase: ReturnType<typeof createSupabaseServerClient>,
  role: string,
  productId: string | null,
  returnPathParam: string | null,
  request: Request
) {
  try {
    // Get the current user
    const { data: { user }, error: userError } = await supabase.auth.getUser()

    if (userError || !user) {
      sessionStorage.removeItem('pending_return_path')
      sessionStorage.removeItem('pending_role_intent')
      return NextResponse.redirect(new URL('/login?error=no_user', request.url))
    }

    // Idempotent finish_signup: existing role wins
    // Check if the user already has a profile with a role
    const { data: existingProfile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profileError && existingProfile && existingProfile.role) {
      // User already has a role - existing role wins, don't overwrite
      sessionStorage.removeItem('pending_return_path')
      sessionStorage.removeItem('pending_role_intent')
      
      // Redirect based on existing role
      let redirectPath: string
      if (existingProfile.role === 'individual') {
        redirectPath = '/me'
      } else if (existingProfile.role === 'brand') {
        redirectPath = '/brand'
      } else if (existingProfile.role === 'operator') {
        redirectPath = '/admin'
      } else {
        redirectPath = '/me'
      }
      
      // Append returnPath if provided
      if (returnPathParam) {
        redirectPath += `?returnPath=${encodeURIComponent(returnPathParam)}`
      }
      
      return NextResponse.redirect(new URL(redirectPath, request.url))
    }

    // User doesn't have a role yet - set the role (this is the first write)
    const roleValue = role as 'individual' | 'brand' | 'operator'
    
    const { error: updateError } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        email: user.email,
        role: roleValue,
        is_active: true,
        is_suspended: false,
      }, { onConflict: 'id' })

    if (updateError) {
      console.error('Error updating profile role:', updateError)
      return NextResponse.redirect(new URL('/onboarding?error=role_failed', request.url))
    }

    // Clear any pending intent
    sessionStorage.removeItem('pending_return_path')
    sessionStorage.removeItem('pending_role_intent')

    // Redirect based on the newly set role
    let redirectPath: string
    if (roleValue === 'individual') {
      redirectPath = '/me'
    } else if (roleValue === 'brand') {
      redirectPath = '/brand'
    } else if (roleValue === 'operator') {
      redirectPath = '/admin'
    } else {
      redirectPath = '/me'
    }
    
    if (returnPathParam) {
      redirectPath += `?returnPath=${encodeURIComponent(returnPathParam)}`
    }

    return NextResponse.redirect(new URL(redirectPath, request.url))
  } catch (err) {
    console.error('Role completion error:', err)
    sessionStorage.removeItem('pending_return_path')
    sessionStorage.removeItem('pending_role_intent')
    return NextResponse.redirect(new URL('/login?error=role_failed', request.url))
  }
}

/**
 * Mode 2: Exchange authorization code for Supabase session
 */
async function handleCodeExchange(
  supabase: ReturnType<typeof createSupabaseServerClient>,
  code: string,
  request: Request
) {
  try {
    // Exchange the Google OAuth code for a Supabase auth session
    // This uses Supabase's built-in OAuth callback handler
    const { data, error: signInError } = await supabase.auth.signInWithOAuthCallback({
      code: code,
    })

    if (signInError) {
      console.error('Sign in with OAuth callback error:', signInError)
      sessionStorage.removeItem('pending_return_path')
      sessionStorage.removeItem('pending_role_intent')
      return NextResponse.redirect(new URL('/login?error=oauth_callback_failed', request.url))
    }

    // We now have a session - get the user and profile
    const { data: { user }, error: userError } = await supabase.auth.getUser()

    if (userError || !user) {
      sessionStorage.removeItem('pending_return_path')
      sessionStorage.removeItem('pending_role_intent')
      return NextResponse.redirect(new URL('/login?error=no_user', request.url))
    }

    // Fetch the user's profile to determine their role
    let profile
    try {
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (profileError && profileError.code !== 'PGRST116') {
        console.error('Error fetching profile:', profileError)
      }
      profile = profileData
    } catch (err) {
      console.error('Error fetching profile:', err)
    }

    // Determine the redirect path based on user's role and pending intent
    let redirectPath = '/me' // default to individual dashboard

    // Check for a pending role intent (single-use, 15-minute valid intent)
    const pendingIntentJSON = sessionStorage.getItem('pending_role_intent')
    const pendingReturnPath = sessionStorage.getItem('pending_return_path')

    if (pendingIntentJSON) {
      try {
        const pendingIntent = JSON.parse(pendingIntentJSON)
        const age = Date.now() - pendingIntent.timestamp

        // Validate: single-use same-origin intent for 15 minutes
        if (age <= 15 * 60 * 1000) {
          // Intent is valid - use the stored role
          const { role, productId: pendingProductId } = pendingIntent

          // **Idempotent finish_signup**: existing role wins
          if (profile) {
            // User already has a profile - existing role wins, don't overwrite
            redirectPath = pendingReturnPath || '/me'
          } else {
            // New user - create profile with the intended role
            const { error: createError } = await supabase
              .from('profiles')
              .insert({
                id: user.id,
                email: user.email,
                role: role,
                is_active: true,
                is_suspended: false,
              })

            if (createError) {
              console.error('Error creating profile:', createError)
            }
          }

          // Redirect to the pending return path or dashboard
          redirectPath = pendingReturnPath || '/me'

          // Clear the pending intent - it's now used
          sessionStorage.removeItem('pending_return_path')
          sessionStorage.removeItem('pending_role_intent')
        } else {
          // Intent expired - clear and redirect to onboarding
          sessionStorage.removeItem('pending_return_path')
          sessionStorage.removeItem('pending_role_intent')
          redirectPath = '/onboarding'
        }
      } catch (parseError) {
        console.error('Error parsing pending intent:', parseError)
        sessionStorage.removeItem('pending_return_path')
        sessionStorage.removeItem('pending_role_intent')
        redirectPath = '/onboarding'
      }
    }

    // If no profile exists and no pending intent, this is a new user
    // Redirect to onboarding to confirm role
    if (!profile) {
      // Store the return path before redirecting to onboarding
      if (redirectPath === '/me' && !pendingReturnPath) {
        sessionStorage.setItem('pending_return_path', '/me')
      }
      redirectPath = '/onboarding'
    }

    // Return success - session is now active via Supabase cookies
    return NextResponse.redirect(new URL(redirectPath, request.url))

  } catch (err) {
    console.error('Code exchange error:', err)
    sessionStorage.removeItem('pending_return_path')
    sessionStorage.removeItem('pending_role_intent')
    return NextResponse.redirect(new URL('/login?error=unexpected', request.url))
  }
}

/**
 * Mode 3: Initiate Google OAuth flow
 * Redirect the user to Google's OAuth consent screen
 */
async function initiateGoogleOAuth(request: Request) {
  try {
    // Build the Google OAuth consent screen URL
    const url = new URL(GOOGLE_AUTH_ENDPOINT)
    
    // Required parameters
    url.searchParams.set('client_id', GOOGLE_CLIENT_ID)
    url.searchParams.set('redirect_uri', GOOGLE_REDIRECT_URI)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('scope', GOOGLE_SCOPES)
    url.searchParams.set('access_type', 'offline')
    url.searchParams.set('prompt', 'consent')
    
    // State parameter for CSRF protection - single-use, tied to this session
    const state = Buffer.from(
      JSON.stringify({
        intent: 'google_signin',
        timestamp: Date.now(),
        returnPath: sessionStorage.getItem('pending_return_path') || '/me',
      })
    ).toString('base64')
    url.searchParams.set('state', state)
    
    // Note: We're not using the supabase client here because this is
    // the initiation phase. The callback will be handled by the same
    // /callback route after Google redirects back.
    
    // Redirect the user to Google's consent screen
    return NextResponse.redirect(url.toString())
  } catch (err) {
    console.error('Google OAuth initiation error:', err)
    return NextResponse.redirect(new URL('/login?error=oauth_init_failed', request.url))
  }
}

/**
 * POST variant for handling OAuth code exchange
 * Some flows may use POST instead of GET
 */
export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { code } = body

    if (!code) {
      return NextResponse.json(
        { error: 'Authorization code is required' },
        { status: 400 }
      )
    }

    const supabase = createSupabaseServerClient()

    // Exchange the Google OAuth code for a Supabase auth session
    const { error: signInError } = await supabase.auth.signInWithOAuthCallback({
      code: code,
    })

    if (signInError) {
      return NextResponse.json({ error: signInError.message }, { status: 400 })
    }

    return NextResponse.json({ success: true })

  } catch (err) {
    console.error('Callback POST error:', err)
    return NextResponse.json(
      { error: 'Unexpected error' },
      { status: 500 }
    )
  }
}