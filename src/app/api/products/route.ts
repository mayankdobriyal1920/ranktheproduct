/**
 * API Route: Catalogue product listing with search, category, pagination, and histogram
 * 
 * GET /api/products?search=&category=&offset=&limit=
 * 
 * Requirements from T07:
 * - Escaped literal search (trim, case-fold, 80 char cap, % and _ treated as literals)
 * - Category validation against active approved brands
 * - Bounded pagination (limit clamped to 1-20, offset clamped to 0+)
 * - Stable ID sorting (global ranking before filters)
 * - 1-10 histogram with counts summing to eligible vote count
 * - Share typed server queries across Server Components and API routes
 */

import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/server/auth-helpers'
import type { Database } from '@/types/supabase'

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const search = url.searchParams.get('search') ?? ''
    const category = url.searchParams.get('category') ?? ''
    const offset = parseInt(url.searchParams.get('offset') ?? '0', 10)
    const limit = parseInt(url.searchParams.get('limit') ?? '20', 10)

    // Validate and bound offset
    const offset_val = offset < 0 ? 0 : offset

    // Validate and bound limit to 1-20
    const limit_val = Math.min(Math.max(limit, 1), 20)

    const supabase = await createSupabaseServerClient()

    // --- Call list_products_with_rank RPC ---
    // The SQL function handles: trim, case-fold, 80 char cap, % and _ escaping,
    // category validation, and bounded pagination internally.
    const { data: products, error: rpcError } = await supabase
      .rpc('list_products_with_rank', {
        search_query: search,
        category_filter: category.trim(),
        offset_val,
        limit_val,
      } as any)

    if (rpcError) {
      console.error('Error listing products with rank:', rpcError)
      return NextResponse.json(
        { error: 'Failed to fetch products. Please try again.' },
        { status: 500 }
      )
    }

    // --- Get histogram data ---
    const { data: histogram, error: histError } = await supabase
      .rpc('list_products_with_histogram', {
        search_query: search,
        category_filter: category.trim(),
        offset_val,
        limit_val,
      } as any)

    if (histError) {
      console.error('Error fetching histogram:', histError)
      return NextResponse.json(
        { error: 'Failed to fetch histogram data. Please try again.' },
        { status: 500 }
      )
    }

    // --- Compute total eligible votes from histogram ---
    const histogramRows = histogram as Array<{ histogram_count: number }>
    const totalEligibleVotes = histogramRows.reduce(
      (sum, row) => sum + (row.histogram_count ?? 0), 0
    )

    const result = {
      products: products as Array<{
        product_id: string
        product_name: string
        brand_name: string
        market: string
        vote_count: number
        weighted_score: number
        ordinary_mean: number
        is_provisional: boolean
        display_text: string
        global_rank: number
      }>,
      histogram: histogramRows.map(row => ({
        histogram_bucket: row.histogram_bucket,
        histogram_count: row.histogram_count,
      })),
      total_eligible_votes: totalEligibleVotes,
      limit: limit_val,
      offset: offset_val,
    }

    return NextResponse.json(result)
  } catch (error: any) {
    console.error('Unexpected error in /api/products:', error)
    return NextResponse.json(
      { error: 'Internal server error. Please try again.' },
      { status: 500 }
    )
  }
}

/**
 * GET /api/products?productId=uuid
 * Retrieve a single product with full details and metadata
 * 
 * This endpoint can be used by Server Components or client-side navigation
 * to fetch a single product's details including ranking and vote info.
 */
export async function GET_productById(productId: string) {
  const supabase = await createSupabaseServerClient()

  const { data: product, error: rpcError } = await supabase
    .rpc('get_product_with_rank', {
      product_id_param: productId,
    } as any)

  if (rpcError || !product || product.length === 0) {
    return NextResponse.json(
      { error: 'Product not found' },
      { status: 404 }
    )
  }

  // data is expected to be an array with one row; take the first result
  const row = product[0] as any

  return NextResponse.json({
    product_id: row.product_id,
    product_name: row.product_name,
    brand_name: row.brand_name,
    market: row.market,
    category: row.category,
    image_path: row.image_path,
    vote_count: row.vote_count,
    weighted_score: Number(row.weighted_score),
    ordinary_mean: Number(row.ordinary_mean),
    is_provisional: row.is_provisional,
    display_text: row.display_text,
    global_rank: Number(row.global_rank),
    my_vote: row.my_vote !== null ? Number(row.my_vote) : null,
  })
}