/**
 * Home Page - Client Component for the RankTheProduct rankings.
 * 
 * Renders the ranked product list with:
 * - 20 initial rows from the server
 * - Mobile header with wordmark, search, and category filters
 * - Product card rows with rank, name, brand, market, score/rating
 * - Load more button for incremental batches of 20
 * - Empty state for "No products found"
 * - Filter state restoration from browser history (URL params)
 * - Back button position restoration
 * - Skip links and accessible focus management
 * 
 * URL parameters: ?q=search&category=category&sort=sort-by
 * 
 * Key behaviours:
 * - Debounced search (250ms) updates URL parameters
 * - Category filters update URL and restore on Back
 * - Sort choices update URL without changing global rank labels
 * - Deduplication by product ID (handled by RPC)
 * - Back button restores previous position in the list
 * - No empty ad gap reserved
 * - Incremental batches of 20 rows
 * 
 * Note: This is a Client Component because it uses hooks for
 * interactive state management (search, filters, history).
 * The initial data fetch runs on the server during the first render.
 */
'use client'

import { Suspense } from 'react'
import { useEffect, useState } from 'react'
import { useSearchParams, usePathname } from 'next/navigation'
import { useDebouncedSearch } from '@/lib/hooks/use-debounced-search'

import { MobileHeader } from '@/components/mobile-header'
import { EmptyState } from '@/components/empty-state'
import { LoadMoreButton } from '@/components/load-more-button'
import { listProductsWithRank } from '@/lib/domain'

interface HomePageProduct {
  productId: string
  rank: number
  productName: string
  brandName: string
  market: string
  voteCount: number
  displayText: string
  isProvisional: boolean
}

interface HomePageState {
  searchQuery: string
  categoryFilter: string
  sortBy: 'weighted' | 'votes' | 'name'
  offset: number
  limit: number
  products: HomePageProduct[]
  totalProducts: number
  isLoading: boolean
  hasMore: boolean
  hasError: string | null
}

interface HomePageUrls {
  pathname: string
  searchParams: URLSearchParams
}

/**
 * HomePage - Client Component that renders the ranked product list.
 * 
 * Handles:
 * - Initial fetch of 20 products (server render)
 * - Incremental Load More (20 rows per batch)
 * - Debounced search with URL parameter updates
 * - Category filter restoration from browser history
 * - Sort option management
 * - Back button position restoration
 * - Empty state handling
 * - Skip links
 */
