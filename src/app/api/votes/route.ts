/**
 * API Route: Save or update the caller's rating on a product.
 *
 * POST /api/votes
 * JSON body: { productId: UUID, score: 1..10 (integer), tried: true }
 *
 * Wraps the validated setVoteAction server action (SQL RPC set_vote).
 * Returns stable codes, actionable messages, retry_after_seconds and
 * request_id without exposing raw SQL or provider errors.
 */

import { NextResponse } from 'next/server'
import { verifyOrigin } from '@/lib/server/auth-helpers'
import { setVoteAction } from '@/lib/server/vote-actions'
import { voteErrorHttpStatus, voteError, createRequestId } from '@/lib/domain/votes'

export const config = {
  auth: true,
}

const AUTHORIZED_ORIGIN = process.env.APP_ORIGIN || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

export async function POST(request: Request): Promise<NextResponse> {
  const requestId = createRequestId()

  try {
    const origin = request.headers.get('origin') || request.headers.get('referer') || ''
    verifyOrigin(AUTHORIZED_ORIGIN, origin)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        voteError('INVALID_INPUT', 'Send a valid JSON body with productId, score and tried.', requestId),
        { status: 400 }
      )
    }

    const result = await setVoteAction(body)
    return NextResponse.json(result, {
      status: result.ok ? 200 : voteErrorHttpStatus(result.code),
    })
  } catch {
    return NextResponse.json(
      voteError('RETRYABLE', 'We could not save your rating right now. Please try again.', requestId),
      { status: 503 }
    )
  }
}
