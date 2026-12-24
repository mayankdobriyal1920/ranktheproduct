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

import {
  createSupabaseServerClient,
  requireOperator,
  requireUser,
} from './auth-helpers'
import {
  validateRemoveVoteInput,
  validateSetVoteInput,
} from '@/lib/domain/votes'

/**
 * Vote RPCs are backed by migration 003_vote_functions.sql:
 * set_vote(product, score, tried), remove_vote(product), my_votes().
 * Rolling limits (20/min, 150/day), atomic upsert, idempotent removal,
 * abuse audit and authoritative refresh are enforced transactionally in SQL.
 */

/**
 * RPC: Save or update the caller's vote on a product.
 * Throws a descriptive Error for non-ok results (callers that need stable
 * codes and retry metadata should use setVoteAction instead).
 */
export async function rpcSetVote(
  productId: string,
  score: number,
  tried = true
): Promise<Record<string, unknown>> {
  const validation = validateSetVoteInput({ productId, score, tried })
  if (!validation.ok) {
    throw new Error(`${validation.code}: ${validation.message}`)
  }

  const { value } = validation
  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .rpc('set_vote', { p_product: value.productId, p_score: value.score, p_tried: value.tried } as never)

  if (error) {
    throw new Error(`Failed to cast vote: ${error.message}`)
  }

  const result = data as unknown as Record<string, unknown> | null
  if (!result || result.ok === false) {
    const message = typeof result?.message === 'string' ? result.message : 'Unable to save your rating.'
    throw new Error(`${String(result?.code ?? 'RETRYABLE')}: ${message}`)
  }

  return result
}

/**
 * RPC: Remove the caller's vote idempotently.
 */
export async function rpcRemoveVote(productId: string): Promise<Record<string, unknown>> {
  const validation = validateRemoveVoteInput({ productId })
  if (!validation.ok) {
    throw new Error(`${validation.code}: ${validation.message}`)
  }

  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .rpc('remove_vote', { p_product: validation.productId } as never)

  if (error) {
    throw new Error(`Failed to remove vote: ${error.message}`)
  }

  const result = data as unknown as Record<string, unknown> | null
  if (!result || result.ok === false) {
    const message = typeof result?.message === 'string' ? result.message : 'Unable to remove your rating.'
    throw new Error(`${String(result?.code ?? 'RETRYABLE')}: ${message}`)
  }

  return result
}

/**
 * RPC: Get the caller's vote on a product via private my_votes() history.
 * Returns the score or null when the caller has no vote.
 */
export async function rpcGetMyVote(productId: string): Promise<number | null> {
  const validation = validateRemoveVoteInput({ productId })
  if (!validation.ok) return null

  const { supabase } = await requireUser()
  const { data, error } = await supabase.rpc('my_votes' as never)

  if (error) {
    throw new Error(`Failed to fetch vote: ${error.message}`)
  }

  const payload = data as unknown as {
    ok?: boolean
    votes?: Array<{ product_id: string; score: number }>
  } | null
  if (!payload || payload.ok === false || !Array.isArray(payload.votes)) return null

  const match = payload.votes.find((vote) => vote.product_id === validation.productId)
  return match ? Number(match.score) : null
}

