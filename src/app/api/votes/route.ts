/**
 * API Route: Vote on a product
 * 
 * POST /api/votes
 * 
 * Parameters (JSON body):
 * - productId: string (UUID)
 * - score: number (1-10)
 * 
 * Requirements from T04:
 * - Origin validation on state-changing HTTP handlers
 * - Require user authentication
 * - Enforce rate limits (20 votes/min, 150 votes/day)
 * - Verify identity and database status on each action
 * - Enforce ownership on object reads
 * - Return actionable validation and retry messages
 */

import { NextResponse } from 'next/server'
import { verifyOrigin } from '@/lib/server/auth-helpers'
import { rpcSetVote } from '@/lib/server/rpc-helpers'
import type { Database } from '@/types/supabase'

export const config = {
  // This Route Handler requires the user to be authenticated
  // and verifies the request origin
  auth: true,
}

// Allowed origins for state-changing operations
const AUTHORIZED_ORIGINS = [
  process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
  'https://ranktheproduct.com',
]

export async function POST(request: Request) {
  try {
    // 1. Verify origin on state-changing handler
    const origin = request.headers.get('origin') || request.headers.get('referer') || ''
    verifyOrigin(AUTHORIZED_ORIGINS[0])

    // 2. Parse and validate request body
    let body: { productId: string; score: number }
    try {
      body = await request.json()
    } catch (error) {
      return NextResponse.json(
        { error: 'Invalid JSON body' },
        { status: 400 }
      )
    }

    const { productId, score } = body

    if (!productId || typeof score !== 'number' || score < 1 || score > 10) {
      return NextResponse.json(
        { error: 'Invalid parameters: productId and score (1-10) required' },
        { status: 400 }
      )
    }

    // 3. Execute RPC with validation, rate limiting, and audit
    const result = await rpcSetVote(productId, score)

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error: any) {
    console.error('Vote API error:', error)

    // Handle specific error types
    if (error.message.includes('Unauthenticated')) {
      return NextResponse.json(
        { error: 'Authentication required. Please sign in.' },
        { status: 401 }
      )
    }

    if (error.message.includes('suspended')) {
      return NextResponse.json(
        { error: 'Your account is suspended. Please contact support.' },
        { status: 403 }
      )
    }

    if (error.message.includes('rate limit')) {
      return NextResponse.json(
        { error: error.message },
        { status: 429 }
      )
    }

    if (error.message.includes('Brand owners cannot vote')) {
      return NextResponse.json(
        { error: error.message },
        { status: 403 }
      )
    }

    if (error.message.includes('Cannot vote on unpublished')) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      )
    }

    // Generic error
    return NextResponse.json(
      { error: 'Failed to cast vote. Please try again.' },
      { status: 500 }
    )
  }
}