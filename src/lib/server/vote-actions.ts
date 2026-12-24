'use server'

/**
 * Validated server actions wrapping the T11 SQL RPCs:
 *   my_votes(), set_vote(product, score, tried), remove_vote(product)
 *
 * SQL owns authoritative decisions, rolling limits (20/min, 150/day),
 * atomic upsert and abuse audit. After the RPC commits, these actions
 * invalidate the affected list, product, brand and personal views.
 */

import { revalidatePath } from 'next/cache'
import { createSupabaseServerClient } from './auth-helpers'
import {
  createRequestId,
  mapVoteRpcError,
  safeVoteErrorMessage,
  validateRemoveVoteInput,
  validateSetVoteInput,
  voteError,
  type MyVoteHistoryItem,
  type MyVotesResult,
  type VoteMutationResult,
  type VoteStatus,
} from '@/lib/domain/votes'

type RpcPayload = Record<string, unknown> | null | undefined

function normalizeMutation(
  payload: RpcPayload,
  fallbackRequestId: string
): VoteMutationResult {
  if (!payload || typeof payload !== 'object') {
    return voteError('RETRYABLE', safeVoteErrorMessage('RETRYABLE'), fallbackRequestId)
  }

  if (payload.ok === true) {
    return {
      ok: true,
      code: 'OK',
      status: String(payload.status ?? 'updated') as VoteStatus,
      message: typeof payload.message === 'string' ? payload.message : 'Your rating is up to date.',
      product_id: String(payload.product_id ?? ''),
      brand_id: typeof payload.brand_id === 'string' ? payload.brand_id : null,
      product_name: typeof payload.product_name === 'string' ? payload.product_name : undefined,
      brand_name: typeof payload.brand_name === 'string' ? payload.brand_name : undefined,
      category: typeof payload.category === 'string' ? payload.category : undefined,
      market: typeof payload.market === 'string' ? payload.market : undefined,
      my_vote: payload.my_vote === null || payload.my_vote === undefined ? null : Number(payload.my_vote),
      vote_count: payload.vote_count === null || payload.vote_count === undefined ? null : Number(payload.vote_count),
      weighted_score: payload.weighted_score === null || payload.weighted_score === undefined ? null : Number(payload.weighted_score),
      ordinary_mean: payload.ordinary_mean === null || payload.ordinary_mean === undefined ? null : Number(payload.ordinary_mean),
      is_provisional: payload.is_provisional === null || payload.is_provisional === undefined ? null : Boolean(payload.is_provisional),
      display_text: typeof payload.display_text === 'string' ? payload.display_text : null,
      global_rank: payload.global_rank === null || payload.global_rank === undefined ? null : Number(payload.global_rank),
      distribution: Array.isArray(payload.distribution)
        ? (payload.distribution as Array<{ score: number; count: number }>).map((b) => ({
            score: Number(b.score),
            count: Number(b.count),
          }))
        : [],
      minute_remaining: payload.minute_remaining === null || payload.minute_remaining === undefined ? null : Number(payload.minute_remaining),
      day_remaining: payload.day_remaining === null || payload.day_remaining === undefined ? null : Number(payload.day_remaining),
      request_id: typeof payload.request_id === 'string' ? payload.request_id : fallbackRequestId,
    }
  }

  const code = mapVoteRpcError({ code: String(payload.code ?? ''), message: String(payload.message ?? '') })
  const detail = typeof payload.message === 'string' ? payload.message : null
  const retryAfter =
    typeof payload.retry_after_seconds === 'number' || typeof payload.retry_after_seconds === 'string'
      ? Number(payload.retry_after_seconds)
      : null

  return voteError(
    code,
    safeVoteErrorMessage(code, detail),
    typeof payload.request_id === 'string' ? payload.request_id : fallbackRequestId,
    Number.isFinite(retryAfter) ? retryAfter : null
  )
}

/** Refresh all authoritative views after a committed rating change. */
async function refreshVoteViews(productId: string, brandId: string | null): Promise<void> {
  const paths = [
    '/',
    '/api/products',
    ...(productId ? [`/p/${productId}`, `/p/${productId}/vote`] : []),
    ...(brandId ? [`/b/${brandId}`] : []),
    '/me',
    '/me/favourites',
    '/me/discover',
    '/api/votes/my-vote',
  ]

  for (const path of paths) {
    try {
      revalidatePath(path)
    } catch {
      // Cache revalidation may be unavailable outside a Next.js request;
      // the database commit is authoritative and client views can re-fetch.
    }
  }
}

/**
 * Save or update the caller's single rating on a published product.
 * Requires an active individual account and explicit tried confirmation.
 */
export async function setVoteAction(input: unknown): Promise<VoteMutationResult> {
  const validation = validateSetVoteInput(input)
  if (!validation.ok) return validation

  const { productId, score, tried } = validation.value
  const requestId = createRequestId()

  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.rpc('set_vote', {
      p_product: productId,
      p_score: score,
      p_tried: tried,
    } as never)

    if (error) {
      const code = mapVoteRpcError(error)
      return voteError(code, safeVoteErrorMessage(code), requestId)
    }

    const result = normalizeMutation(data as RpcPayload, requestId)
    if (result.ok && result.status !== 'unchanged') {
      await refreshVoteViews(productId, result.brand_id)
    }
    return result
  } catch (error) {
    const code = mapVoteRpcError(error)
    return voteError(code, safeVoteErrorMessage(code), requestId)
  }
}

/**
 * Remove the caller's rating idempotently. Removing twice is safe.
 */
export async function removeVoteAction(input: unknown): Promise<VoteMutationResult> {
  const validation = validateRemoveVoteInput(input)
  if (!validation.ok) return validation

  const { productId } = validation
  const requestId = createRequestId()

  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.rpc('remove_vote', {
      p_product: productId,
    } as never)

    if (error) {
      const code = mapVoteRpcError(error)
      return voteError(code, safeVoteErrorMessage(code), requestId)
    }

    const result = normalizeMutation(data as RpcPayload, requestId)
    if (result.ok && result.status === 'removed') {
      await refreshVoteViews(productId, result.brand_id)
    }
    return result
  } catch (error) {
    const code = mapVoteRpcError(error)
    return voteError(code, safeVoteErrorMessage(code), requestId)
  }
}

/** Return the caller's private rating history (published products only). */
export async function myVotesAction(): Promise<MyVotesResult> {
  const requestId = createRequestId()

  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.rpc('my_votes' as never)

    if (error) {
      const code = mapVoteRpcError(error)
      return voteError(code, safeVoteErrorMessage(code), requestId)
    }

    const payload = data as unknown as Record<string, unknown> | null
    if (!payload || payload.ok === true) {
      const votes = Array.isArray(payload?.votes) ? (payload.votes as MyVoteHistoryItem[]) : []
      return {
        ok: true,
        code: 'OK',
        votes,
        count: Array.isArray(payload?.votes) ? payload.votes.length : 0,
        request_id: typeof payload?.request_id === 'string' ? payload.request_id : requestId,
      }
    }

    return normalizeMutation(payload, requestId) as MyVotesResult
  } catch (error) {
    const code = mapVoteRpcError(error)
    return voteError(code, safeVoteErrorMessage(code), requestId)
  }
}
