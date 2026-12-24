/**
 * API Route: Brand metrics with 7/30/90-day aggregate trends
 * 
 * GET /api/brand/metrics?brand_id=
 * 
 * Requirements from T16:
 * - 7-day, 30-day, 90-day vote trends
 * - Mean score for each time window
 * - Only approved products and eligible votes
 * - Operator/brand owner access
 */
 
import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/server/auth-helpers'

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const brandId = url.searchParams.get('brand_id') ?? ''

    if (!brandId) {
      return NextResponse.json(
        { error: 'brand_id parameter is required' },
        { status: 400 }
      )
    }

    const supabase = await createSupabaseServerClient()

    const { data, error } = await supabase.rpc('get_brand_metrics', {
      p_brand_id: brandId,
    } as any)

    if (error) {
      return NextResponse.json(
        { error: 'Failed to fetch brand metrics. Please try again.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      data,
    })
  } catch {
    return NextResponse.json(
      { error: 'Internal server error. Please try again.' },
      { status: 500 }
    )
  }
}