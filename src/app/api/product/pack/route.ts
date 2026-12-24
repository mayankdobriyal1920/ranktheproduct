/**
 * API Route: Add product pack size
 * 
 * POST /api/product/pack
 * 
 * Body parameters (JSON):
 * - product_id: string (UUID)
 * - pack_size: string (e.g., "200g", "1kg")
 * - gtin?: string (optional GTIN as text)
 * 
 * Requirements from T16:
 * - Add pack size for existing product
 * - Same product ID reused for size-only changes
 * - Optional GTIN check digit validation
 * - Duplicate pack size detection
 */
 
import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/server/auth-helpers'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { product_id, pack_size, gtin } = body

    if (!product_id || !pack_size) {
      return NextResponse.json(
        { error: 'product_id and pack_size are required' },
        { status: 400 }
      )
    }

    const supabase = await createSupabaseServerClient()

    const { data, error } = await supabase.rpc('add_product_pack', {
      p_product_id: product_id,
      p_pack_size: pack_size,
      p_gtin: gtin,
    } as any)

    if (error) {
      return NextResponse.json(
        { error: 'Failed to add product pack. Please try again.' },
        { status: 500 }
      )
    }

    const result = data as Record<string, unknown>
    return NextResponse.json({
      success: true,
      ...result,
    })
  } catch {
    return NextResponse.json(
      { error: 'Internal server error. Please try again.' },
      { status: 500 }
    )
  }
}