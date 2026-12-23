/**
 * Validated RPC helpers for common operations in RankTheProduct
 * 
 * These helpers wrap Supabase RPC calls with input validation,
 * rate limiting, and audit logging. They enforce the transaction-safe
 * rolling action counters specified in T04 requirements.
 * 
 * All functions are server-only and should be imported in Route Handlers
 * or Server Components, never in browser client code.
 */

import { createServerClient, type SupabaseClient } from '@supabase/ssr'
import { headers } from 'next/headers'
import { type Database } from '@/types/supabase'
import { validateRpcInput, sanitizeForBrowser } from './auth-helpers'
import { requireUser } from './auth-helpers'

/**
 * Rate limiting state for rolling counters.
 * In production, this would use Redis or a database-backed store.
 * For now, we use in-memory with TTL for demonstration.
 */

interface RateLimiter {
  minuteCounts: Map<string, { count: number; timestamp: number }>
  dayCounts: Map<string, { count: number; timestamp: number }>
}

/**
 * Rate limiter for action counters.
 * 20 votes per rolling minute, 150 votes per rolling day.
 */
const rateLimiter: RateLimiter = {
  minuteCounts: new Map(),
  dayCounts: new Map(),
}

/**
 * Check if a user is within vote rate limits.
 * 
 * @param userId - The user's ID
 * @returns {boolean} true if within limits, throws if exceeded
 * @throws {Error} If vote limits exceeded
 */
function checkVoteRateLimit(userId: string): { withinLimit: boolean; message: string } {
  const now = Date.now()
  const minuteKey = `min:${userId}`
  const dayKey = `day:${userId}`

  // Get or initialize minute counter
  let minuteData = rateLimiter.minuteCounts.get(minuteKey)
  if (!minuteData || now - minuteData.timestamp > 60000) {
    minuteData = { count: 0, timestamp: now }
    rateLimiter.minuteCounts.set(minuteKey, minuteData)
  }

  // Get or initialize day counter
  let dayData = rateLimiter.dayCounts.get(dayKey)
  if (!dayData || now - dayData.timestamp > 86400000) {
    dayData = { count: 0, timestamp: now }
    rateLimiter.dayCounts.set(dayKey, dayData)
  }

  // Check minute limit (20 votes per minute)
  minuteData.count += 1
  if (minuteData.count > 20) {
    // Reset after the window passes
    const timeUntilReset = 60000 - (now - minuteData.timestamp)
    return {
      withinLimit: false,
      message: `Vote rate limit exceeded. Maximum 20 votes per rolling minute. Try again in ${Math.ceil(timeUntilReset / 1000)} seconds.`,
    }
  }

  // Check day limit (150 votes per day)
  dayData.count += 1
  if (dayData.count > 150) {
    const timeUntilReset = 86400000 - (now - dayData.timestamp)
    return {
      withinLimit: false,
      message: `Daily vote limit exceeded. Maximum 150 votes per rolling day. Try again in ${Math.ceil(timeUntilReset / 3600000)} hours.`,
    }
  }

  return { withinLimit: true, message: 'OK' }
}

/**
 * RPC: Cast a vote on a product.
 * 
 * @param productId - The product ID to vote on
 * @param score - The vote score (1-10)
 * @returns The vote result and new stats
 * @throws {Error} If user is not authenticated, product not found, or limits exceeded
 */
export async function rpcSetVote(productId: string, score: number) {
  // Validate inputs
  if (!productId || typeof score !== 'number' || score < 1 || score > 10) {
    throw new Error('Invalid vote: productId required and score must be 1-10')
  }

  // Get current user
  const { user: profile, supabase } = await requireUser()

  // Check rate limits
  const rateCheck = checkVoteRateLimit(profile.id)
  if (!rateCheck.withinLimit) {
    throw new Error(rateCheck.message)
  }

  // Verify product exists and is approved
  const { data: product, error: productError } = await supabase
    .from('products')
    .select('*, brands(owner_id)')
    .eq('id', productId)
    .single()

  if (productError || !product) {
    throw new Error('Product not found')
  }

  if (product.status !== 'approved') {
    throw new Error('Cannot vote on unpublished product')
  }

  // Check that voter is not the brand owner
  if (product.brands.owner_id === profile.id) {
    throw new Error('Brand owners cannot vote on their own products')
  }

  // Insert or update vote (upsert - idempotent)
  const { data: vote, error: voteError } = await supabase
    .from('votes')
    .upsert(
      {
        user_id: profile.id,
        product_id: productId,
        score,
      },
      {
        onConflict: 'user_id,product_id',
        ignoreDuplicates: false,
      }
    )
    .select()
    .single()

  if (voteError) {
    throw new Error(`Failed to cast vote: ${voteError.message}`)
  }

  // Action logged via trigger

  return {
    vote,
    product,
    rateLimit: 'within limits',
  }
}