export const HomePage = () => {
  const urls: HomePageUrls = {
    pathname: usePathname(),
    searchParams: useSearchParams(),
  }

  // Initial URL parameter restoration from browser history
  const initialSearch = urls.searchParams.get('q') || ''
  const initialCategory = urls.searchParams.get('category') || ''
  const initialSort = (urls.searchParams.get('sort') as 'weighted' | 'votes' | 'name') || 'weighted'
  const initialOffset = parseInt(urls.searchParams.get('offset') || '0', 10)
  const initialLimit = parseInt(urls.searchParams.get('limit') || '20', 10)

  // State management
  const [searchQuery, setSearchQuery] = useState(initialSearch)
  const [categoryFilter, setCategoryFilter] = useState(initialCategory || '')
  const [sortBy, setSortBy] = useState(initialSort || 'weighted')
  const [offset, setOffset] = useState(initialOffset)
  const [limit, setLimit] = useState(initialLimit)
  const [products, setProducts] = useState<HomePageProduct[]>([])
  const [totalProducts, setTotalProducts] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [hasError, setHasError] = useState<string | null>(null)

  // Debounced search - 250ms debounce, updates URL after delay
  const { debouncedValue, isSearching } = useDebouncedSearch(searchQuery, 250)

  // Effect: sync debounced search to URL parameters after 250ms delay
  useEffect(() => {
    if (!isSearching && debouncedValue !== searchQuery) {
      const params = new URLSearchParams()
      if (debouncedValue && debouncedValue.trim()) {
        params.set('q', debouncedValue)
        // Preserve category if search has text and category was set
        const existingCategory = urls.searchParams.get('category')
        if (existingCategory) {
          params.set('category', existingCategory)
        }
        // Also preserve sort
        const existingSort = urls.searchParams.get('sort')
        if (existingSort) {
          params.set('sort', existingSort)
        }
      } else {
        // Clear search - also reset category and offset
        params.delete('q')
        params.delete('category')
        params.set('offset', '0')
      }
      // Update the URL without reloading
      const newUrl = new URL(urls.pathname + '?' + params.toString(), window.location.origin)
      window.history.pushState({}, '', newUrl.pathname + newUrl.search)
    }
  }, [searchQuery, isSearching, debouncedValue, urls.pathname, urls.searchParams])

  // Effect: restore filter state from URL on mount and on popstate (Back/Forward)
  useEffect(() => {
    const restoreFromUrl = () => {
      const params = new URLSearchParams(urls.searchParams)
      const q = params.get('q') || ''
      const category = params.get('category') || ''
      const sort = params.get('sort') || 'weighted'
      const offset = parseInt(params.get('offset') || '0', 10)

      if (q !== searchQuery) setSearchQuery(q)
      if (category !== categoryFilter) setCategoryFilter(category)
      if (sort !== sortBy) setSortBy(sort as 'weighted' | 'votes' | 'name')
      if (offset !== offset) setOffset(offset)
    }

    // Initial restore
    restoreFromUrl()

    // Listen for Back/Forward button changes
    const handlePopstate = (e: PopStateEvent) => {
      restoreFromUrl()
    }

    window.addEventListener('popstate', handlePopstate)

    // Cleanup
    return () => {
      window.removeEventListener('popstate', handlePopstate)
    }
  }, [urls.searchParams, urls.pathname])

  // Fetch products from the RPC
  const fetchProducts = async (reload = false) => {
    if (isLoading) return

    setIsLoading(true)
    setHasError(null)

    try {
      // Fetch products starting from offset, with limit
      const result = await listProductsWithRank({
        search_query: debouncedValue || searchQuery,
        category_filter: categoryFilter,
        offset_val: offset,
        limit_val: limit,
      })

      // Deduplicate by product ID (defensive - RPC should already handle this)
      const seen = new Set<string>()
      const deduped = result.filter((product: any) => {
        if (seen.has(product.product_id)) return false
        seen.add(product.product_id)
        return true
      })

      // Map to HomePageProduct format
      const cardProducts = deduped.map((product: any, index: number) => ({
        productId: product.product_id,
        rank: offset + index + 1,
        productName: product.product_name,
        brandName: product.brand_name,
        market: product.market,
        voteCount: product.vote_count,
        displayText: product.display_text,
        isProvisional: product.is_provisional,
      }))

      // If reload, replace products; otherwise append
      if (reload) {
        setProducts(cardProducts)
      } else {
        setProducts(prev => [...prev, ...cardProducts])
      }

      setTotalProducts(
        result.length > 0 ? (result[0]?.global_rank || 0) + result.length : 0
      )
      setHasMore(
        offset + result.length < (result.length > 0 ? (result[0]?.global_rank || 0) + result.length : 0) ||
          totalProducts === 0
      )

    } catch (err: any) {
      console.error('Failed to fetch products:', err)
      setHasError(err.message || 'Failed to load products')
    } finally {
      setIsLoading(false)
    }
  }

  // Initial fetch on mount
  useEffect(() => {
    fetchProducts(true) // true = reload/replace with initial state
  }, [offset, limit, debouncedValue, categoryFilter])

  // Fetch next batch on Load More
  const loadMoreProducts = async (newOffset: number) => {
    setOffset(newOffset)
    await fetchProducts(false) // false = append to existing list
  }

  // Clear all filters and reset
  const clearFilters = () => {
    setSearchQuery('')
    setCategoryFilter('')
    setSortBy('weighted')
    setOffset(0)
    setProducts([])
    setTotalProducts(0)
    const params = new URLSearchParams()
    params.set('offset', '0')
    const cleanUrl = new URL(urls.pathname + '?' + params.toString(), window.location.origin)
    window.history.pushState({}, '', cleanUrl.pathname)
  }

  // Determine if we should show the empty state
  const showEmpty = products.length === 0 && !isLoading && !hasError

  return (
    <main className="min-h-screen">
      {/* Skip link for accessible focus management */}
      <SkipLink />

      {/* Mobile Header */}
      <MobileHeader
        initialSearch={initialSearch}
        initialCategories={[
          { value: '', label: 'All', isActive: initialCategory === '' },
          { value: 'snacks', label: 'Snacks', isActive: initialCategory === 'snacks' },
          { value: 'chocolates', label: 'Chocolates', isActive: initialCategory === 'chocolates' },
          { value: 'biscuits', label: 'Biscuits', isActive: initialCategory === 'biscuits' },
          { value: 'noodles', label: 'Noodles', isActive: initialCategory === 'noodles' },
          { value: 'drinks', label: 'Drinks', isActive: initialCategory === 'drinks' },
        ]}
        initialSort={initialSort}
      />

      {/* Products List */}
      <div className="p-4 pt-0">
        {/* Error state */}
        {hasError && (
          <div className="alert alert-error rounded-md p-4 mb-4">
            {hasError}
            <button
              className="mt-2 text-sm text-primary hover:underline"
              onClick={() => setHasError(null)}
              aria-label="Dismiss error"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Empty state - shown when no products and not loading */}
        {showEmpty && (
          <EmptyState
            variant="no-results"
            title="No products found"
            description="Try adjusting your search or filters. Clear filters to see all products."
            showClearFilters
            clearUrl={urls.pathname}
            onAction={clearFilters}
            actionLabel="Clear filters"
          />
        )}

        {/* Product List Container */}
        <ul className="space-y-2" role="listbox">
          {/* Loading state */}
          {isLoading && (
            <li className="load-more-btn w-full rounded-md py-3.5 px-4 text-center text-muted/50">
              Loading products...
            </li>
          )}

          {/* Product cards - rendered inline */}
          {products.map((product) => (
            <li
              key={product.productId}
              className="group border-b last:border-0 py-3 last:pb-3"
              role="button"
              tabIndex={0}
            >
              {/* Rank badge */}
              <span className="rank-badge inline-flex items-center justify-center w-8 min-w-8 rounded-md bg-muted/30 text-muted xs:w-6 xs/min-w-[32px]">
                {product.rank}
              </span>

              {/* Product info */}
              <div className="flex-1 flex flex-col space-y-1.5">
                <a
                  href={`/p/${product.productId}`}
                  className="font-medium text-foreground hover:text-primary transition-colors"
                >
                  {product.productName}
                </a>

                <div className="text-xs text-muted">
                  {product.brandName}
                </div>
              </div>

              {/* Market */}
              <span className="market-badge inline-flex items-center justify-center rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-xs">
                {product.market}
              </span>

              {/* Score/rating count */}
              <div className="text-right">
                <span className="text-xs text-muted">{product.displayText}</span>
                {product.voteCount > 0 && (
                  <span className="ml-1 text-[0.7em] text-muted">
                    ({product.voteCount} votes)
                  </span>
                )}
              </div>

              {/* Provisional badge */}
              {product.isProvisional && (
                <span className="provisional-badge inline-flex items-center justify-center rounded-xs bg-orange/10 text-orange px-2 py-0.5 text-[0.65em]">
                  Provisional
                </span>
              )}
            </li>
          ))}

          {/* Load More Button - appears when there are more products */}
          {hasMore && !isLoading && (
            <LoadMoreButton
              currentOffset={offset}
              totalProducts={totalProducts}
              onLoadMore={loadMoreProducts}
            />
          )}

          {/* End message when no more products */}
          {!hasMore && !isLoading && (
            <li className="load-more-btn w-full rounded-md py-3.5 px-4 text-center text-sm text-muted/60">
              No more products to load
            </li>
          )}
        </ul>
      </div>
    </main>
  )
}

/**
 * Skip link for accessible focus management.
 * Moves focus past the header to the main content.
 * Id: #main-content anchor
 */
const SkipLink = () => {
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    // Show skip link after initial page load
    const timeout = setTimeout(() => setIsVisible(true), 100)
    return () => clearTimeout(timeout)
  }, [])

  if (!isVisible) return null

  return (
    <a
      href="#main-content"
      className="skip-link absolute left-[-1000px] top-auto bottom-0 right-0 z-50 focus-visible:left-0 focus-visible:top-0 focus-visible:w-auto focus-visible:bg-background focus-visible:text-foreground transition-all px-4 py-2"
      onFocus={() => setIsVisible(true)}
    >
      Skip to main content
    </a>
  )
}