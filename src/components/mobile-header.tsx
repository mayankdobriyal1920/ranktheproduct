/**
 * Mobile Header component for the RankTheProduct homepage.
 * 
 * Contains:
 * - Wordmark logo (linked to home)
 * - Search input with debounced URL parameter update
 * - Category filter buttons
 * - Accessible skip link
 */
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useSearchParams, usePathname } from 'next/navigation'
import { SearchInput } from '@/components/search-input'
import { useDebouncedSearch } from '@/lib/hooks/use-debounced-search'

interface CategoryFilter {
  value: string
  label: string
  isActive: boolean
}

interface MobileHeaderProps {
  initialCategories?: CategoryFilter[]
  initialSearch?: string
  initialSort?: 'weighted' | 'votes' | 'name'
}

export const MobileHeader = ({
  initialCategories,
  initialSearch,
  initialSort,
}: MobileHeaderProps = {}) => {
  const searchParams = useSearchParams()
  const pathname = usePathname()

  // Parse current filter state from URL
  const currentSearch = searchParams.get('q') || initialSearch || ''
  const currentCategory = searchParams.get('category') || ''
  const currentSort = searchParams.get('sort') || initialSort || 'weighted'

  // State for controlled inputs
  const [searchQuery, setSearchQuery] = useState(currentSearch)
  const [selectedCategory, setSelectedCategory] = useState(
    currentCategory || initialCategories?.[0]?.value || ''
  )
  const [sortBy, setSortBy] = useState(currentSort)

  // Debounced search - updates URL after 250ms
  const { debouncedValue, isSearching } = useDebouncedSearch(
    searchQuery,
    250
  )

  // Effect: sync debounced search to URL parameters
  useEffect(() => {
    if (debouncedValue === searchQuery && !isSearching) {
      // Update URL with debounced search value
      const params = new URLSearchParams()
      if (debouncedValue) {
        params.set('q', debouncedValue)
      } else {
        params.delete('q')
      }
      // Preserve other params
      if (searchParams.get('category')) {
        params.set('category', searchParams.get('category') || '')
      }
      if (searchParams.get('sort')) {
        params.set('sort', searchParams.get('sort') || '')
      }
      // Only push if changed
      const newParams = params.toString()
      if (newParams) {
        const currentUrl = new URL(pathname + '?' + newParams, window.location.origin)
        window.history.pushState(
          {},
          '',
          currentUrl.pathname + currentUrl.search
        )
      } else {
        // Clear params if nothing to set
        const cleanUrl = new URL(pathname, window.location.origin)
        window.history.pushState({}, '', cleanUrl.pathname)
      }
    }
  }, [debouncedValue, isSearching, searchParams, pathname])

  // Category filters
  const categories = initialCategories || [
    { value: '', label: 'All', isActive: currentCategory === '' },
    { value: 'snacks', label: 'Snacks', isActive: currentCategory === 'snacks' },
    { value: 'chocolates', label: 'Chocolates', isActive: currentCategory === 'chocolates' },
    { value: 'biscuits', label: 'Biscuits', isActive: currentCategory === 'biscuits' },
    { value: 'noodles', label: 'Noodles', isActive: currentCategory === 'noodles' },
    { value: 'drinks', label: 'Drinks', isActive: currentCategory === 'drinks' },
  ]

  return (
    <header className="mobile-header border-b border-border min-h-[56px] flex items-center justify-between px-4 py-2 flex-wrap gap-3">
      {/* Wordmark */}
      <Link
        href="/"
        className="font-semibold text-lg tracking-tighter text-foreground"
        aria-label="RankTheProduct home"
      >
        RankTheProduct
      </Link>

      {/* Search section */}
      <div className="flex-1 max-w-xs relative">
        <SearchInput
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(
              typeof e === 'string' ? e : (e.target as HTMLInputElement).value
            )
          }}
          debouncedValue={debouncedValue}
          isSearching={isSearching}
          placeholder="Search products or brands..."
          aria-label="Search products or brands"
        />

        {/* Clear search button when there's search text */}
        {searchQuery.trim().length > 0 && (
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-foreground"
            onClick={() => {
              setSearchQuery('')
              setSelectedCategory('')
              // Clear category from URL
              const params = new URLSearchParams()
              if (sortBy) params.set('sort', sortBy)
              const cleanUrl = new URL(pathname + '?' + params.toString(), window.location.origin)
              window.history.pushState({}, '', cleanUrl.pathname + searchParams.get('q') || '' ? '?q=' + encodeURIComponent(searchQuery) : '')
            }}
            aria-label="Clear search"
          >
            ×
          </button>
        )}
      </div>

      {/* Category filters */}
      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
          <button
            key={cat.value}
            type="button"
            className={`category-btn rounded-full px-3 py-1.5 text-xs font-medium ${
              cat.isActive
                ? 'bg-primary text-primary-foreground'
                : 'bg-transparent text-muted hover:bg-hover border border-border hover:border-border'
            }`}
            onClick={() => {
              setSelectedCategory(cat.value)
              setSortBy('weighted') // reset sort when category changes
              // Update URL
              const params = new URLSearchParams()
              params.set('category', cat.value)
              params.set('sort', 'weighted')
              const newUrl = new URL(pathname + '?' + params.toString(), window.location.origin)
              window.history.pushState({}, '', newUrl.pathname + newUrl.search)
            }}
            aria-pressed={cat.isActive}
            aria-label={`Filter by ${cat.label}`}
          >
            {cat.label}
          </button>
        ))}
      </div>
    </header>
  )
}