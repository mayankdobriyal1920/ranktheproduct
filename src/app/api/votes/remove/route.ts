/**
 * API Route: Remove a vote on a product
 * 
 * DELETE /api/votes/:productId
 * 
 * Requirements from T04:
 * - Origin validation on state-changing HTTP handlers
 * - Require user authentication
 * - Enforce rate limits
 * - Verify identity and database status on each action
 * - Enforce ownership on object reads
 */

import { NextResponse } from 'next/server'
import { verifyOrigin } from '@/lib/server/auth-helpers'
import { rpcRemoveVote } from '@/lib/server/rpc-helpers'

const AUTHORIZED_ORIGIN = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

export async function DELETE(
  request: Request,
  context: { params: Promise<Record<string, string>> }
) {
  try {
    // 1. Verify origin on state-changing handler
    const origin = request.headers.get('origin') || request.headers.get('referer') || ''
    verifyOrigin(AUTHORIZED_ORIGIN, origin)

    // 2. Execute RPC with validation and rate limiting
    const params = await context.params
    const productId = params.productId
    if (!productId) {
      return NextResponse.json(
        { error: 'productId is required' },
        { status: 400 }
      )
    }
    const result = await rpcRemoveVote(productId)

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error: any) {
    if (error.message.includes('Unauthenticated')) {
      return NextResponse.json(
        { error: 'Authentication required. Please sign in.' },
        { status: 401 }
      )
    }

    if (error.message.includes('No vote found')) {
      return NextResponse.json(
        { error: 'You have not voted on this product' },
        { status: 404 }
      )
    }

    if (error.message.includes('rate limit')) {
      return NextResponse.json(
        { error: error.message },
        { status: 429 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to remove vote. Please try again.' },
      { status: 500 }
    )
  }
}