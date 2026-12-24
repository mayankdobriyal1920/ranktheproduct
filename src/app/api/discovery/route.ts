/**
 * API Route: discovery of unrated published products for the caller.
 * GET /api/discovery
 */

import { NextResponse } from 'next/server'
import { verifyOrigin } from '@/lib/server/auth-helpers'
import { myDiscoveryAction } from '@/lib/server/favourite-actions'
import { createRequestId, voteError, voteErrorHttpStatus } from '@/lib/domain/votes'

const AUTHORIZED_ORIGIN = process.env.APP_ORIGIN || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

export async function GET(request: Request): Promise<NextResponse> {
  const requestId = createRequestId()
  try {
    const origin = request.headers.get('origin') || request.headers.get('referer') || ''
    if (origin) verifyOrigin(AUTHORIZED_ORIGIN, origin)
    const result = await myDiscoveryAction()
    return NextResponse.json(result, {
      status: result.ok ? 200 : voteErrorHttpStatus(result.code),
    })
  } catch {
    return NextResponse.json(
      voteError('RETRYABLE', 'We could not load discovery right now. Please try again.', requestId),
      { status: 503 }
    )
  }
}
