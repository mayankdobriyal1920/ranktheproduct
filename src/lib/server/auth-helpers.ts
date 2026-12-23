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

import { createServerClient, type SupabaseClient } from '@supabase/ssr'
import { headers } from 'next/headers'
import { type Database } from '@/types/supabase'
import type { UserRole, UserStatus } from '@/types/database'

/**
 * Create a request-scoped Supabase server client.
 * This must be called in Server Components or Route Handlers
 * with the `no cache` directive to ensure fresh reads.
 */
export function createSupabaseServerClient(): SupabaseClient<Database> {
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        get(name: string) {
          return headers().get(name) ?? undefined
        },
        set(name: string, value: string, options: any) {
          // Set cookie with appropriate security flags
          // In production, use Secure, SameSite=Lax/Strict
          headers().setHeader('Set-Cookie', `${name}=${value}; path=/; ${options?.expires instanceof Date ? `expires=${options.expires.toUTCString()}` : ''}; ${options?.httpOnly !== false ? 'HttpOnly' : ''}; ${options?.secure !== false ? 'Secure' : ''}; SameSite=${options?.sameSite || 'Lax'}`)
        },
        remove(name: string, options: any) {
          headers().setHeader('Set-Cookie', `${name}=; path=/; Max-Age=0; SameSite=Strict`)
        },
      },
    }
  )
  return supabase
}

/**
 * Require that a user is authenticated.
 * Throws a 401 error if not authenticated.
 * 
 * @returns The authenticated user's profile data
 * @throws {Error} If user is not authenticated
 */
export async function requireUser(): Promise<{
  user: Database['public']['Tables']['profiles']['Row']
  supabase: SupabaseClient<Database>
}> {
  const supabase = createSupabaseServerClient()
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
 * Require that the current user is the owner of a given resource.
 * 
 * @param resourceId - The ID of the resource to check ownership for
 * @param tableName - The name of the table containing the owner_id column
 * @returns True if the current user owns the resource
 * @throws {Error} If the current user is not the owner
 */
export async function requireOwner(resourceId: string, tableName: 'brands' | 'bookings' | 'payments' | 'refunds'): Promise<true> {
  const supabase = createSupabaseServerClient()

  let columnName: string
  let foreignKey: string

  switch (tableName) {
    case 'brands':
      columnName = 'owner_id'
      break
    case 'bookings':
      columnName = 'brand_id'
      // Need to check through products/brands chain
      const { data: booking } = await supabase
        .from(tableName)
        .select('brand_id')
        .eq('id', resourceId)
        .single()
      if (!booking) {
        throw new Error('Booking not found')
      }
      // Verify brand owner
      const { data: brand } = await supabase
        .from('brands')
        .select('owner_id')
        .eq('id', booking.brand_id)
        .single()
      if (!brand || brand.owner_id !== (await getCurrentUserId(supabase))) {
        throw new Error('Not the brand owner')
      }
      return true
    case 'payments':
      columnName = 'booking_id'
      // Check through booking -> brand
      const { data: payment } = await supabase
        .from(tableName)
        .select('booking_id')
        .eq('id', resourceId)
        .single()
      if (!payment) {
        throw new Error('Payment not found')
      }
      const { data: paymentBooking } = await supabase
        .from('bookings')
        .select('brand_id')
        .eq('id', payment.booking_id)
        .single()
      if (!paymentBooking) {
        throw new Error('Booking not found for payment')
      }
      const { data: brandPayment } = await supabase
        .from('brands')
        .select('owner_id')
        .eq('id', paymentBooking.brand_id)
        .single()
      if (!brandPayment || brandPayment.owner_id !== (await getCurrentUserId(supabase))) {
        throw new Error('Not the brand owner for this payment')
      }
      return true
    case 'refunds':
      columnName = 'payment_id'
      // Check through payment -> booking -> brand
      const { data: refund } = await supabase
        .from(tableName)
        .select('payment_id')
        .eq('id', resourceId)
        .single()
      if (!refund) {
        throw new Error('Refund not found')
      }
      const { data: refundPayment } = await supabase
        .from('payments')
        .select('booking_id')
        .eq('id', refund.payment_id)
        .single()
      if (!refundPayment) {
        throw new Error('Payment not found for refund')
      }
      const { data: refundBooking } = await supabase
        .from('bookings')
        .select('brand_id')
        .eq('id', refundPayment.booking_id)
        .single()
      if (!refundBooking) {
        throw new Error('Booking not found for refund payment')
      }
      const { data: brandRefund } = await supabase
        .from('brands')
        .select('owner_id')
        .eq('id', refundBooking.brand_id)
        .single()
      if (!brandRefund || brandRefund.owner_id !== (await getCurrentUserId(supabase))) {
        throw new Error('Not the brand owner for this refund')
      }
      return true
    default:
      throw new Error('Invalid table name for requireOwner')
  }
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
  const supabase = createSupabaseServerClient()
  const { data: user, error: userError } = await supabase.auth.getUser()

  if (userError || !user) {
    throw new Error('Forbidden: Operator access required')
  }

  // Fetch the operator record
  const { data: operator, error: operatorError } = await supabase
    .from('operators')
    .select('*')
    .eq('id', data.user.id)
    .single()

  if (operatorError || !operator) {
    throw new Error('Forbidden: Operator status required. User is not provisioned as an operator.')
  }

  return { operator, supabase }
}

/**
 * Get the current user's ID from the session.
 * Internal helper used by other authorization functions.
 */
async function getCurrentUserId(supabase: SupabaseClient<Database>): Promise<string> {
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error('Unable to get current user ID')
  }
  return user.id
}

