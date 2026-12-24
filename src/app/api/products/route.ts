/**
 * API Route: Catalogue product listing with search, category, pagination, histogram, and status filters
 * 
 * GET /api/products?search=&category=&status=&offset=&limit=
 * 
 * Requirements from T07/T16:
 * - Escaped literal search (trim, case-fold, 80 char cap, % and _ treated as literals)
 * - Category validation against active approved brands
 * - Bounded pagination (limit clamped to 1-20, offset clamped to 0+)
 * - Stable ID sorting (global ranking before filters)
 * - 1-10 histogram with counts summing to eligible vote count
 * - Sponsorship Excluded.
 * - Status filter: pending, approved, rejected, archived
 */
 
import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/server/auth-helpers'

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const search = url.searchParams.get('search') ?? ''
    const category = url.searchParams.get('category') ?? ''
    const status = url.searchParams.get('status') ?? ''
    const offset = parseInt(url.searchParams.get('offset') ?? '0', 10)
    const limit = parseInt(url.searchParams.get('limit') ?? '20', 10)

    // Validate and bound offset
    const offset_val = offset < 0 ? 0 : offset

    // Validate and bound limit to 1-20
    const limit_val = Math.min(Math.max(limit, 1), 20)

    const supabase = await createSupabaseServerClient()

    // --- Call list_products_with_status RPC with optional status filter ---
    // The SQL function handles: trim, case-fold, 80 char cap, % and _ escaping,
    // category validation, and bounded pagination internally.
    const { data: products, error: rpcError } = await supabase
      .rpc('list_products_with_status', {
        p_search_query: search,
        p_category_filter: category.trim(),
        p_status_filter: status || null,
        p_offset_val: offset_val,
        p_limit_val: limit_val,
      } as any)

    if (rpcError) {
      return NextResponse.json(
        { error: 'Failed to fetch products. Please try again.' },
        { status: 500 }
      )
    }

    // --- Get histogram data (without status filter for overall stats) ---
    const { data: histogram, error: histError } = await supabase
      .rpc('list_products_with_histogram', {
        search_query: search,
        category_filter: category.trim(),
        offset_val,
        limit_val,
      } as any)

    if (histError) {
      return NextResponse.json(
        { error: 'Failed to fetch histogram data. Please try again.' },
        { status: 500 }
      )
    }

    // --- Compute total eligible votes from histogram ---
    const histogramRows = histogram as Array<{ histogram_bucket: number; histogram_count: number }>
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
        status: string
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
  } catch {
    return NextResponse.json(
      { error: 'Internal server error. Please try again.' },
      { status: 500 }
    )
  }
}