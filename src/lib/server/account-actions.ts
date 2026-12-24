'use server'

/**
 * Account controls for T12 /account: request deletion (expanded in T18).
 * Requesting deletion immediately freezes personal activity in SQL.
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

export type DeletionRequestResult =
  | { ok: true; code: 'OK'; status: 'requested' | 'already_requested'; message: string; request_id: string }
  | { ok: false; code: VoteErrorCode; message: string; retry_after_seconds: number | null; request_id: string }

export async function requestDeletionAction(): Promise<DeletionRequestResult> {
  const requestId = createRequestId()
  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.rpc('request_account_deletion' as never)
    if (error) {
      const code = mapVoteRpcError(error)
      return voteError(code, safeVoteErrorMessage(code), requestId)
    }
    const payload = data as Record<string, unknown> | null
    if (!payload || payload.ok !== true) {
      const code = mapVoteRpcError({ code: String(payload?.code ?? ''), message: String(payload?.message ?? '') })
      return voteError(
        code,
        safeVoteErrorMessage(code, typeof payload?.message === 'string' ? payload.message : null),
        String(payload?.request_id ?? requestId)
      )
    }

    for (const path of ['/account', '/me', '/me/favourites', '/me/discover', '/']) {
      try {
        revalidatePath(path)
      } catch {
        // Revalidation unavailable outside a request.
      }
    }

    return {
      ok: true,
      code: 'OK',
      status: payload.status === 'already_requested' ? 'already_requested' : 'requested',
      message: typeof payload.message === 'string' ? payload.message : 'Your deletion request has been received.',
      request_id: typeof payload.request_id === 'string' ? payload.request_id : requestId,
    }
  } catch (error) {
    const code = mapVoteRpcError(error)
    return voteError(code, safeVoteErrorMessage(code), requestId)
  }
}
