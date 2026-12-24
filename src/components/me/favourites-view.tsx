'use client'

/**
 * /me/favourites · Private persistent favourites.
 * Removing a favourite never affects the caller's rating or vote history.
 */

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { PrivateNav } from './private-nav'
import type { FavouriteItem } from '@/lib/domain/rating-interaction'

interface FavouritesViewProps {
  initialFavourites: FavouriteItem[]
}

export function FavouritesView({ initialFavourites }: FavouritesViewProps): React.ReactElement {
  const router = useRouter()
  const [favourites, setFavourites] = useState<FavouriteItem[]>(initialFavourites)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const removeFavourite = useCallback(async (productId: string): Promise<void> => {
    if (pendingId) return
    setPendingId(productId)
    setError(null)
    setNotice(null)
    try {
      const response = await fetch(`/api/favourites?productId=${encodeURIComponent(productId)}`, {
        method: 'DELETE',
      })
      const body = (await response.json()) as Record<string, unknown>
      if (!response.ok || body.ok !== true) {
        setError(typeof body.message === 'string' ? body.message : 'Could not remove this favourite. Please try again.')
        return
      }
      setFavourites((current) => current.filter((item) => item.product_id !== productId))
      setNotice('Removed from favourites. Your rating is unchanged.')
      router.refresh()
    } catch {
      setError('You appear to be offline. Your favourites have not been changed.')
    } finally {
      setPendingId(null)
    }
  }, [pendingId, router])

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">My favourites</h1>
        <p className="text-sm text-muted">
          Saved privately to your Google account across devices. Removing a favourite never removes a rating.
        </p>
      </header>
      <PrivateNav />

      <div aria-live="polite">
        {notice && <p className="mb-2 rounded-md border border-border p-2 text-sm text-foreground">{notice}</p>}
        {error && <p role="alert" className="mb-2 rounded-md border border-border p-2 text-sm text-foreground">{error}</p>}
      </div>

      {favourites.length === 0 ? (
        <div className="rounded-lg border border-border p-4 text-sm text-muted">
          <p>No favourites saved yet. Save a product from its rating panel to find it here on any device.</p>
          <Link href="/me/discover" className="mt-2 inline-block font-medium underline">
            Discover products
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border" role="list">
          {favourites.map((item) => (
            <li key={item.product_id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div>
                <Link href={`/p/${item.product_id}`} className="font-medium text-foreground hover:underline">
                  {item.product_name}
                </Link>
                <p className="text-xs text-muted">
                  {item.brand_name} · {item.category} · {item.market}
                </p>
                <p className="text-xs text-muted" data-testid={`favourite-score-${item.product_id}`}>
                  {item.score !== null ? `Your rating: ${item.score}/10` : 'Not rated yet'}
                  {item.global_rank ? ` · Global rank #${item.global_rank}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Link href={`/p/${item.product_id}/vote`} className="text-xs underline">Rate</Link>
                <button
                  type="button"
                  onClick={() => { void removeFavourite(item.product_id) }}
                  disabled={pendingId !== null}
                  aria-busy={pendingId === item.product_id}
                  className="text-xs text-muted underline hover:text-foreground disabled:opacity-50"
                >
                  {pendingId === item.product_id ? 'Removing…' : 'Remove favourite'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