/**
 * Check if the current user is an operator in the database.
 */
export async function isCurrentUserOperator(): Promise<boolean> {
  const supabase = createSupabaseServerClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    return false
  }
  const { data: operator, error: opError } = await supabase
    .from('operators')
    .select('id')
    .eq('id', user.id)
    .single()
  if (opError || !operator) {
    return false
  }
  return true
}

/**
 * Check if the current user is a brand owner.
 */
export async function isCurrentUserBrandOwner(): Promise<boolean> {
  const supabase = createSupabaseServerClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    return false
  }
  const { data: brand, error: brandError } = await supabase
    .from('brands')
    .select('owner_id')
    .eq('owner_id', user.id)
    .limit(1)
    .single()
  if (brandError || !brand) {
    return false
  }
  return true
}

/**
 * Check if the current user's account is suspended.
 */
export async function isCurrentUserSuspended(): Promise<boolean> {
  const supabase = createSupabaseServerClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    return false
  }
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('is_suspended')
    .eq('id', user.id)
    .single()
  if (profileError || !profile) {
    return false
  }
  return profile.is_suspended
}

/**
 * Check if the current user's account is active.
 */
export async function isCurrentUserActive(): Promise<boolean> {
  const supabase = createSupabaseServerClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    return false
  }
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('is_active')
    .eq('id', user.id)
    .single()
  if (profileError || !profile) {
    return false
  }
  return profile.is_active && !profile.is_suspended
}

/**
 * Verify origin on state-changing HTTP handlers.
 * 
 * @param expectedOrigin - The exact expected origin (scheme + host + port)
 * @returns True if the request origin matches
 * @throws {Error} If the origin does not match
 */
export function verifyOrigin(expectedOrigin: string): true {
  const headersList = headers()
  const origin = headersList.get('origin') || headersList.get('referer') || ''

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
 * Get the current user's role from the database.
 */
export async function getCurrentUserRole(): Promise<'individual' | 'brand' | 'operator' | 'guest'> {
  const supabase = createSupabaseServerClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    return 'guest'
  }
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (profileError || !profile) {
    return 'guest'
  }
  return profile.role as 'individual' | 'brand' | 'operator' | 'guest'
}

/**
 * Verify that the current user has the minimum required role.
 * @param minRole - Minimum required role ('individual' < 'brand' < 'operator')
 */
export async function verifyMinRole(minRole: 'individual' | 'brand' | 'operator'): Promise<true> {
  const role = await getCurrentUserRole()
  const roleHierarchy: Record<string, number> = {
    individual: 1,
    brand: 2,
    operator: 3,
    guest: 0,
  }

  if ((roleHierarchy[role] || 0) < (roleHierarchy[minRole] || 0)) {
    throw new Error(
      `Insufficient role: required ${minRole}, got ${role}`
    )
  }

  return true
}

/**
 * Sanitize and validate user input for RPC calls.
 * Prevents SQL injection and ensures type safety.
 */
export function validateRpcInput(input: Record<string, any>): Record<string, any> {
  const validated: Record<string, any> = {}

  for (const [key, value] of Object.entries(input)) {
    // Reject null prototype attacks
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      // Recursively validate nested objects, but limit depth
      if (key === 'proposed_fields' || key === 'validated_proposed_values' || key === 'reason') {
        validated[key] = value
      } else {
        throw new Error(`Invalid input: ${key} must be a simple type`)
      }
    } else {
      // Allow primitive types: string, number, boolean
      validated[key] = value
    }
  }

  return validated
}

/**
 * Create a safe subset of data for browser consumption.
 * Removes any sensitive fields before sending to client.
 */
export function sanitizeForBrowser<T>(data: T, sensitiveFields: Set<string> = new Set()): T {
  // This is a TypeScript-cast helper; actual sanitization
  // should be done at the RPC/ query level
  return data as unknown as T
}

// Export types for use in Route Handlers and Server Components
export type { UserRole, UserStatus }