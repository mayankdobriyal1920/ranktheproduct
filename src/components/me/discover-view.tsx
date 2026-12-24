'use client'

/**
 * /me/discover · Published products the individual has yet to rate.
 * Hidden and unavailable records are excluded by SQL and by the
 * defensive pure filter so removed votes reappear immediately.
 */

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { PrivateNav } from './private-nav'
import { filterDiscoveryProducts, type DiscoveryItem } from '@/lib/domain/rating-interaction'

interface DiscoverViewProps {
  products: DiscoveryItem[]
}

export function DiscoverView({ products }: DiscoverViewProps): React.ReactElement {
  const [category, setCategory] = useState<string>('')
  const [search, setSearch] = useState<string>('')

  const categories = useMemo(
    () => Array.from(new Set(products.map((item) => item.category))).sort((a, b) => a.localeCompare(b)),
    [products]
  )

  const visible = useMemo(
    () => filterDiscoveryProducts(products, [], { category, search }),
    [products, category, search]
  )

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Discover unrated products</h1>
        <p className="text-sm text-muted">
          Published foods you have not rated yet. Only rate products you have tried.
        </p>
      </header>
      <PrivateNav />

      <div className="flex flex-wrap gap-3">
        <label className="text-xs text-muted">
          Search
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Product or brand"
            aria-label="Search unrated products"
            className="ml-1 rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
          />
        </label>
        <label className="text-xs text-muted">
          Category
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label="Filter unrated products by category"
            className="ml-1 rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
          >
            <option value="">All categories</option>
            {categories.map((entry) => (
              <option key={entry} value={entry}>{entry}</option>
            ))}
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-lg border border-border p-4 text-sm text-muted">
          <p>
            {products.length === 0
              ? 'You have rated every published product. Thank you for contributing to the community rankings.'
              : 'No unrated products match these filters.'}
          </p>
          <Link href="/me" className="mt-2 inline-block font-medium underline">
            Back to my ratings
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border" role="list" data-testid="discovery-list">
          {visible.map((item) => (
            <li key={item.product_id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div>
                <Link href={`/p/${item.product_id}`} className="font-medium text-foreground hover:underline">
                  {item.product_name}
                </Link>
                <p className="text-xs text-muted">
                  {item.brand_name} · {item.category} · {item.market}
                </p>
                <p className="text-xs text-muted">
                  {item.display_text} · {item.vote_count} {item.vote_count === 1 ? 'vote' : 'votes'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {item.global_rank && <span className="text-xs text-muted">#{item.global_rank}</span>}
                <Link
                  href={`/p/${item.product_id}/vote`}
                  className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
                >
                  Rate
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
