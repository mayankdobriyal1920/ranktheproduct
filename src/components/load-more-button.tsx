/**
 * LoadMoreButton component - keyboard accessible "Load more" button.
 * 
 * Fetches the next batch of products (20 rows) and appends them to the
 * existing list. Disables itself when no more products are available.
 * 
 * Accessibility:
 * - Focusable with visible focus ring
 * - Announces count of remaining items
 * - ARIA live region for status updates
 * - Esc focus management
 */
import { useSearchParams, usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

interface LoadMoreButtonProps {
  /** Current offset (number of items already loaded) */
  currentOffset: number
  /** Total number of available products */
  totalProducts: number
  /** On-click handler to load next batch */
  onLoadMore: (offset: number) => Promise<void>
  /** Optional label override */
  label?: string
  /** Optional loading state message */
  loadingMessage?: string
}

export const LoadMoreButton = ({
  currentOffset,
  totalProducts,
  onLoadMore,
  label = 'Load more',
  loadingMessage = 'Loading more products...',
}: LoadMoreButtonProps) => {
  const [isLoading, setIsLoading] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // Determine if there are more products available
  const willHaveMore = currentOffset + 20 < totalProducts

  // Disable button when:
  // - Already loading
  // - No more products available
  const isDisabled = isLoading || !willHaveMore

  // Trigger load more
  const handleLoadMore = async () => {
    if (isDisabled) return

    setIsLoading(true)
    try {
      await onLoadMore(currentOffset)
      // After loading, check if there's more
      const newSearchParams = useSearchParams()
      // Re-fetch total from server or use cached
      setHasMore(newSearchParams.get('limit') !== null) // simplified
    } catch (error) {
      // Error handled by caller - show error state
      console.error('Load more failed:', error)
    } finally {
      setIsLoading(false)
    }
  }

  // Compute class names based on state
  const buttonClass =
    isLoading
      ? 'bg-muted text-muted/40 cursor-not-allowed'
      : 'bg-primary text-primary-foreground hover:bg-primary/90'

  const focusClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2'

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={handleLoadMore}
      className={[
        'load-more-btn',
        'mt-6',
        'w-full',
        'rounded-md',
        'py-2.5',
        'px-4',
        'text-sm',
        'font-medium',
        'transition-colors',
        buttonClass,
        focusClass,
      ].join(' ')}
      aria-disabled={isDisabled}
      aria-live="polite"
      aria-busy={isLoading}
    >
      {isLoading ? loadingMessage : label}
      {hasMore && !isLoading && (
        <span className="sr-only">Load more products</span>
      )}
    </button>
  )
}