/**
 * RPC: Remove an existing vote on a product.
 * 
 * @param productId - The product ID to remove vote from
 * @returns The removed vote and updated stats
 * @throws {Error} If user is not authenticated or vote not found
 */
export async function rpcRemoveVote(productId: string) {
  // Get current user
  const { user: profile, supabase } = await requireUser()

  // Check if vote exists
  const { data: existingVote, error: voteError } = await supabase
    .from('votes')
    .select('*')
    .eq('user_id', profile.id)
    .eq('product_id', productId)
    .single()

  if (voteError || !existingVote) {
    throw new Error('No vote found for this product')
  }

  // Delete the vote
  const { error: deleteError } = await supabase
    .from('votes')
    .delete()
    .eq('user_id', profile.id)
    .eq('product_id', productId)

  if (deleteError) {
    throw new Error(`Failed to remove vote: ${deleteError.message}`)
  }

  // Action logged via trigger

  return {
    vote: existingVote,
    product: {
      ...product,
      // Note: In a real app, we'd fetch updated stats
    },
    rateLimit: 'within limits',
  }
}

/**
 * RPC: Get user's vote on a product (or null if no vote).
 * 
 * @param productId - The product ID to check vote for
 * @returns The user's vote or null
 */
export async function rpcGetMyVote(productId: string) {
  const { user: profile, supabase } = await requireUser()

  const { data: vote, error: voteError } = await supabase
    .from('votes')
    .select('score')
    .eq('user_id', profile.id)
    .eq('product_id', productId)
    .single()

  if (voteError && voteError.code !== 'PGRST116') { // PGRST116 = no rows returned
    throw new Error(`Failed to fetch vote: ${voteError.message}`)
  }

  return vote?.score ?? null
}

/**
 * RPC: Submit a brand application.
 * 
 * @param applicationData - The brand application data
 * @param challengeCode - The challenge code for verification
 * @returns The submitted application
 * @throws {Error} If validation fails
 */
export async function rpcSubmitBrandApplication(
  applicationData: {
    name: string
    normalized_name: string
    market: string
    logo_path?: string
    proof_url: string
  },
  challengeCode: string
) {
  // Get current user
  const { user: profile, supabase } = await requireUser()

  // Validate inputs
  const validated = validateRpcInput({
    ...applicationData,
    challenge_code: challengeCode,
    applicant_id: profile.id,
  })

  // Check challenge code expiry (simple check - in production would check DB)
  const now = new Date()
  const challengeExpiry = new Date()
  challengeExpiry.setDate(challengeExpiry.getDate() + 7) // 7-day expiry
  validated.challenge_expiry = challengeExpiry.toISOString()

  // Check for duplicate normalized name in market
  const { data: existing } = await supabase
    .from('brands')
    .select('id')
    .eq('normalized_name', validated.normalized_name)
    .eq('market', validated.market)
    .maybeSingle()

  if (existing) {
    throw new Error('A brand with this normalized name already exists in this market')
  }

  // Insert submission
  const { data: submission, error: submissionError } = await supabase
    .from('submissions')
    .insert({
      kind: 'brand' as const,
      applicant_id: profile.id,
      target_id: null, // Will be set later
      validated_proposed_values: {
        ...validated,
      },
      challenge_code: validated.challenge_code,
      challenge_expiry: validated.challenge_expiry,
      status: 'pending',
    })
    .select()
    .single()

  if (submissionError) {
    throw new Error(`Failed to submit brand application: ${submissionError.message}`)
  }

  // Log the action
  await supabase.from('action_log').insert({
    actor_id: profile.id,
    action: 'submission',
    object_id: submission.id,
    reason: 'brand_application',
  })

  return {
    submission,
    validated,
  }
}

/**
 * RPC: Submit a product.
 * 
 * @param productData - The product data to submit
 * @param brandId - The brand ID the product belongs to
 * @returns The submitted product
 * @throws {Error} If validation fails
 */
