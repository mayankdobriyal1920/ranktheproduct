/**
 * API Route: request account deletion from /account.
 * POST /api/account/deletion
 */

import { NextResponse } from 'next/server'
import { verifyOrigin } from '@/lib/server/auth-helpers'
import { requestDeletionAction } from '@/lib/server/account-actions'
import { createRequestId, voteError, voteErrorHttpStatus } from '@/lib/domain/votes'

const AUTHORIZED_ORIGIN = process.env.APP_ORIGIN || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

export async function POST(request: Request): Promise<NextResponse> {
  const requestId = createRequestId()
  try {
    const origin = request.headers.get('origin') || request.headers.get('referer') || ''
    verifyOrigin(AUTHORIZED_ORIGIN, origin)
    const result = await requestDeletionAction()
    return NextResponse.json(result, {
      status: result.ok ? 200 : voteErrorHttpStatus(result.code),
    })
  } catch {
    return NextResponse.json(
      voteError('RETRYABLE', 'We could not record your deletion request right now. Please try again.', requestId),
      { status: 503 }
    )
  }
}