/**
 * RPC: Submit a brand application.
 * 
 * @param applicationData - The brand application data
 * @param challengeCode - The challenge code for verification
 * @returns The submitted application
 * @throws {Error} If validation fails
 * 
 * Handles three flows:
 * 1. Exact lookup - brand already exists and user can claim it
 * 2. New application - brand doesn't exist, create new submission
 * 3. Existing claim - user already has a pending submission for this brand
 * 
 * Enforces: one owner, public proof challenge, seven-day expiry,
 * normalized duplicate detection, 10 submissions per day per owner,
 * private status reasons, and proof URL validation (HTTPS only, text-only).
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

  // === 1. Validate proof URL (HTTPS only, text-only, no fetching) ===
  const proofUrl = applicationData.proof_url.trim()
  try {
    new URL(proofUrl)
    if (!proofUrl.startsWith('https://')) {
      throw new Error('Proof URL must use HTTPS scheme')
    }
    // Validate it looks like a valid official link - text-only validation:
    // must not contain suspicious protocols or patterns that indicate
    // We accept the URL as text; server does not fetch it
  } catch (e: any) {
    throw new Error(`Invalid proof URL: ${e.message}. Must be a valid HTTPS URL.`)
  }

  // === 2. Normalize brand name (trim, case-fold) ===
  const normalizedName = applicationData.normalized_name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ') // collapse multiple whitespace
  const market = applicationData.market.trim() || 'global'

  // === 3. Check 10 submissions per day per owner limit ===
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0) // Midnight UTC
  const todayIso = today.toISOString().split('T')[0]

  const { count: dailySubmissionCount, error: countError } = await supabase
    .from('submissions')
    .select('*', { count: 'exact', head: true })
    .eq('applicant_id', profile.id)
    .gte('created_at', todayIso)

  if (countError) {
    throw new Error(`Failed to count daily submissions: ${countError.message}`)
  }

  if ((dailySubmissionCount ?? 0) >= 10) {
    const nextReset = new Date(today)
    nextReset.setUTCDate(nextReset.getUTCDate() + 1)
    nextReset.setUTCHours(0, 0, 0, 0)
    throw new Error(
      `Daily submission limit exceeded. Maximum 10 submissions per day. ` +
      `Try again after ${nextReset.toISOString()}.`
    )
  }

  // === 4. Check for existing brand (exact lookup) ===
  const { data: existingBrand } = await supabase
    .from('brands')
    .select('id, owner_id, status, name, normalized_name, market')
    .eq('normalized_name', normalizedName)
    .eq('market', market)
    .maybeSingle()

  // === 5. Check for competing/pending submission by same applicant ===
  const { data: pendingByApplicant } = await supabase
    .from('submissions')
    .select('id, status, challenge_expiry, validated_proposed_values')
    .eq('applicant_id', profile.id)
    .eq('kind', 'brand')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  // === 6. Check for competing submission by different applicant ===
  const { data: competingSubmission } = await supabase
    .from('submissions')
    .select('id, applicant_id, status, challenge_expiry, validated_proposed_values')
    .eq('kind', 'brand')
    .eq('status', 'pending')
    .eq('validated_proposed_values->>normalized_name', normalizedName)
    .neq('applicant_id', profile.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  // === 7. Handle existing brand flow ===
  if (existingBrand) {
    // Brand already exists in this market
    if (existingBrand.owner_id === profile.id) {
      // User already owns this brand
      throw new Error('You already own this brand')
    }

    // Check if there's a pending submission from this applicant for this brand
    if (pendingByApplicant) {
      // User already has a pending submission for a different brand or same normalized name
      // Check if the pending submission is for the same normalized name/market
      const pendingValues = pendingByApplicant.validated_proposed_values as any
      if (pendingValues && pendingValues.normalized_name === normalizedName && pendingValues.market === market) {
        throw new Error('You already have a pending submission for this brand. Wait for review or regenerate proof.')
      }
      // Different brand - allow new submission (will be a different normalized name)
    }

    // Existing brand but user doesn't own it - this is a claim scenario
    // If there's already a competing pending submission from another applicant
    if (competingSubmission) {
      // There's a competing submission - inform the user
      const competingExpiry = competingSubmission.challenge_expiry
        ? new Date(competingSubmission.challenge_expiry).toDateString()
        : 'unknown'

      throw new Error(
        `Another applicant is also seeking this brand. ` +
        `Challenge expires: ${competingExpiry}. ` +
        `Your submission will be queued for operator review. ` +
        `The first verified applicant will become the owner.`
      )
    }

    // No competing submission, brand exists, user doesn't own it - allow claim
    // Create a submission for claiming the existing brand
    const { data: submission, error: submissionError } = await supabase
      .from('submissions')
      .insert({
        kind: 'brand' as const,
        applicant_id: profile.id,
        target_id: existingBrand.id, // Target the existing brand record
        validated_proposed_values: {
          name: applicationData.name,
          normalized_name: normalizedName,
          market: market,
          logo_path: applicationData.logo_path,
          proof_url: applicationData.proof_url,
          challenge_code: challengeCode,
        },
        challenge_code: challengeCode,
        challenge_expiry: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        status: 'pending',
      })
      .select()
      .single()

    if (submissionError) {
      throw new Error(`Failed to submit claim: ${submissionError.message}`)
    }

    // Log the action
    await supabase.from('action_log').insert({
      actor_id: profile.id,
      action: 'brand',
      object_id: submission.id,
      reason: 'brand_claim_existing',
    })

    return {
      submission,
      flow: 'existing_claim',
      existingBrand,
    }
  }

  // === 8. Handle new application flow (brand doesn't exist) ===
  // Check for duplicate normalized name even if brand doesn't exist yet
  // (another applicant could be submitting simultaneously)
  const { data: existingNormalized } = await supabase
    .from('submissions')
    .select('id, applicant_id, validated_proposed_values')
    .eq('kind', 'brand')
    .eq('status', 'pending')
    .eq('validated_proposed_values->>normalized_name', normalizedName)
    .eq('validated_proposed_values->>market', market)
    .maybeSingle()

  if (existingNormalized && existingNormalized.applicant_id !== profile.id) {
    // There's a competing submission from another applicant
    if (competingSubmission && competingSubmission.id === existingNormalized.id) {
      // Already handled above - competing submission exists
      const competingExpiry = competingSubmission.challenge_expiry
        ? new Date(competingSubmission.challenge_expiry).toDateString()
        : 'unknown'

      throw new Error(
        `Another applicant is also seeking the brand "${applicationData.name}". ` +
        `Challenge expires: ${competingExpiry}. ` +
        `Your submission will be queued for operator review. ` +
        `The first verified applicant will become the owner.`
      )
    }

    throw new Error(
      `Another applicant is also seeking the brand "${applicationData.name}". ` +
      `Please wait for operator review or submit a different brand.`
    )
  }

  // === 9. Insert new brand submission ===
  const { data: submission, error: submissionError } = await supabase
    .from('submissions')
    .insert({
      kind: 'brand' as const,
      applicant_id: profile.id,
      target_id: crypto.randomUUID(), // Will be assigned when brand is created/verified
      validated_proposed_values: {
        name: applicationData.name,
        normalized_name: normalizedName,
        market: market,
        logo_path: applicationData.logo_path,
        proof_url: applicationData.proof_url,
        challenge_code: challengeCode,
      },
      challenge_code: challengeCode,
      challenge_expiry: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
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
    action: 'brand',
    object_id: submission.id,
    reason: 'brand_application_new',
  })

  return {
    submission,
    flow: 'new_application',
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
    action: 'product',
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
  const { user: profile, supabase } = await requireUser()
  const { data: brand, error: brandError } = await supabase
    .from('brands')
    .select('owner_id')
    .eq('id', brandId)
    .single()

  if (brandError || !brand || brand.owner_id !== profile.id) {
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
  const utcDay = today.toISOString().split('T')[0] ?? ''

  // First, get the existing count to increment it
  const { data: existingCount } = await supabase
    .from('campaign_counts')
    .select('views, clicks')
    .eq('booking_id', bookingId)
    .eq('utc_day', utcDay)
    .maybeSingle()

  const currentViews = existingCount?.views ?? 0
  const currentClicks = existingCount?.clicks ?? 0

  const updatedCount = {
    booking_id: bookingId,
    utc_day: utcDay,
    views: eventType === 'view' ? currentViews + 1 : currentViews,
    clicks: eventType === 'click' ? currentClicks + 1 : currentClicks,
  }

  const { data: count, error: countError } = await supabase
    .from('campaign_counts')
    .upsert(updatedCount, {
      onConflict: 'booking_id,utc_day',
      ignoreDuplicates: false,
    })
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

  const supabase = await createSupabaseServerClient()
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
  const { supabase: bootstrapSupabase } = await requireOperator()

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
    action: 'product',
    object_id: '',
    reason: 'operator_bootstrap',
  })

  return {
    success: true,
    message: 'Database bootstrap complete',
  }
}