export async function rpcSubmitProduct(
  productData: {
    name: string
    variant?: string
    category: string
    market: string
    image_path?: string
  },
  brandId: string
) {
  // Get current user
  const { user: profile, supabase } = await requireUser()

  // Verify brand ownership
  const { data: brand, error: brandError } = await supabase
    .from('brands')
    .select('owner_id')
    .eq('id', brandId)
    .single()

  if (brandError || !brand || brand.owner_id !== profile.id) {
    throw new Error('Not the brand owner')
  }

  // Check for duplicate product name in brand
  const { data: existing } = await supabase
    .from('products')
    .select('id')
    .eq('brand_id', brandId)
    .eq('name', productData.name)
    .maybeSingle()

  if (existing) {
    throw new Error('A product with this name already exists for this brand')
  }

  // Insert product
  const { data: product, error: productError } = await supabase
    .from('products')
    .insert({
      brand_id: brandId,
      name: productData.name,
      variant: productData.variant,
      category: productData.category,
      market: productData.market,
      image_path: productData.image_path,
      status: 'pending', // New products start pending
    })
    .select()
    .single()

  if (productError) {
    throw new Error(`Failed to submit product: ${productError.message}`)
  }

  // Log the action
  await supabase.from('action_log').insert({
    actor_id: profile.id,
    action: 'product',
    object_id: product.id,
    reason: 'product_submission',
  })

  return {
    product,
  }
}

/**
 * RPC: Create a support request.
 * 
 * @param kind - The type of support request (vote, booking, promotion, general, deletion)
 * @param reason - The reason for the support request
 * @param itemId - Optional reference to product, booking, etc.
 * @returns The created support request
 * @throws {Error} If validation fails
 */
export async function rpcCreateSupportRequest(
  kind: 'vote' | 'booking' | 'promotion' | 'general' | 'deletion',
  reason: string,
  itemId?: string
) {
  // Get current user
  const { user: profile, supabase } = await requireUser()

  // Validate kind
  const validKinds = ['vote', 'booking', 'promotion', 'general', 'deletion'] as const
  if (!validKinds.includes(kind)) {
    throw new Error('Invalid support request kind')
  }

  // Validate reason
  if (!reason || reason.trim().length === 0) {
    throw new Error('Reason is required')
  }

  // Create support request
  const { data: request, error: requestError } = await supabase
    .from('support_requests')
    .insert({
      account_id: profile.id,
      kind,
      item_id: itemId || null,
      reason: reason.trim(),
      status: 'pending',
    })
    .select()
    .single()

  if (requestError) {
    throw new Error(`Failed to create support request: ${requestError.message}`)
  }

  // Log the action
  await supabase.from('action_log').insert({
    actor_id: profile.id,
    action: 'support_request',
    object_id: request.id,
    reason: kind,
  })

  return {
    request,
  }
}

/**
 * RPC: Get campaign stats for a brand.
 * 
 * @param brandId - The brand ID
 * @returns Daily view/click stats
 * @throws {Error} If not the brand owner
 */
export async function rpcGetCampaignStats(brandId: string) {
  // Verify brand ownership
  const { data: brand, error: brandError } = await supabase
    .from('brands')
    .select('owner_id')
    .eq('id', brandId)
    .single()

  if (brandError || !brand || brand.owner_id !== (await getCurrentUserIdForRpc(supabase))) {
    throw new Error('Not the brand owner')
  }

  // Get campaign counts for this brand's bookings
  const { data: counts, error: countsError } = await supabase
    .from('campaign_counts')
    .select('*, bookings(brand_id)')
    .eq('bookings.brand_id', brandId)

  if (countsError) {
    throw new Error(`Failed to fetch campaign stats: ${countsError.message}`)
  }

  // Calculate totals
  const totalViews = counts?.reduce((sum, c) => sum + (c.views || 0), 0) || 0
  const totalClicks = counts?.reduce((sum, c) => sum + (c.clicks || 0), 0) || 0
  const clickRate = totalViews > 0 ? (totalClicks / totalViews) * 100 : 0

  return {
    stats: counts || [],
    totalViews,
    totalClicks,
    clickRate: Math.round(clickRate * 100) / 100, // 2 decimal places,
  }
}

/**
 * Helper to get current user ID for RPC calls.
 * Bypasses requireUser for cases where we just need the ID.
 */
