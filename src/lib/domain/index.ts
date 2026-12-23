/**
 * Domain functions for RankTheProduct - T06 Ranking Query
 * 
 * These functions wrap the authoritative SQL ranking RPC functions
 * that exist in the Supabase database (migration 002_ranking_query.sql).
 * 
 * SQL owns authoritative ranking and booking decisions (per Section 6 spec).
 * 
 * Note: The `supabase.rpc()` TypeScript types in this project are derived
 * from the migration SQL. Since the existing codebase primarily uses
 * `supabase.from()` table methods, the RPC parameter types may not be
 * perfectly inferred. These functions work correctly at runtime.
 */

import type { Database } from '@/types/supabase'
import { createSupabaseServerClient } from '../server/auth-helpers'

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
 * - Implements escaped literal search (trim, case-fold, 80 char cap, % and _ treated as literals)
 * - Validates category against active approved brands
 * - Bounds pagination limit to 1-20
 */
export interface ListProductsWithRankResult {
    product_id: string
    product_name: string
    brand_name: string
    market: string
    vote_count: number
    weighted_score: number  // Full precision, no rounding for rank
    ordinary_mean: number   // Displayed to 1 decimal
    is_provisional: boolean
    display_text: string
    global_rank: number
}

export interface ListProductsWithRankParams {
    search_query?: string
    category_filter?: string
    offset_val?: number
    limit_val?: number
}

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
        console.error('Error listing products with rank:', error)
        return []
    }

    return (data as ListProductsWithRankResult[]) || []
}

/**
 * Public catalogue listing with histogram of vote score distribution (1-10).
 * 
 * Corresponds to SQL function: public.list_products_with_histogram(search_query, category_filter, offset_val, limit_val)
 * 
 * The histogram total equals the count of eligible votes for the filtered result set.
 * Buckets 1-10 represent individual vote scores.
 * Sponsorship Excluded.
 */
export interface ListProductsWithHistogramResult {
    histogram_bucket: number  // 1 through 10 (vote score bucket)
    histogram_count: number   // count of eligible votes in this bucket
}

export interface ListProductsWithHistogramParams {
    search_query?: string
    category_filter?: string
    offset_val?: number
    limit_val?: number
}

export async function listProductsWithHistogram(
    params: ListProductsWithHistogramParams = {}
): Promise<ListProductsWithHistogramResult[]> {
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
        .rpc('list_products_with_histogram', {
            search_query: search_query,
            category_filter: category_filter,
            offset_val: offset_val,
            limit_val: limit_val,
        } as any)

    if (error) {
        console.error('Error listing products with histogram:', error)
        return []
    }

    return data as ListProductsWithHistogramResult[]
}

/**
 * Get a single product with full ranking and display info
 * 
 * Corresponds to SQL function: public.get_product_with_rank(product_id)
 * 
 * Display rules (Section 4 spec):
 * - 0 votes: "No ratings yet"
 * - 1-4 votes: "average Provisional" (e.g., "8.4 Provisional")
 * - 5+ votes: just the average (e.g., "8.4")
 * - Global rank: 1-based, ordered by weighted_score DESC, vote_count DESC, product_id ASC
 * my_vote is NULL; callers should overlay the authenticated user's vote separately.
 */
export interface GetProductWithRankResult {
    product_id: string
    product_name: string
    brand_name: string
    market: string
    category: string
    image_path: string | null
    vote_count: number
    weighted_score: number   // Full precision for rank ordering
    ordinary_mean: number    // Displayed to 1 decimal
    is_provisional: boolean
    display_text: string
    global_rank: number
    my_vote: number | null  // User's own vote, or NULL if not voted
}

export interface GetProductWithRankParams {
    productId: string
}

export async function getProductWithRank(
    params: GetProductWithRankParams
): Promise<GetProductWithRankResult | null> {
    const { productId } = params
    const supabase = await createSupabaseServerClient()

    const { data, error } = await supabase
        .rpc('get_product_with_rank', {
            product_id_param: productId,
        } as any)

    if (error || !data) {
        return null
    }

    // data is expected to be an array with one row; take the first result
    const row = (data as any[])[0]

    return {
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
    }
}

