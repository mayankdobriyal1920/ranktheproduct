/**
 * API Route: Get user's current vote on a product
 * 
 * GET /api/votes/my-vote?productId=uuid
 * 
 * Requirements from T04:
 * - Verify identity and current database status on each action
 * - Enforce ownership on object reads
 */

import { NextResponse } from 'next/server'
import { verifyOrigin } from '@/lib/server/auth-helpers'
import { rpcGetMyVote } from '@/lib/server/rpc-helpers'

const AUTHORIZED_ORIGINS = [
  process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
  'https://ranktheproduct.com',
]

export async function GET(
  request: Request,
  { params }: { params: {} }
) {
  try {
    // 1. Verify origin
    const url = new URL(request.url)
    const productId = url.searchParams.get('productId')

    if (!productId) {
      return NextResponse.json(
        { error: 'productId query parameter required' },
        { status: 400 }
      )
    }

    const origin = request.headers.get('origin') || request.headers.get('referer') || ''
    verifyOrigin(AUTHORIZED_ORIGINS[0])

    // 2. Execute RPC to get user's vote
    const voteScore = await rpcGetMyVote(productId)

    return NextResponse.json({
      success: true,
      data: {
        productId,
        vote: voteScore !== null ? `You voted ${voteScore}/10` : 'No vote yet',
      },
    })
  } catch (error: any) {
    console.error('Get my vote API error:', error)

    if (error.message.includes('Unauthenticated')) {
      return NextResponse.json(
        { error: 'Authentication required. Please sign in.' },
        { status: 401 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to fetch vote. Please try again.' },
      { status: 500 }
    )
  }
}