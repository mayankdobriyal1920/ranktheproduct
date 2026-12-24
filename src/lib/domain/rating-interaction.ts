/**
 * Pure domain logic for T12 · Rating interaction.
 *
 * Shared by the voting panel, personal dashboard, favourites and discovery
 * views and their unit tests. No server-only or browser-only imports here.
 */

import type {
  MyVoteHistoryItem,
  VoteDistributionBucket,
  VoteErrorCode,
} from './votes'

export const VOTE_INTENT_TTL_MS = 15 * 60 * 1000
export const VOTE_INTENT_STORAGE_KEY = 'rtp_pending_vote_intent'

export type PersonalAccountType = 'guest' | 'individual' | 'brand' | 'operator'
export type HistorySort = 'recent' | 'highest' | 'lowest' | 'name'
export type VoteActionIntent = 'save' | 'update' | 'remove'

export const SCORE_LABELS: Readonly<Record<number, string>> = {
  1: 'Disliked',
  2: 'Very poor',
  3: 'Poor',
  4: 'Below average',
  5: 'Average',
  6: 'Good',
  7: 'Very good',
  8: 'Great',
  9: 'Excellent',
  10: 'Loved',
}

export const SCORE_VALUES: readonly number[] = Object.freeze(
  Array.from({ length: 10 }, (_, index) => index + 1)
)

export function getScoreLabel(score: number): string {
  return SCORE_LABELS[score] ?? 'Unrated'
}

export function getScoreAriaLabel(score: number): string {
  return `Score ${score} of 10, ${getScoreLabel(score)}`
}

/**
 * Roving tabindex helper for the ten-number radiogroup.
 * Arrow keys move one score with wrap-around; Home/End jump to 1/10.
 * Returns null for keys the group does not handle.
 */
export function getNextRovingScore(current: number | null, key: string): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return current === null ? 1 : current >= 10 ? 1 : current + 1
    case 'ArrowLeft':
    case 'ArrowDown':
      return current === null ? 10 : current <= 1 ? 10 : current - 1
    case 'Home':
      return 1
    case 'End':
      return 10
    default:
      return null
  }
}

export interface FavouriteItem {
  product_id: string
  product_name: string
  brand_id: string
  brand_name: string
  category: string
  market: string
  score: number | null
  created_at: string
  voted_at: string | null
  is_favourite: true
  vote_count: number
  display_text: string
  global_rank: number
}

export interface DiscoveryItem {
  product_id: string
  product_name: string
  brand_id: string
  brand_name: string
  category: string
  market: string
  vote_count: number
  weighted_score: number
  ordinary_mean: number
  is_provisional: boolean
  display_text: string
  global_rank: number
}

export interface ProductRatingDetails {
  ok: true
  product_id: string
  brand_id: string
  product_name: string
  brand_name: string
  category: string
  market: string
  vote_count: number
  weighted_score: number
  ordinary_mean: number
  is_provisional: boolean
  display_text: string
  global_rank: number
  distribution: VoteDistributionBucket[]
  my_vote: number | null
  is_favourite: boolean
  voting_enabled: boolean
  request_id: string
}

export interface CategorySummary {
  category: string
  count: number
  average: number
  highest: number
  lowest: number
  isTopCategory: boolean
}

export interface TasteProfile {
  hasHistory: boolean
  totalRatings: number
  average: number | null
  highest: number | null
  lowest: number | null
  distribution: number[]
  topCategory: string | null
  categories: CategorySummary[]
  descriptor: string
  emptyMessage: string
}

export const EMPTY_TASTE_MESSAGE =
  'Your taste profile appears once you rate products you have tried. Visit Discover to find published foods you have not rated yet.'

export const HISTORY_SORT_LABELS: Readonly<Record<HistorySort, string>> = {
  recent: 'Most recent',
  highest: 'Highest personal rating',
  lowest: 'Lowest personal rating',
  name: 'Product name',
}

function timestamp(value: string): number {
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10
}

/** Filter personal history by category and apply the four specified sorts. */
export function filterAndSortVotes(
  votes: readonly MyVoteHistoryItem[],
  options: { category?: string; sort?: HistorySort } = {}
): MyVoteHistoryItem[] {
  const category = (options.category ?? '').trim().toLowerCase()
  const sort: HistorySort = options.sort ?? 'recent'

  const filtered = category
    ? votes.filter((vote) => vote.category.toLowerCase() === category)
    : [...votes]

  return filtered.sort((a, b) => {
    switch (sort) {
      case 'highest':
        return (
          b.score - a.score ||
          timestamp(b.updated_at) - timestamp(a.updated_at) ||
          a.product_name.localeCompare(b.product_name) ||
          a.product_id.localeCompare(b.product_id)
        )
      case 'lowest':
        return (
          a.score - b.score ||
          timestamp(b.updated_at) - timestamp(a.updated_at) ||
          a.product_name.localeCompare(b.product_name) ||
          a.product_id.localeCompare(b.product_id)
        )
      case 'name':
        return (
          a.product_name.localeCompare(b.product_name) ||
          a.category.localeCompare(b.category) ||
          a.product_id.localeCompare(b.product_id)
        )
      case 'recent':
      default:
        return (
          timestamp(b.updated_at) - timestamp(a.updated_at) ||
          a.product_name.localeCompare(b.product_name) ||
          a.product_id.localeCompare(b.product_id)
        )
    }
  })
}

export function getVoteCategories(votes: readonly MyVoteHistoryItem[]): string[] {
  return Array.from(new Set(votes.map((vote) => vote.category))).sort((a, b) =>
    a.localeCompare(b)
  )
}

