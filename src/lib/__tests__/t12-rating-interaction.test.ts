/**
 * T12 · Rating interaction domain logic and validated server actions.
 * Database-level behaviour is verified separately by
 * tests/db/run-t12-db-tests.sh against real PostgreSQL.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  EMPTY_TASTE_MESSAGE,
  HISTORY_SORT_LABELS,
  SCORE_VALUES,
  VOTE_INTENT_STORAGE_KEY,
  createVoteIntent,
  deriveTasteProfile,
  deserializeVoteIntent,
  distributionTotal,
  filterAndSortVotes,
  filterDiscoveryProducts,
  getNextRovingScore,
  getScoreAriaLabel,
  getScoreLabel,
  getVoteCategories,
  groupCategorySummaries,
  isRecoverableVoteError,
  isSafeReturnPath,
  serializeVoteIntent,
  type DiscoveryItem,
} from '@/lib/domain/rating-interaction'
import type { MyVoteHistoryItem } from '@/lib/domain/votes'

const rpcMock = vi.fn()
const revalidatePathMock = vi.fn()

vi.mock('next/cache', (): { revalidatePath: (path: string) => void } => ({
  revalidatePath: (path: string): void => revalidatePathMock(path),
}))

vi.mock('@/lib/server/auth-helpers', (): { createSupabaseServerClient: () => Promise<{ rpc: (...args: unknown[]) => unknown }> } => ({
  createSupabaseServerClient: async (): Promise<{ rpc: (...args: unknown[]) => unknown }> => ({
    rpc: (...args: unknown[]): unknown => rpcMock(...args),
  }),
}))

import {
  myDiscoveryAction,
  myFavouritesAction,
  removeFavouriteAction,
  setFavouriteAction,
} from '@/lib/server/favourite-actions'

const PRODUCT_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const PRODUCT_2 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc'
const BRAND_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'

function vote(
  productId: string,
  score: number,
  category: string,
  updatedAt: string,
  name: string,
  isFavourite = false
): MyVoteHistoryItem {
  return {
    vote_id: `vote-${productId}`,
    product_id: productId,
    product_name: name,
    brand_id: BRAND_ID,
    brand_name: 'Example Foods',
    category,
    market: 'global',
    score,
    created_at: updatedAt,
    updated_at: updatedAt,
    is_favourite: isFavourite,
  }
}

const VOTES: MyVoteHistoryItem[] = [
  vote(PRODUCT_ID, 8, 'chocolates', '2026-12-20T10:00:00Z', 'Cocoa Crunch', true),
  vote(PRODUCT_2, 5, 'snacks', '2026-12-22T10:00:00Z', 'Salted Crisps'),
  vote('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd', 9, 'chocolates', '2026-12-24T10:00:00Z', 'Dark Bites'),
]

const DISCOVERY: DiscoveryItem[] = [
  {
    product_id: PRODUCT_ID,
    product_name: 'Cocoa Crunch',
    brand_id: BRAND_ID,
    brand_name: 'Example Foods',
    category: 'chocolates',
    market: 'global',
    vote_count: 3,
    weighted_score: 6.1,
    ordinary_mean: 7.3,
    is_provisional: true,
    display_text: '7.3 Provisional',
    global_rank: 2,
  },
  {
    product_id: PRODUCT_2,
    product_name: 'Hidden Biscuit',
    brand_id: BRAND_ID,
    brand_name: 'Example Foods',
    category: 'biscuits',
    market: 'global',
    vote_count: 0,
    weighted_score: 5.5,
    ordinary_mean: 0,
    is_provisional: true,
    display_text: 'No ratings yet',
    global_rank: 5,
  },
]

beforeEach(() => {
  rpcMock.mockReset()
  revalidatePathMock.mockReset()
})

describe('T12 · ten-number selector and keyboard navigation', () => {
  it('exposes ten scores with Disliked at 1 and Loved at 10', () => {
    expect(SCORE_VALUES).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(getScoreLabel(1)).toBe('Disliked')
    expect(getScoreLabel(10)).toBe('Loved')
    expect(getScoreAriaLabel(1)).toContain('Score 1 of 10')
    expect(getScoreAriaLabel(10)).toContain('Loved')
  })

  it('supports Arrow/Home/End roving navigation with wrap-around', () => {
    expect(getNextRovingScore(null, 'ArrowRight')).toBe(1)
    expect(getNextRovingScore(null, 'ArrowLeft')).toBe(10)
    expect(getNextRovingScore(1, 'ArrowRight')).toBe(2)
    expect(getNextRovingScore(10, 'ArrowRight')).toBe(1)
    expect(getNextRovingScore(10, 'ArrowLeft')).toBe(9)
    expect(getNextRovingScore(1, 'ArrowLeft')).toBe(10)
    expect(getNextRovingScore(4, 'ArrowUp')).toBe(5)
    expect(getNextRovingScore(4, 'ArrowDown')).toBe(3)
    expect(getNextRovingScore(7, 'Home')).toBe(1)
    expect(getNextRovingScore(7, 'End')).toBe(10)
    expect(getNextRovingScore(5, 'Enter')).toBeNull()
  })
})

describe('T12 · private history filtering, sorting and taste profile', () => {
  it('sorts by most recent, highest, lowest and product name', () => {
    expect(filterAndSortVotes(VOTES, { sort: 'recent' }).map((v) => v.product_id)).toEqual([
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd', PRODUCT_2, PRODUCT_ID,
    ])
    expect(filterAndSortVotes(VOTES, { sort: 'highest' }).map((v) => v.score)).toEqual([9, 8, 5])
    expect(filterAndSortVotes(VOTES, { sort: 'lowest' }).map((v) => v.score)).toEqual([5, 8, 9])
    expect(filterAndSortVotes(VOTES, { sort: 'name' }).map((v) => v.product_name)).toEqual([
      'Cocoa Crunch', 'Dark Bites', 'Salted Crisps',
    ])
    expect(Object.keys(HISTORY_SORT_LABELS)).toEqual(['recent', 'highest', 'lowest', 'name'])
  })

  it('filters by category without mutating the source array', () => {
    const filtered = filterAndSortVotes(VOTES, { category: 'chocolates', sort: 'name' })
    expect(filtered).toHaveLength(2)
    expect(getVoteCategories(VOTES)).toEqual(['chocolates', 'snacks'])
    expect(VOTES).toHaveLength(3)
  })

  it('derives category summaries and a taste profile from current ratings', () => {
    const summaries = groupCategorySummaries(VOTES)
    expect(summaries).toHaveLength(2)
    expect(summaries[0]).toMatchObject({ category: 'chocolates', count: 2, average: 8.5, highest: 9, lowest: 8, isTopCategory: true })
    expect(summaries[1]).toMatchObject({ category: 'snacks', count: 1, average: 5 })

    const profile = deriveTasteProfile(VOTES)
    expect(profile.hasHistory).toBe(true)
    expect(profile.totalRatings).toBe(3)
    expect(profile.average).toBe(7.3)
    expect(profile.topCategory).toBe('chocolates')
    expect(profile.descriptor).toBe('Balanced')
    expect(profile.distribution[4]).toBe(1)
    expect(profile.distribution[7]).toBe(1)
    expect(profile.distribution[8]).toBe(1)
  })

  it('handles an empty history honestly', () => {
    const profile = deriveTasteProfile([])
    expect(profile.hasHistory).toBe(false)
    expect(profile.average).toBeNull()
    expect(profile.topCategory).toBeNull()
    expect(profile.emptyMessage).toBe(EMPTY_TASTE_MESSAGE)
    expect(profile.categories).toEqual([])
    expect(profile.distribution.every((count) => count === 0)).toBe(true)
  })
})

describe('T12 · discovery filtering and vote intent recovery', () => {
  it('excludes already voted products and hidden/non-matching rows', () => {
    const unrated = filterDiscoveryProducts(DISCOVERY, [PRODUCT_ID])
    expect(unrated.map((item) => item.product_id)).toEqual([PRODUCT_2])
    expect(filterDiscoveryProducts(DISCOVERY, [], { category: 'chocolates' })).toHaveLength(1)
    expect(filterDiscoveryProducts(DISCOVERY, [], { search: 'nonexistent' })).toHaveLength(0)
    expect(distributionTotal([{ score: 1, count: 2 }, { score: 10, count: 3 }])).toBe(5)
  })

  it('preserves intent for 15 minutes and rejects external return paths', () => {
    const intent = createVoteIntent({
      productId: PRODUCT_ID,
      score: 7,
      tried: true,
      action: 'save',
      returnPath: `/p/${PRODUCT_ID}/vote`,
    })
    expect(deserializeVoteIntent(serializeVoteIntent(intent), intent.createdAt + 14 * 60_000)).toEqual(intent)
    expect(deserializeVoteIntent(serializeVoteIntent(intent), intent.createdAt + 16 * 60_000)).toBeNull()
    expect(deserializeVoteIntent('not-json')).toBeNull()
    expect(isSafeReturnPath('/me')).toBe(true)
    expect(isSafeReturnPath('//evil.example')).toBe(false)
    expect(isSafeReturnPath('https://evil.example')).toBe(false)
    expect(VOTE_INTENT_STORAGE_KEY).toBe('rtp_pending_vote_intent')
  })

  it('classifies recoverable errors and keeps selection intent', () => {
    expect(isRecoverableVoteError('RETRYABLE')).toBe(true)
    expect(isRecoverableVoteError('RATE_LIMITED')).toBe(true)
    expect(isRecoverableVoteError('VOTING_DISABLED')).toBe(true)
    expect(isRecoverableVoteError('FORBIDDEN')).toBe(false)
  })
})

describe('T12 · favourite and discovery server actions', () => {
  it('adds and removes favourites via set_favourite without touching votes', async () => {
    rpcMock.mockResolvedValue({
      data: { ok: true, status: 'added', product_id: PRODUCT_ID, is_favourite: true, message: 'Saved to your favourites.', request_id: 'req-fav' },
      error: null,
    })
    const added = await setFavouriteAction({ productId: PRODUCT_ID, favourite: true })
    expect(rpcMock).toHaveBeenCalledWith('set_favourite', { p_product: PRODUCT_ID, p_favourite: true })
    expect(added.ok && added.status).toBe('added')
    expect(revalidatePathMock).toHaveBeenCalledWith('/me/favourites')

    rpcMock.mockResolvedValue({
      data: { ok: true, status: 'removed', product_id: PRODUCT_ID, is_favourite: false, message: 'Removed from your favourites. Your rating is unchanged.', request_id: 'req-fav2' },
      error: null,
    })
    const removed = await removeFavouriteAction(PRODUCT_ID)
    expect(rpcMock).toHaveBeenCalledWith('set_favourite', { p_product: PRODUCT_ID, p_favourite: false })
    expect(removed.ok && removed.status).toBe('removed')
    expect(rpcMock).not.toHaveBeenCalledWith('set_vote', expect.anything())
  })

  it('returns private favourites and discovery lists', async () => {
    const fav = { product_id: PRODUCT_ID, product_name: 'Cocoa Crunch', score: 8, is_favourite: true }
    rpcMock.mockResolvedValueOnce({ data: { ok: true, favourites: [fav], count: 1, request_id: 'req-1' }, error: null })
    const favourites = await myFavouritesAction()
    expect(rpcMock).toHaveBeenCalledWith('my_favourites')
    expect(favourites.ok && favourites.favourites[0]).toEqual(fav)

    rpcMock.mockResolvedValueOnce({ data: { ok: true, products: DISCOVERY, count: 2, request_id: 'req-2' }, error: null })
    const discovery = await myDiscoveryAction()
    expect(rpcMock).toHaveBeenCalledWith('my_discovery')
    expect(discovery.ok && discovery.products).toHaveLength(2)
  })

  it('rejects invalid input and maps FORBIDDEN / LOGIN_REQUIRED safely', async () => {
    const invalid = await setFavouriteAction({ productId: 'bad', favourite: true })
    expect(invalid.ok).toBe(false)
    expect(rpcMock).not.toHaveBeenCalled()

    rpcMock.mockResolvedValueOnce({
      data: { ok: false, code: 'FORBIDDEN', message: 'Only individual accounts have personal ratings and favourites.' },
      error: null,
    })
    const forbidden = await myDiscoveryAction()
    expect(!forbidden.ok && forbidden.code).toBe('FORBIDDEN')

    rpcMock.mockResolvedValueOnce({
      data: { ok: false, code: 'LOGIN_REQUIRED', message: 'Please sign in with Google to continue.' },
      error: null,
    })
    const guest = await myFavouritesAction()
    expect(!guest.ok && guest.code).toBe('LOGIN_REQUIRED')
  })
})
