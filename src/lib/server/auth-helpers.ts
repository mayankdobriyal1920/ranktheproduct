/**
 * Server-only authentication and authorization helpers for RankTheProduct
 * 
 * These helpers verify identity and current database status on each action,
 * enforce ownership on object reads and exports, and restrict direct access
 * to tables, storage and roles.
 * 
 * @remarks
 * All functions are server-only (imported via `import` from `./auth-helpers`
 * in Next.js Server Components or Route Handlers). Never use these in
 * browser components or client code.
 */

import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'
import { cookies } from 'next/headers'

/**
 * Create a request-scoped Supabase server client.
 * This must be called in Server Components or Route Handlers
 * with the `no cache` directive to ensure fresh reads.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient<Database>> {
  const cookieStore = await cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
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
}

/**
 * Verify origin on state-changing HTTP handlers.
 * 
 * @param expectedOrigin - The exact expected origin (scheme + host + port)
 * @param origin - The request's Origin or Referer header value
 * @returns True if the request origin matches
 * @throws {Error} If the origin does not match
 */
export function verifyOrigin(expectedOrigin: string, origin: string): true {
  // Parse the expected origin to extract scheme + host
  const expectedUrl = new URL(expectedOrigin)
  const requestOrigin = new URL(origin, 'http://dummy') // dummy protocol to just get host

  // Compare origin exactly (scheme + host + port)
  if (
    requestOrigin.origin !== expectedUrl.origin ||
    !origin.startsWith(expectedOrigin)
  ) {
    throw new Error(
      `Invalid origin: expected ${expectedOrigin}, got ${origin}`
    )
  }

  return true
}

/**
 * Require that a user is authenticated.
 * Throws a 401 error if not authenticated.
 * 
 * @returns The authenticated user's profile data and supabase client
 * @throws {Error} If user is not authenticated
 */
export async function requireUser(): Promise<{
  user: Database['public']['Tables']['profiles']['Row']
  supabase: SupabaseClient<Database>
}> {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error('Unauthenticated: No valid session found')
  }

  // Fetch the user's profile from the database
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (profileError || !profile) {
    throw new Error('Profile not found: User has no associated profile')
  }

  // Verify the profile is active (not suspended)
  if (profile.is_suspended) {
    throw new Error('Account suspended: Your account has been suspended')
  }

  // Verify the profile is active
  if (!profile.is_active) {
    throw new Error('Account inactive: Your account is not currently active')
  }

  return { user: profile, supabase }
}

/**
 * Require that the current user is an operator.
 * Throws a 403 error if not an operator.
 * 
 * @returns The operator record if the user is an operator
 * @throws {Error} If user is not an operator
 */
export async function requireOperator(): Promise<{
  operator: Database['public']['Tables']['operators']['Row']
  supabase: SupabaseClient<Database>
}> {
  const supabase = await createSupabaseServerClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()

  if (userError || !user) {
    throw new Error('Forbidden: Operator access required')
  }

  // Fetch the operator record
  const { data: operator, error: operatorError } = await supabase
    .from('operators')
    .select('*')
    .eq('id', user.id)
    .single()

  if (operatorError || !operator) {
    throw new Error('Forbidden: Operator status required. User is not provisioned as an operator.')
  }

  return { operator, supabase }
}