/** Private per-category summary derived only from the caller's current ratings. */
export function groupCategorySummaries(
  votes: readonly MyVoteHistoryItem[]
): CategorySummary[] {
  const groups = new Map<string, MyVoteHistoryItem[]>()
  for (const vote of votes) {
    const existing = groups.get(vote.category)
    if (existing) existing.push(vote)
    else groups.set(vote.category, [vote])
  }

  const summaries = Array.from(groups.entries()).map(([category, items]) => ({
    category,
    count: items.length,
    average: roundOne(items.reduce((sum, item) => sum + item.score, 0) / items.length),
    highest: Math.max(...items.map((item) => item.score)),
    lowest: Math.min(...items.map((item) => item.score)),
    isTopCategory: false,
  }))

  summaries.sort((a, b) => b.count - a.count || b.average - a.average || a.category.localeCompare(b.category))
  const topCategory = summaries[0]
  if (topCategory) topCategory.isTopCategory = true
  return summaries
}

/** Derive an honest taste profile from personal votes; handles empty history. */
export function deriveTasteProfile(votes: readonly MyVoteHistoryItem[]): TasteProfile {
  const categories = groupCategorySummaries(votes)
  const distribution = SCORE_VALUES.map(
    (score) => votes.filter((vote) => vote.score === score).length
  )

  if (votes.length === 0) {
    return {
      hasHistory: false,
      totalRatings: 0,
      average: null,
      highest: null,
      lowest: null,
      distribution,
      topCategory: null,
      categories,
      descriptor: 'No taste profile yet',
      emptyMessage: EMPTY_TASTE_MESSAGE,
    }
  }

  const scores = votes.map((vote) => vote.score)
  const average = roundOne(scores.reduce((sum, score) => sum + score, 0) / scores.length)
  const lowest = Math.min(...scores)
  const highest = Math.max(...scores)

  const descriptor =
    average >= 8.5
      ? 'Enthusiastic'
      : average >= 6.5
        ? 'Balanced'
        : average >= 4.5
          ? 'Selective'
          : 'Critical'

  return {
    hasHistory: true,
    totalRatings: votes.length,
    average,
    highest,
    lowest,
    distribution,
    topCategory: categories[0]?.category ?? null,
    categories,
    descriptor,
    emptyMessage: EMPTY_TASTE_MESSAGE,
  }
}

/**
 * Defensive client-side filter for discovery. SQL already restricts to
 * published approved products; this guarantees removed votes reappear and
 * hidden/unavailable rows never render even from stale cached payloads.
 */
export function filterDiscoveryProducts(
  products: readonly DiscoveryItem[],
  votedProductIds: readonly string[],
  options: { category?: string; search?: string } = {}
): DiscoveryItem[] {
  const voted = new Set(votedProductIds)
  const category = (options.category ?? '').trim().toLowerCase()
  const search = (options.search ?? '').trim().toLowerCase()

  return products
    .filter((product) => !voted.has(product.product_id))
    .filter((product) => !category || product.category.toLowerCase() === category)
    .filter(
      (product) =>
        !search ||
        product.product_name.toLowerCase().includes(search) ||
        product.brand_name.toLowerCase().includes(search)
    )
    .sort(
      (a, b) =>
        a.global_rank - b.global_rank ||
        a.product_name.localeCompare(b.product_name) ||
        a.product_id.localeCompare(b.product_id)
    )
}

/** Recoverable errors keep the user's score and tried selection intact. */
export function isRecoverableVoteError(code: VoteErrorCode): boolean {
  return code === 'RETRYABLE' || code === 'RATE_LIMITED' || code === 'VOTING_DISABLED'
}

export interface VoteIntent {
  productId: string
  score: number | null
  tried: boolean
  action: VoteActionIntent
  createdAt: number
  returnPath: string
}

export function isSafeReturnPath(path: string): boolean {
  return (
    path.startsWith('/') &&
    !path.startsWith('//') &&
    !path.includes('://') &&
    !path.includes('\\')
  )
}

export function createVoteIntent(input: Omit<VoteIntent, 'createdAt'>): VoteIntent {
  return { ...input, createdAt: Date.now() }
}

export function isVoteIntentValid(intent: unknown, now: number = Date.now()): intent is VoteIntent {
  if (!intent || typeof intent !== 'object') return false
  const candidate = intent as Partial<VoteIntent>
  if (typeof candidate.createdAt !== 'number' || now - candidate.createdAt > VOTE_INTENT_TTL_MS) {
    return false
  }
  if (now - candidate.createdAt < -60_000) return false
  if (typeof candidate.productId !== 'string' || !candidate.productId) return false
  if (candidate.action !== 'save' && candidate.action !== 'update' && candidate.action !== 'remove') {
    return false
  }
  if (typeof candidate.tried !== 'boolean') return false
  if (candidate.score !== null && (typeof candidate.score !== 'number' || !Number.isInteger(candidate.score) || candidate.score < 1 || candidate.score > 10)) {
    return false
  }
  if (typeof candidate.returnPath !== 'string' || !isSafeReturnPath(candidate.returnPath)) {
    return false
  }
  return true
}

export function serializeVoteIntent(intent: VoteIntent): string {
  return JSON.stringify(intent)
}

export function deserializeVoteIntent(
  raw: string | null,
  now: number = Date.now()
): VoteIntent | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return isVoteIntentValid(parsed, now) ? parsed : null
  } catch {
    return null
  }
}

/** Sum of histogram bins; used to verify authoritative refresh displays. */
export function distributionTotal(buckets: readonly VoteDistributionBucket[]): number {
  return buckets.reduce((sum, bucket) => sum + bucket.count, 0)
}
