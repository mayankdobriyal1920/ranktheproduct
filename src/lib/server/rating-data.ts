/**
 * Server-only reads for T12 rating interaction pages.
 * Uses private RPCs and safe projections; never exposes voter identities.
 */

import { createSupabaseServerClient } from './auth-helpers'
import { isValidUuid } from '@/lib/domain/votes'
import type { PersonalAccountType, ProductRatingDetails } from '@/lib/domain/rating-interaction'
import { myVotesAction } from './vote-actions'
import { myDiscoveryAction, myFavouritesAction } from './favourite-actions'
import type { MyVoteHistoryItem } from '@/lib/domain/votes'
import type { DiscoveryItem, FavouriteItem } from '@/lib/domain/rating-interaction'

export interface SessionSnapshot {
  isAuthenticated: boolean
  userId: string | null
  accountType: PersonalAccountType
  isActiveIndividual: boolean
  isSuspended: boolean
  isDeletionRequested: boolean
  termsVersion: number
  votingEnabled: boolean
}

export async function getSessionSnapshot(): Promise<SessionSnapshot> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    const { data } = await supabase.rpc('get_account_session' as never)
    const payload = data as Record<string, unknown> | null
    const accountType = (payload?.account_type as PersonalAccountType | undefined) ?? 'guest'
    const isActive =
      payload?.is_active === true &&
      payload?.is_suspended !== true &&
      payload?.is_deletion_requested !== true

    return {
      isAuthenticated: payload?.is_authenticated === true && Boolean(user),
      userId: user?.id ?? null,
      accountType,
      isActiveIndividual: accountType === 'individual' && isActive,
      isSuspended: payload?.is_suspended === true,
      isDeletionRequested: payload?.is_deletion_requested === true,
      termsVersion: Number(payload?.terms_version ?? 0),
      votingEnabled: payload?.voting_enabled !== false,
    }
  } catch {
    return {
      isAuthenticated: false,
      userId: null,
      accountType: 'guest',
      isActiveIndividual: false,
      isSuspended: false,
      isDeletionRequested: false,
      termsVersion: 0,
      votingEnabled: true,
    }
  }
}

/** Authoritative product rating read; returns null for missing or hidden products. */
export async function getProductRatingDetails(productId: string): Promise<ProductRatingDetails | null> {
  if (!isValidUuid(productId)) return null
  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.rpc('get_product_rating_details', {
      p_product: productId.trim(),
    } as never)
    if (error) return null
    const payload = data as unknown as ProductRatingDetails | null
    return payload && payload.ok === true ? payload : null
  } catch {
    return null
  }
}

export interface PersonalDashboardBundle {
  votes: MyVoteHistoryItem[]
  favourites: FavouriteItem[]
  discovery: DiscoveryItem[]
  request_id: string
}

/** Load all private personal data in parallel for an active individual. */
export async function getPersonalDashboardBundle(): Promise<PersonalDashboardBundle> {
  const [votesResult, favouritesResult, discoveryResult] = await Promise.all([
    myVotesAction(),
    myFavouritesAction(),
    myDiscoveryAction(),
  ])

  return {
    votes: votesResult.ok ? votesResult.votes : [],
    favourites: favouritesResult.ok ? favouritesResult.favourites : [],
    discovery: discoveryResult.ok ? discoveryResult.products : [],
    request_id: votesResult.ok ? votesResult.request_id : '',
  }
}
