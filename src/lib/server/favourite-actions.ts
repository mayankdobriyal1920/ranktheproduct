'use server'

/**
 * Validated server actions wrapping the T12 SQL RPCs:
 *   set_favourite(product, favourite), remove_favourite(product),
 *   my_favourites(), my_discovery()
 *
 * Favourites are private to the caller and never mutate votes. All
 * authorization and publication checks live in the SQL RPCs.
 */

import { revalidatePath } from 'next/cache'
import { createSupabaseServerClient } from './auth-helpers'
import {
  createRequestId,
  mapVoteRpcError,
  safeVoteErrorMessage,
  voteError,
  type VoteErrorCode,
} from '@/lib/domain/votes'
import { isValidUuid } from '@/lib/domain/votes'
import type { DiscoveryItem, FavouriteItem } from '@/lib/domain/rating-interaction'

export interface FavouriteMutationResult {
  ok: boolean
  code: VoteErrorCode | 'OK'
  status?: 'added' | 'removed' | 'unchanged'
  message: string
  product_id: string
  is_favourite: boolean
  request_id: string
  retry_after_seconds?: number | null
}

export type MyFavouritesResult =
  | { ok: true; code: 'OK'; favourites: FavouriteItem[]; count: number; request_id: string }
  | { ok: false; code: VoteErrorCode; message: string; retry_after_seconds: number | null; request_id: string }

export type MyDiscoveryResult =
  | { ok: true; code: 'OK'; products: DiscoveryItem[]; count: number; request_id: string }
  | { ok: false; code: VoteErrorCode; message: string; retry_after_seconds: number | null; request_id: string }

function refreshPersonalViews(productId?: string): void {
  const paths = [
    '/me',
    '/me/favourites',
    '/me/discover',
    '/account',
    ...(productId ? [`/p/${productId}`, `/p/${productId}/vote`] : []),
  ]
  for (const path of paths) {
    try {
      revalidatePath(path)
    } catch {
      // Revalidation can be unavailable outside a request; SQL is authoritative.
    }
  }
}

function normalizeError(payload: Record<string, unknown> | null, fallbackId: string): FavouriteMutationResult {
  const code = mapVoteRpcError({ code: String(payload?.code ?? ''), message: String(payload?.message ?? '') })
  return voteError(code, safeVoteErrorMessage(code), String(payload?.request_id ?? fallbackId)) as unknown as FavouriteMutationResult
}

export async function setFavouriteAction(input: unknown): Promise<FavouriteMutationResult> {
  const requestId = createRequestId()
  const raw = (input ?? {}) as Record<string, unknown>
  const productId = typeof input === 'string' ? input : raw.productId
  const favourite = raw.favourite === undefined ? true : raw.favourite === true

  if (!isValidUuid(productId)) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Choose a valid product before saving a favourite.',
      product_id: '',
      is_favourite: false,
      status: 'unchanged',
      request_id: requestId,
      retry_after_seconds: null,
    }
  }

  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.rpc('set_favourite', {
      p_product: productId.trim(),
      p_favourite: favourite,
    } as never)

    if (error) {
      const code = mapVoteRpcError(error)
      return {
        ok: false,
        code,
        message: safeVoteErrorMessage(code),
        product_id: productId.trim(),
        is_favourite: false,
        status: 'unchanged',
        request_id: requestId,
        retry_after_seconds: null,
      }
    }

    const payload = data as Record<string, unknown> | null
    if (!payload || payload.ok !== true) {
      return normalizeError(payload, requestId)
    }

    const status = String(payload.status ?? 'unchanged') as 'added' | 'removed' | 'unchanged'
    if (status !== 'unchanged') refreshPersonalViews(productId.trim())

    return {
      ok: true,
      code: 'OK',
      status,
      message: typeof payload.message === 'string' ? payload.message : 'Your favourites are up to date.',
      product_id: String(payload.product_id ?? productId.trim()),
      is_favourite: Boolean(payload.is_favourite),
      request_id: typeof payload.request_id === 'string' ? payload.request_id : requestId,
    }
  } catch (error) {
    const code = mapVoteRpcError(error)
    return {
      ok: false,
      code,
      message: safeVoteErrorMessage(code),
      product_id: productId.trim(),
      is_favourite: false,
      status: 'unchanged',
      request_id: requestId,
      retry_after_seconds: null,
    }
  }
}

export async function removeFavouriteAction(input: unknown): Promise<FavouriteMutationResult> {
  return setFavouriteAction({ productId: typeof input === 'string' ? input : (input as Record<string, unknown>)?.productId, favourite: false })
}

export async function myFavouritesAction(): Promise<MyFavouritesResult> {
  const requestId = createRequestId()
  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.rpc('my_favourites' as never)
    if (error) {
      const code = mapVoteRpcError(error)
      return {
        ok: false,
        code,
        message: safeVoteErrorMessage(code),
        request_id: requestId,
        retry_after_seconds: null,
      } as MyFavouritesResult
    }
    const payload = data as Record<string, unknown> | null
    if (!payload || payload.ok !== true) {
      return normalizeError(payload, requestId) as MyFavouritesResult
    }
    const favourites = Array.isArray(payload.favourites) ? (payload.favourites as FavouriteItem[]) : []
    return {
      ok: true,
      code: 'OK',
      favourites,
      count: favourites.length,
      request_id: typeof payload.request_id === 'string' ? payload.request_id : requestId,
    }
  } catch (error) {
    const code = mapVoteRpcError(error)
    return voteError(code, safeVoteErrorMessage(code), requestId)
  }
}

export async function myDiscoveryAction(): Promise<MyDiscoveryResult> {
  const requestId = createRequestId()
  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.rpc('my_discovery' as never)
    if (error) {
      const code = mapVoteRpcError(error)
      return {
        ok: false,
        code,
        message: safeVoteErrorMessage(code),
        request_id: requestId,
        retry_after_seconds: null,
      } as MyDiscoveryResult
    }
    const payload = data as Record<string, unknown> | null
    if (!payload || payload.ok !== true) {
      return normalizeError(payload, requestId) as MyDiscoveryResult
    }
    const products = Array.isArray(payload.products) ? (payload.products as DiscoveryItem[]) : []
    return {
      ok: true,
      code: 'OK',
      products,
      count: products.length,
      request_id: typeof payload.request_id === 'string' ? payload.request_id : requestId,
    }
  } catch (error) {
    const code = mapVoteRpcError(error)
    return voteError(code, safeVoteErrorMessage(code), requestId)
  }
}
