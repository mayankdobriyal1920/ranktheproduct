/**
 * API Route: private favourites for the caller.
 *
 * GET    /api/favourites                  -> caller's favourites
 * POST   /api/favourites { productId, favourite? } -> add/remove favourite
 * DELETE /api/favourites?productId=UUID   -> remove favourite (never affects votes)
 */

import { NextResponse } from 'next/server'
import { verifyOrigin } from '@/lib/server/auth-helpers'
import { myFavouritesAction, removeFavouriteAction, setFavouriteAction } from '@/lib/server/favourite-actions'
import { createRequestId, voteError, voteErrorHttpStatus } from '@/lib/domain/votes'

const AUTHORIZED_ORIGIN = process.env.APP_ORIGIN || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

function statusFor(result: { ok: boolean; code: string }): number {
  return result.ok ? 200 : voteErrorHttpStatus(result.code as never)
}

export async function GET(request: Request): Promise<NextResponse> {
  const requestId = createRequestId()
  try {
    const origin = request.headers.get('origin') || request.headers.get('referer') || ''
    if (origin) verifyOrigin(AUTHORIZED_ORIGIN, origin)
    const result = await myFavouritesAction()
    return NextResponse.json(result, { status: statusFor(result) })
  } catch {
    return NextResponse.json(
      voteError('RETRYABLE', 'We could not load your favourites right now. Please try again.', requestId),
      { status: 503 }
    )
  }
}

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
        voteError('INVALID_INPUT', 'Send a valid JSON body with a productId.', requestId),
        { status: 400 }
      )
    }
    const result = await setFavouriteAction(body)
    return NextResponse.json(result, { status: statusFor(result) })
  } catch {
    return NextResponse.json(
      voteError('RETRYABLE', 'We could not save your favourite right now. Please try again.', requestId),
      { status: 503 }
    )
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const requestId = createRequestId()
  try {
    const origin = request.headers.get('origin') || request.headers.get('referer') || ''
    verifyOrigin(AUTHORIZED_ORIGIN, origin)
    const url = new URL(request.url)
    let productId = url.searchParams.get('productId')
    if (!productId) {
      try {
        const body = (await request.json()) as { productId?: string }
        productId = body?.productId ?? null
      } catch {
        productId = null
      }
    }
    const result = await removeFavouriteAction({ productId })
    return NextResponse.json(result, { status: statusFor(result) })
  } catch {
    return NextResponse.json(
      voteError('RETRYABLE', 'We could not remove your favourite right now. Please try again.', requestId),
      { status: 503 }
    )
  }
}
