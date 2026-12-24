/**
 * API Route: Remove the caller's rating on a product (idempotent).
 *
 * DELETE /api/votes/remove?productId=UUID  (or JSON body { productId })
 */

import { NextResponse } from 'next/server'
import { verifyOrigin } from '@/lib/server/auth-helpers'
import { removeVoteAction } from '@/lib/server/vote-actions'
import { createRequestId, voteError, voteErrorHttpStatus } from '@/lib/domain/votes'

const AUTHORIZED_ORIGIN = process.env.APP_ORIGIN || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

export async function DELETE(request: Request): Promise<NextResponse> {
  const requestId = createRequestId()

  try {
    const origin = request.headers.get('origin') || request.headers.get('referer') || ''
    verifyOrigin(AUTHORIZED_ORIGIN, origin)

    const url = new URL(request.url)
    let productId: string | null = url.searchParams.get('productId')

    if (!productId && request.headers.get('content-length') !== '0') {
      try {
        const body = (await request.json()) as { productId?: string }
        productId = body?.productId ?? null
      } catch {
        return NextResponse.json(
          voteError('INVALID_INPUT', 'Send a valid JSON body or productId query parameter.', requestId),
          { status: 400 }
        )
      }
    }

    const result = await removeVoteAction({ productId })
    return NextResponse.json(result, {
      status: result.ok ? 200 : voteErrorHttpStatus(result.code),
    })
  } catch {
    return NextResponse.json(
      voteError('RETRYABLE', 'We could not remove your rating right now. Please try again.', requestId),
      { status: 503 }
    )
  }
}