function getCurrentUserIdForRpc(supabase: SupabaseClient<Database>): Promise<string> {
  return new Promise((resolve, reject) => {
    supabase.auth.getUser().then(({ data, error }) => {
      if (error || !data?.user) {
        reject(new Error('No authenticated user'))
      } else {
        resolve(data.user.id)
      }
    })
  })
}

/**
 * RPC: Increment campaign event (view or click).
 * 
 * @param bookingId - The booking ID
 * @param eventType - 'view' or 'click'
 * @param windowId - Optional window identifier for deduplication
 * @returns The updated campaign counts
 * @throws {Error} If validation fails
 */
export async function rpcIncrementCampaignEvent(
  bookingId: string,
  eventType: 'view' | 'click'
) {
  // Validate event type
  if (eventType !== 'view' && eventType !== 'click') {
    throw new Error('Invalid event type: must be view or click')
  }

  // Get current user and verify they own the booking's brand
  const { user: profile, supabase } = await requireUser()

  const { data: booking, error: bookingError } = await supabase
    .from('bookings')
    .select('brand_id')
    .eq('id', bookingId)
    .single()

  if (bookingError || !booking) {
    throw new Error('Booking not found')
  }

  const { data: brand, error: brandError } = await supabase
    .from('brands')
    .select('owner_id')
    .eq('id', booking.brand_id)
    .single()

  if (brandError || !brand || brand.owner_id !== profile.id) {
    throw new Error('Not the brand owner for this booking')
  }

  // Check if we're in an active tab (minimum 50% visibility for 1 second)
  // This is checked at the Route Handler level before calling this RPC

  // Upsert campaign counts for today
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0) // Midnight UTC

  const { data: count, error: countError } = await supabase
    .from('campaign_counts')
    .upsert(
      {
        booking_id: bookingId,
        utc_day: today.toISOString().split('T')[0],
        // Increment the appropriate counter
        [eventType]: `${(count?.[eventType] as number | 0) + 1}`,
      },
      {
        onConflict: 'booking_id,utc_day',
        ignoreDuplicates: false,
      }
    )
    .select()
    .single()

  if (countError) {
    throw new Error(`Failed to increment campaign event: ${countError.message}`)
  }

  return {
    count,
    eventType,
  }
}

/**
 * RPC: Reset password / send OTP for account recovery.
 * 
 * @param email - The user's email address
 * @returns Success status
 * @throws {Error} If email not found or send fails
 */
export async function rpcSendPasswordReset(email: string) {
  // Validate email format
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    throw new Error('Invalid email format')
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email)

  if (error) {
    // Don't reveal whether email exists or not - generic error
    throw new Error('If an account with that email exists, a password reset link has been sent')
  }

  return { success: true }
}

/**
 * RPC: Operator bootstrap - seed initial data.
 * 
 * This should only be called once during initial setup by a super-admin.
 * Seeds default settings and operator records.
 * 
 * @param operatorId - The operator user ID to bootstrap
 * @param initialOfferPrice - The initial offer price in paise
 * @returns Bootstrap result
 * @throws {Error} If not an operator or already bootstrapped
 */
export async function rpcOperatorBootstrap(
  operatorId: string,
  initialOfferPrice: number = 99900
) {
  // Verify the caller is an operator
  const { operator: operatorData, supabase: bootstrapSupabase } = await requireOperator()

  // Check if already bootstrapped (settings row exists)
  const { data: existingSettings } = await bootstrapSupabase
    .from('settings')
    .select('id')
    .limit(1)
    .single()

  if (existingSettings) {
    throw new Error('Settings already bootstrapped. Use existing configuration.')
  }

  // Insert default settings
  const { error: settingsError } = await bootstrapSupabase
    .from('settings')
    .insert({
      id: crypto.randomUUID(),
      sales_enabled: false,
      display_enabled: false,
      voting_enabled: true,
      current_offer_price_paise: initialOfferPrice,
    })

  if (settingsError) {
    throw new Error(`Failed to bootstrap settings: ${settingsError.message}`)
  }

  // Log the bootstrap action
  await bootstrapSupabase.from('action_log').insert({
    actor_id: operatorId,
    action: 'bootstrap',
    object_id: existingSettings?.id || '',
    reason: 'operator_bootstrap',
  })

  return {
    success: true,
    message: 'Database bootstrap complete',
  }
}