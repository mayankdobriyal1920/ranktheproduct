import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'

/**
 * Create a request-scoped Supabase server client.
 * Uses dynamic import for next/headers so this module can be imported
 * from any context (Server Components, Route Handlers, or Client Components).
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient<Database>> {
  const { cookies } = await import('next/headers')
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
 */
export function verifyOrigin(expectedOrigin: string, origin: string): true {
  const expectedUrl = new URL(expectedOrigin)
  const requestOrigin = new URL(origin, 'http://dummy')
  if (
    requestOrigin.origin !== expectedUrl.origin ||
    !origin.startsWith(expectedOrigin)
  ) {
    throw new Error(`Invalid origin: expected ${expectedOrigin}, got ${origin}`)
  }
  return true
}

/**
 * Require that a user is authenticated.
 */
export async function requireUser(): Promise<{
  user: Database['public']['Tables']['profiles']['Row']
  supabase: SupabaseClient<Database>
}> {
  const supabase = await createSupabaseServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    throw new Error('Unauthenticated: No valid session found')
  }
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()
  if (profileError || !profile) {
    throw new Error('Profile not found: User has no associated profile')
  }
  if (profile.is_suspended) {
    throw new Error('Account suspended: Your account has been suspended')
  }
  if (!profile.is_active) {
    throw new Error('Account inactive: Your account is not currently active')
  }
  return { user: profile, supabase }
}

/**
 * Require that the current user is an operator.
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

/**
 * Get the current account session including role type.
 */
export async function getAccountSession(): Promise<{
  is_authenticated: boolean
  account_type: 'guest' | 'individual' | 'brand' | 'operator'
  is_active: boolean
  is_suspended: boolean
  is_deletion_requested: boolean
  terms_version: number
  voting_enabled: boolean
  userId: string | null
}> {
  const supabase = await createSupabaseServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return {
      is_authenticated: false,
      account_type: 'guest',
      is_active: false,
      is_suspended: false,
      is_deletion_requested: false,
      terms_version: 0,
      voting_enabled: true,
      userId: null,
    }
  }
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()
  if (profileError || !profile) {
    return {
      is_authenticated: true,
      account_type: 'guest',
      is_active: false,
      is_suspended: false,
      is_deletion_requested: false,
      terms_version: 0,
      voting_enabled: true,
      userId: user.id,
    }
  }
  let account_type: 'guest' | 'individual' | 'brand' | 'operator' = 'guest'
  if (profile.role === 'operator') {
    account_type = 'operator'
  } else if (profile.role === 'brand') {
    account_type = 'brand'
  } else if (profile.role === 'individual') {
    account_type = 'individual'
  }
  const { data: op, error: opError } = await supabase
    .from('operators')
    .select('id')
    .eq('id', user.id)
    .single()
  if (!opError && op) {
    account_type = 'operator'
  }
  const { data: settings, error: settingsError } = await supabase
    .from('settings')
    .select('voting_enabled')
    .limit(1)
    .single()
  const votingEnabled = !settingsError && settings?.voting_enabled !== false
  return {
    is_authenticated: true,
    account_type,
    is_active: profile.is_active,
    is_suspended: profile.is_suspended,
    is_deletion_requested: profile.is_deletion_requested,
    terms_version: profile.terms_version ?? 0,
    voting_enabled: votingEnabled,
    userId: user.id,
  }
}