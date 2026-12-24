import { createSupabaseServerClient } from './auth-helpers'

export const categories = [
  'Snacks',
  'Chocolates',
  'Noodles',
  'Drinks',
  'Biscuits',
]
export interface Product {
  product_id: string
  product_name: string
  brand_id: string
  brand_name: string
  category: string
  market: string
  image_path: string | null
  vote_count: number
  ordinary_mean: number | null
  weighted_score: number
  global_rank: number | null
  histogram: number[]
  total: number
}
export interface Query {
  q: string
  category: string
  sort: string
  offset: number
  limit: number
}

export function parseQuery(params: URLSearchParams): Query | null {
  if (params.has('status') && params.get('status') !== 'approved') return null
  const category = params.get('category')?.trim().toLowerCase() || ''
  const sort = params.get('sort') || 'weighted'
  const offset = Number(params.get('offset') ?? 0)
  const limit = Number(params.get('limit') ?? 20)
  if (
    (category && !categories.some((c) => c.toLowerCase() === category)) ||
    !['weighted', 'votes'].includes(sort) ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 2147483647 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 20
  )
    return null
  const q = (params.get('q') ?? params.get('search') ?? '').trim().slice(0, 80)
  return { q, category, sort, offset, limit }
}

export async function catalogue(
  query: Query,
  id?: string,
): Promise<Product[] | null> {
  try {
    const client = await createSupabaseServerClient()
    const { data, error } = await client
      .rpc('catalogue_page', {
        search_query: query.q,
        category_filter: query.category,
        sort_by: query.sort,
        offset_val: query.offset,
        limit_val: query.limit,
        item_id: id ?? null,
      } as never)
      .abortSignal(AbortSignal.timeout(8000))
    if (error || !Array.isArray(data)) {
      // eslint-disable-next-line no-console
      console.error('catalogue_page failed', error?.code || 'invalid response')
      return null
    }
    return (data as Product[]).map((p) => ({
      ...p,
      ordinary_mean: p.ordinary_mean == null ? null : Number(p.ordinary_mean),
      weighted_score: Number(p.weighted_score),
    }))
  } catch {
    // eslint-disable-next-line no-console
    console.error(
      'Catalogue unavailable. Check Supabase URL, publishable key and connectivity.',
    )
    return null
  }
}
