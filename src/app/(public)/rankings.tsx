'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { Product, Query } from '@/lib/server/catalogue'
import styles from './rankings.module.css'

const sections = [
  'All foods',
  'Snacks',
  'Chocolates',
  'Noodles',
  'Drinks',
  'Biscuits',
]
const icons = ['⊞', '🍿', '🍫', '🍜', '🥤', '🍪']

function url(q: Query): string {
  const p = new URLSearchParams()
  if (q.q) p.set('q', q.q)
  if (q.category) p.set('category', q.category)
  if (q.sort !== 'weighted') p.set('sort', q.sort)
  return p.size ? '/?' + p : '/'
}

export default function Rankings({
  initial,
  query,
  member,
  imageBase,
}: {
  initial: Product[] | null
  query: Query
  member: boolean
  imageBase: string
}): React.ReactElement {
  const [filter, setFilter] = useState(query)
  const [input, setInput] = useState(query.q)
  const [items, setItems] = useState(initial ?? [])
  const [failed, setFailed] = useState(initial === null)
  const [loading, setLoading] = useState(false)
  const [more, setMore] = useState((initial?.[0]?.total ?? 0) > 20)
  const request = useRef<AbortController | null>(null)
  const next = useRef(20)
  const button = useRef<HTMLButtonElement>(null)

  async function load(params: Query, offset = 0): Promise<void> {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setFailed(false)
    setLoading(true)
    if (!offset) {
      setItems([])
      setMore(false)
      setFilter(params)
    }
    try {
      const search = new URLSearchParams({
        q: params.q,
        category: params.category,
        sort: params.sort,
        offset: String(offset),
      })
      const result = await fetch('/api/products?' + search, {
        signal: controller.signal,
      })
      if (!result.ok) throw new Error()
      const data: { products: Product[]; total: number } = await result.json()
      if (controller.signal.aborted) return
      const rows = data.products
      next.current = offset + rows.length
      setMore(rows.length > 0 && next.current < data.total)
      setItems((old) =>
        Array.from(
          new Map(
            [...(offset ? old : []), ...rows].map((p) => [p.product_id, p]),
          ).values(),
        ),
      )
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  function change(params: Query, replace = false): void {
    if (replace) window.history.replaceState(null, '', url(params))
    else window.history.pushState(null, '', url(params))
    void load(params)
  }
  useEffect(() => {
    if (input.trim() === filter.q) return
    const timer = setTimeout(
      () => change({ ...filter, q: input.trim() }, true),
      250,
    )
    return (): void => clearTimeout(timer)
  }, [input, filter])
  useEffect(() => {
    function restore(): void {
      const p = new URLSearchParams(window.location.search)
      const q = p.get('q') || ''
      setInput(q)
      void load({
        ...query,
        q,
        category: p.get('category') || '',
        sort: p.get('sort') || 'weighted',
      })
    }
    window.addEventListener('popstate', restore)
    return (): void => {
      window.removeEventListener('popstate', restore)
      request.current?.abort()
    }
  }, [query])
  useEffect(() => {
    if (
      !more ||
      failed ||
      loading ||
      !button.current ||
      !window.IntersectionObserver
    )
      return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void load(filter, next.current)
      },
      { rootMargin: '120px' },
    )
    observer.observe(button.current)
    return (): void => observer.disconnect()
  }, [filter, more, failed, loading, items])

  return (
    <div className={styles.page}>
      <a href="#main-content" className="sr-only">
        Skip to main content
      </a>
      <header>
        <nav aria-label="Main navigation">
          <a href="/" className={styles.logo}>
            <img src="/official-logo.png" alt="" width="38" height="38" />
            Rank<span>The</span>Product
          </a>
          <label className={styles.search}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              type="search"
              data-testid="search-input"
              maxLength={80}
              placeholder="Search products or brands"
              aria-label="Search products or brands"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
          </label>
          <Link href="/brand">For brands</Link>
          <Link className={styles.cta} href={member ? '/account' : '/login'}>
            {member ? 'Account' : 'Sign in'}
          </Link>
        </nav>
      </header>
      <main id="main-content">
        <div className={styles.title}>
          <div>
            <h1>Food rankings</h1>
            <p>Discover the foods people love. Rate the ones you’ve tried.</p>
          </div>
          <select
            aria-label="Sort products"
            value={filter.sort}
            onChange={(e) => change({ ...filter, sort: e.target.value })}
          >
            <option value="weighted">Top rated</option>
            <option value="votes">Most votes</option>
          </select>
        </div>
        <div className={styles.chips}>
          {sections.map((label, i) => {
            const category = i ? label.toLowerCase() : ''
            return (
              <button
                key={label}
                aria-pressed={category === filter.category}
                onClick={() => change({ ...filter, category })}
              >
                <span aria-hidden>{icons[i]}</span> {label}
              </button>
            )
          })}
          <Link href="/me">My ratings</Link>
        </div>
        <div className={styles.grid}>
          <section aria-label="Ranked products" aria-busy={loading}>
            <div className={styles.head}>
              <span>Rank</span>
              <span>Product</span>
              <span>Rating</span>
              <span>Your vote</span>
            </div>
            <ol>
              {items.map((p) => {
                const path = '/p/' + p.product_id
                const icon =
                  icons[
                    sections.findIndex(
                      (c) => c.toLowerCase() === p.category?.toLowerCase(),
                    )
                  ] || '🍽️'
                return (
                  <li key={p.product_id}>
                    <span className={styles.rank} data-rank={p.global_rank}>
                      {p.global_rank ?? '–'}
                    </span>
                    <Link prefetch={false} className={styles.food} href={path}>
                      {imageBase && p.image_path?.startsWith('approved/') ? (
                        <img
                          width="54"
                          height="64"
                          src={
                            imageBase.replace(/\/$/, '') + '/' + p.image_path
                          }
                          alt=""
                        />
                      ) : (
                        <span aria-hidden>{icon}</span>
                      )}
                      <div>
                        <strong>{p.product_name}</strong>
                        <small>
                          {p.brand_name} · {p.category} · {p.market}
                        </small>
                      </div>
                    </Link>
                    <div className={styles.score}>
                      {p.vote_count ? (
                        <>
                          <b>★</b> {p.ordinary_mean?.toFixed(1)}
                          <small>
                            {p.vote_count}{' '}
                            {p.vote_count === 1 ? 'vote' : 'votes'}
                            {p.vote_count < 5 ? ' · Provisional' : ''}
                          </small>
                        </>
                      ) : (
                        <small>No ratings yet</small>
                      )}
                    </div>
                    <Link
                      prefetch={false}
                      href={path + '/vote'}
                      className={styles.rate}
                      aria-label={'Rate ' + p.product_name}
                    >
                      ☆ Rate
                    </Link>
                  </li>
                )
              })}
            </ol>
            {failed ? (
              <div className={styles.message} role="alert">
                <strong>Rankings are temporarily unavailable</strong>
                <p>We couldn’t load the catalogue. Please try again.</p>
                <button
                  onClick={() =>
                    void load(filter, items.length ? next.current : 0)
                  }
                >
                  Retry
                </button>
              </div>
            ) : loading ? (
              <p className={styles.message} role="status">
                Loading foods…
              </p>
            ) : !items.length ? (
              <div className={styles.message} role="status">
                <strong>No products found</strong>
                {filter.q || filter.category ? (
                  <div>
                    <a className={styles.rate} href="/">
                      Clear filters
                    </a>
                  </div>
                ) : (
                  <p>Approved products will appear here.</p>
                )}
              </div>
            ) : more ? (
              <button
                className={styles.more}
                ref={button}
                onClick={() => void load(filter, next.current)}
              >
                Load more
              </button>
            ) : (
              <p className={styles.end}>You’ve reached the end</p>
            )}
          </section>
          <aside>
            <h2>How rankings work</h2>
            <p>
              Each person gets one vote per product. Rankings start at five
              votes. Sponsored spots never affect scores.
            </p>
            <Link href="/how-it-works">See how scores work →</Link>
          </aside>
        </div>
      </main>
    </div>
  )
}
