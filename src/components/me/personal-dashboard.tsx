'use client'

/**
 * /me · Private individual dashboard.
 *
 * Rating history with category filtering and the four required sorts,
 * category summary and taste profile derived from current personal votes,
 * unrate confirmation dialog, and links to favourites, discovery and account.
 */

import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ConfirmDialog } from '@/components/rating/confirm-dialog'
import { PrivateNav } from './private-nav'
import {
  HISTORY_SORT_LABELS,
  deriveTasteProfile,
  filterAndSortVotes,
  getVoteCategories,
  type HistorySort,
} from '@/lib/domain/rating-interaction'
import type { MyVoteHistoryItem, VoteMutationResult } from '@/lib/domain/votes'

interface PersonalDashboardProps {
  votes: MyVoteHistoryItem[]
  favouritesCount: number
  discoveryCount: number
}

export function PersonalDashboard({
  votes: initialVotes,
  favouritesCount,
  discoveryCount,
}: PersonalDashboardProps): React.ReactElement {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialCategory = searchParams.get('category') ?? ''
  const initialSortParam = searchParams.get('sort') as HistorySort | null
  const initialSort: HistorySort =
    initialSortParam && initialSortParam in HISTORY_SORT_LABELS ? initialSortParam : 'recent'

  const [votes, setVotes] = useState<MyVoteHistoryItem[]>(initialVotes)
  const [category, setCategory] = useState<string>(initialCategory)
  const [sort, setSort] = useState<HistorySort>(initialSort)
  const [removeTarget, setRemoveTarget] = useState<MyVoteHistoryItem | null>(null)
  const [pending, setPending] = useState<boolean>(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const categories = useMemo(() => getVoteCategories(votes), [votes])
  const profile = useMemo(() => deriveTasteProfile(votes), [votes])
  const visibleVotes = useMemo(
    () => filterAndSortVotes(votes, { category, sort }),
    [votes, category, sort]
  )

  const updateUrl = useCallback((nextCategory: string, nextSort: HistorySort): void => {
    const params = new URLSearchParams()
    if (nextCategory) params.set('category', nextCategory)
    if (nextSort !== 'recent') params.set('sort', nextSort)
    const query = params.toString()
    window.history.replaceState(null, '', query ? `/me?${query}` : '/me')
  }, [])

  const handleCategoryChange = (value: string): void => {
    setCategory(value)
    updateUrl(value, sort)
  }

  const handleSortChange = (value: HistorySort): void => {
    setSort(value)
    updateUrl(category, value)
  }

  const confirmRemoval = useCallback(async (): Promise<void> => {
    if (!removeTarget || pending) return
    setPending(true)
    setError(null)
    setNotice(null)
    try {
      const response = await fetch(`/api/votes/remove?productId=${encodeURIComponent(removeTarget.product_id)}`, {
        method: 'DELETE',
      })
      const body = (await response.json()) as VoteMutationResult
      if (!response.ok || !body.ok) {
        setError(body.ok ? 'We could not remove your rating right now. Please try again.' : body.message)
        return
      }
      setVotes((current) => current.filter((vote) => vote.product_id !== removeTarget.product_id))
      setNotice(body.message)
      setRemoveTarget(null)
      router.refresh()
    } catch {
      setError('You appear to be offline or the request failed. Your rating has not been changed.')
    } finally {
      setPending(false)
    }
  }, [removeTarget, pending, router])

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">My ratings</h1>
        <p className="text-sm text-muted">
          Private history, taste profile and discovery — visible only to you.
        </p>
      </header>
      <PrivateNav />

      <section aria-label="Personal counts" className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted">Ratings</p>
          <p className="text-xl font-semibold text-foreground" data-testid="history-count">{votes.length}</p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted">Favourites</p>
          <p className="text-xl font-semibold text-foreground">{favouritesCount}</p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted">Unrated to discover</p>
          <p className="text-xl font-semibold text-foreground">{discoveryCount}</p>
        </div>
      </section>

      <section aria-labelledby="taste-heading" className="rounded-lg border border-border p-4">
        <h2 id="taste-heading" className="text-lg font-semibold text-foreground">Your taste profile</h2>
        {profile.hasHistory ? (
          <>
            <p className="mt-1 text-sm text-muted" data-testid="taste-descriptor">
              {profile.descriptor} · average {profile.average?.toFixed(1)}/10 across {profile.totalRatings} ratings
              {profile.topCategory ? ` · most rated: ${profile.topCategory}` : ''}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted">
              <span>Lowest: {profile.lowest}/10</span>
              <span>Highest: {profile.highest}/10</span>
            </div>
          </>
        ) : (
          <div className="mt-2 space-y-2">
            <p className="text-sm text-muted" data-testid="empty-taste">{profile.emptyMessage}</p>
            <Link href="/me/discover" className="inline-block text-sm font-medium underline">
              Discover unrated products
            </Link>
          </div>
        )}
      </section>

      <section aria-labelledby="category-summary-heading" className="rounded-lg border border-border p-4">
        <h2 id="category-summary-heading" className="text-lg font-semibold text-foreground">Category summary</h2>
        {profile.categories.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Category summaries appear once you rate products.</p>
        ) : (
          <ul className="mt-3 space-y-2" role="list">
            {profile.categories.map((entry) => (
              <li key={entry.category} className="flex items-center justify-between text-sm">
                <span className="font-medium capitalize text-foreground">
                  {entry.category}
                  {entry.isTopCategory && <span className="ml-2 text-xs text-muted">Most rated</span>}
                </span>
                <span className="text-muted">
                  {entry.count} {entry.count === 1 ? 'rating' : 'ratings'} · avg {entry.average.toFixed(1)}/10
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="history-heading" className="text-lg font-semibold text-foreground">Rating history</h2>
          <div className="flex flex-wrap gap-2">
            <label className="text-xs text-muted">
              Category
              <select
                value={category}
                onChange={(event) => handleCategoryChange(event.target.value)}
                className="ml-1 rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
                aria-label="Filter rating history by category"
              >
                <option value="">All categories</option>
                {categories.map((entry) => (
                  <option key={entry} value={entry}>{entry}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted">
              Sort
              <select
                value={sort}
                onChange={(event) => handleSortChange(event.target.value as HistorySort)}
                className="ml-1 rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
                aria-label="Sort rating history"
              >
                {(Object.keys(HISTORY_SORT_LABELS) as HistorySort[]).map((key) => (
                  <option key={key} value={key}>{HISTORY_SORT_LABELS[key]}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div aria-live="polite">
          {notice && <p className="mb-2 rounded-md border border-border p-2 text-sm text-foreground">{notice}</p>}
          {error && <p role="alert" className="mb-2 rounded-md border border-border p-2 text-sm text-foreground">{error}</p>}
        </div>

        {votes.length === 0 ? (
          <div className="rounded-lg border border-border p-4 text-sm text-muted">
            <p>You have not rated any products yet.</p>
            <Link href="/me/discover" className="mt-2 inline-block font-medium underline">
              Find products to rate
            </Link>
          </div>
        ) : visibleVotes.length === 0 ? (
          <p className="rounded-lg border border-border p-4 text-sm text-muted">
            No ratings match this category. <button type="button" onClick={() => handleCategoryChange('')} className="underline">Clear filter</button>
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border" role="list" data-testid="history-list">
            {visibleVotes.map((vote) => (
              <li key={vote.product_id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/p/${vote.product_id}`} className="font-medium text-foreground hover:underline">
                    {vote.product_name}
                  </Link>
                  <p className="text-xs text-muted">
                    {vote.brand_name} · {vote.category} · {vote.market}
                    {vote.is_favourite && <span className="ml-2" aria-label="Favourite">★ Favourite</span>}
                  </p>
                  <p className="text-xs text-muted">
                    Updated {new Date(vote.updated_at).toLocaleDateString('en-GB')}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-foreground" data-testid={`vote-score-${vote.product_id}`}>
                    {vote.score}/10
                  </span>
                  <Link href={`/p/${vote.product_id}/vote`} className="text-xs underline">Rate again</Link>
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(vote)}
                    disabled={pending}
                    className="text-xs text-muted underline hover:text-foreground disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={removeTarget !== null}
        title="Remove this rating?"
        description={
          removeTarget
            ? `Remove your ${removeTarget.score}/10 rating for ${removeTarget.product_name}? Your favourites are not affected.`
            : ''
        }
        confirmLabel="Remove rating"
        pending={pending}
        onConfirm={() => { void confirmRemoval() }}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  )
}