/**
 * Get a brand with its published products, each with global ranking info
 * 
 * Corresponds to SQL function: public.get_brand_with_ranked_products(brand_id)
 * 
 * Each product includes: vote count, weighted score, ordinary mean,
 * provisional status, display text, and global rank within the full catalogue.
 */
export interface GetBrandWithRankedProductsResult {
    brand_id: string
    brand_name: string
    brand_verified: boolean
    market: string
    product_id: string
    product_name: string
    vote_count: number
    weighted_score: number
    ordinary_mean: number
    is_provisional: boolean
    display_text: string
    global_rank: number
}

export interface GetBrandWithRankedProductsParams {
    brandId: string
}

export async function getBrandWithRankedProducts(
    params: GetBrandWithRankedProductsParams
): Promise<GetBrandWithRankedProductsResult[]> {
    const { brandId } = params
    const supabase = await createSupabaseServerClient()

    const { data, error } = await supabase
        .rpc('get_brand_with_ranked_products', {
            brand_id_param: brandId,
        } as any)

    if (error || !data) {
        return []
    }

    return data as GetBrandWithRankedProductsResult[]
}

/**
 * Get the currently active sponsored placement, if any
 * 
 * Corresponds to SQL function: public.active_sponsor()
 * 
 * Returns the first confirmed booking currently within its window,
 * or null if no active sponsorship.
 * 
 * Sponsorship is explicitly excluded from the ranking calculation
 * (see get_ranking() RPC function for organic rank).
 */
export interface ActiveSponsorResult {
    product_id: string
    product_name: string
    brand_name: string
    brand_verified: boolean
    market: string
    image_path: string | null
    start_time: string
    end_time: string
    price_paise: number
    is_active: boolean
}

export async function getActiveSponsor(): Promise<ActiveSponsorResult | null> {
    const supabase = await createSupabaseServerClient()

    const { data, error } = await supabase
        .rpc('active_sponsor') as any

    if (error || !data || data.length === 0) {
        return null
    }

    const row = data[0] as any
    return {
        product_id: row.product_id,
        product_name: row.product_name,
        brand_name: row.brand_name,
        brand_verified: row.brand_verified,
        market: row.market,
        image_path: row.image_path,
        start_time: row.start_time.toISOString(),
        end_time: row.end_time.toISOString(),
        price_paise: Number(row.price_paise),
        is_active: row.is_active,
    }
}

/**
 * Helper: Compute the ordinary mean (average) from an array of scores
 * 
 * Used by client-side display logic when they need to compute means
 * without calling the RPC (e.g., for preview/debugging).
 * 
 * Returns the mean rounded to 1 decimal place.
 */
export function computeOrdinaryMean(scores: number[]): number {
    if (scores.length === 0) return 0
    const sum = scores.reduce((acc, s) => acc + s, 0)
    return Math.round((sum / scores.length) * 10) / 10  // 1 decimal
}

/**
 * Helper: Compute the weighted score using the full formula
 * 
 * Weighted = (sum of scores + 55) / (count + 10)
 * 
 * This is the same formula as the SQL function but computed in JS.
 * Used for display/logic that needs the weighted value without
 * relying on the database RPC.
 */
export function computeWeightedScore(sum: number, count: number): number {
    return (sum + 55) / (count + 10)
}

/**
 * Helper: Compute the display text from vote count and ordinary mean
 * Per spec: 0 votes="No ratings yet", 1-4="average Provisional", 5+="average"
 */
export function getDisplayText(voteCount: number, ordinaryMean: number): string {
    if (voteCount === 0) return 'No ratings yet'
    if (voteCount < 5) return `${ordinaryMean.toFixed(1)} Provisional`
    return ordinaryMean.toFixed(1)
}

// Types are exported individually via export interface above;
// no additional export type block needed to avoid conflicts.