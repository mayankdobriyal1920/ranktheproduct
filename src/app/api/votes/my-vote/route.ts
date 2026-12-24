/**
 * API Route: Private rating history for the caller.
 *
 * GET /api/votes/my-vote?productId=UUID
 * Without productId returns the caller's full private vote history.
 * Uses the my_votes() SQL RPC; never exposes another voter's identity.
 */

import { NextResponse } from 'next/server'
import { verifyOrigin } from '@/lib/server/auth-helpers'
import { myVotesAction } from '@/lib/server/vote-actions'
import { createRequestId, voteError, voteErrorHttpStatus } from '@/lib/domain/votes'

const AUTHORIZED_ORIGIN = process.env.APP_ORIGIN || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

export async function GET(request: Request): Promise<NextResponse> {
  const requestId = createRequestId()

  try {
    const url = new URL(request.url)
    const origin = request.headers.get('origin') || request.headers.get('referer') || ''
    if (origin) verifyOrigin(AUTHORIZED_ORIGIN, origin)

    const result = await myVotesAction()
    if (!result.ok) {
      return NextResponse.json(result, { status: voteErrorHttpStatus(result.code) })
    }

    const productId = url.searchParams.get('productId')
    if (productId) {
      const match = result.votes.find((vote) => vote.product_id === productId)
      return NextResponse.json({
        ok: true,
        code: 'OK',
        productId,
        vote: match ? `You voted ${match.score}/10` : 'No vote yet',
        score: match?.score ?? null,
        request_id: result.request_id,
      })
    }

    return NextResponse.json(result)
  } catch {
    return NextResponse.json(
      voteError('RETRYABLE', 'We could not load your ratings right now. Please try again.', requestId),
      { status: 503 }
    )
  }
}
