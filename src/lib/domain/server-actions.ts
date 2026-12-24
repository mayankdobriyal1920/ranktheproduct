'use server'

/**
 * Server Actions for RankTheProduct - T06 Ranking Query
 * 
 * These functions wrap the authoritative SQL ranking RPC functions.
 * Marked with 'use server' so they can be called from Client Components
 * while still running server-side with access to next/headers.
 */

import { createSupabaseServerClient } from '../server/auth-helpers'

export interface ListProductsWithRankParams {
    search_query?: string
    category_filter?: string
    offset_val?: number
    limit_val?: number
}

export interface ListProductsWithRankResult {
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
}

/**
 * Public catalogue listing with global ranking
 * 
 * Corresponds to SQL function: public.list_products_with_rank(search_query, category_filter, offset_val, limit_val)
 * 
 * Ranking rules (Section 4 spec):
 * - Weighted = (sum of eligible scores + 55) / (eligible count + 10) without rounding
 * - Ordinary mean displayed to 1 decimal place
 * - 0 votes: "No ratings yet", 1-4 votes: "average Provisional", 5+ votes: average
 * - Global rank: ordered by weighted_score DESC, vote_count DESC, product_id ASC
 * - Ties broken by higher eligible count then ascending product ID
 * - Sponsorship excluded from calculation
 * - Only published products of visible (approved) brands and eligible voters
 * - Global ranks calculated BEFORE filters are applied
 */
export async function listProductsWithRank(
    params: ListProductsWithRankParams = {}
): Promise<ListProductsWithRankResult[]> {
    const {
        search_query = '',
        category_filter = '',
        offset_val = 0,
        limit_val = 20,
    } = params

    const supabase = await createSupabaseServerClient()

    // Use type assertion because project RPC types are derived from migrations
    // and may not perfectly infer complex record parameter types
    const { data, error } = await supabase
        .rpc('list_products_with_rank', {
            search_query: search_query,
            category_filter: category_filter,
            offset_val: offset_val,
            limit_val: limit_val,
        } as any)

    if (error) {
        return []
    }

    return (data as ListProductsWithRankResult[]) || []
}
