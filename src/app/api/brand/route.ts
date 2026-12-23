/**
 * API Route: Brand application submission
 * 
 * POST /api/brand
 * 
 * Body parameters (JSON):
 * - name: string (2-80 characters)
 * - normalized_name: string (normalized brand name)
 * - market: string (2-letter market code, e.g., 'global', 'in')
 * - logo_path?: string (optional logo path)
 * - proof_url: string (official HTTPS website or social page URL)
 * 
 * Requirements from T13:
 * - Exact brand lookup for existing claims
 * - New application for non-existent brands
 * - Competing submissions handled with conflict path
 * - Seven-day challenge expiry
 * - Normalized duplicate detection (case-fold, trim)
 * - 10 submissions per day per owner limit
 * - Proof URL validation (HTTPS only, text-only, no fetching)
 * - Copyable challenge code and expiry display
 * - Conflict resolution and resubmission paths
 */
import { NextResponse } from 'next/server'
import { rpcSubmitBrandApplication } from '@/lib/server/rpc-helpers'

export async function POST(request: Request) {
  try {
    // Parse request body
    let body: {
      name: string
      normalized_name: string
      market: string
      logo_path?: string
      proof_url: string
    }
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON body' },
        { status: 400 }
      )
    }

    // Validate required fields
    if (!body.name || !body.normalized_name || !body.market || !body.proof_url) {
      return NextResponse.json(
        { error: 'Missing required fields: name, normalized_name, market, proof_url' },
        { status: 400 }
      )
    }

    // Validate name length (2-80 characters per spec)
    if (body.name.length < 2 || body.name.length > 80) {
      return NextResponse.json(
        { error: 'Brand name must be between 2 and 80 characters' },
        { status: 400 }
      )
    }

    // Validate normalized name length
    if (body.normalized_name.length < 2 || body.normalized_name.length > 80) {
      return NextResponse.json(
        { error: 'Normalized brand name must be between 2 and 80 characters' },
        { status: 400 }
      )
    }

    // Call the RPC to submit the brand application
    const result = await rpcSubmitBrandApplication(
      {
        name: body.name,
        normalized_name: body.normalized_name,
        market: body.market,
        logo_path: body.logo_path,
        proof_url: body.proof_url,
      },
      crypto.randomUUID() // Generate a challenge code on the client side
    )

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error: any) {
    // Handle specific error types
    if (error.message.includes('already owns this brand')) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 } // Conflict - user already owns this brand
      )
    }

    if (error.message.includes('Daily submission limit exceeded')) {
      return NextResponse.json(
        { error: error.message },
        { status: 429 } // Too Many Requests
      )
    }

    if (error.message.includes('Invalid proof URL')) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      )
    }

    if (error.message.includes('already have a pending submission')) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 } // Conflict - already pending
      )
    }

    if (error.message.includes('Another applicant')) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 } // Conflict - competing submission
      )
    }

    if (error.message.includes('You already own this brand')) {
      return NextResponse.json(
        { error: error.message },
        { status: 409 }
      )
    }

    // Generic error
    return NextResponse.json(
      { error: 'Failed to submit brand application. Please try again.' },
      { status: 500 }
    )
  }
}