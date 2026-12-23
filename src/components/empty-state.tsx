/**
 * EmptyState component for "No products found" and similar empty states.
 * 
 * Features:
 * - Accessible with proper ARIA labels
 * - Icon slot for custom visuals
 * - Action button support
 * - Multiple variants (no-results, no-search, loading error)
 */
import { useSearchParams } from 'next/navigation'

interface EmptyStateProps {
  /** Variant of empty state */
  variant?: 'no-results' | 'no-search' | 'error' | 'load-more-disabled'
  /** Title text */
  title?: string
  /** Description text */
  description?: string
  /** Action button label */
  actionLabel?: string
  /** On action button click */
  onAction?: () => void
  /** Show clear filters button */
  showClearFilters?: boolean
  /** URL to clear filters to */
  clearUrl?: string
}

export const EmptyState = ({
  variant = 'no-results',
  title,
  description,
  actionLabel,
  onAction,
  showClearFilters,
  clearUrl,
}: EmptyStateProps) => {
  const searchParams = useSearchParams()

  return (
    <section
      className="empty-state min-h-[400px] flex flex-col items-center justify-center py-12"
      aria-label={`No results ${variant === 'no-results' ? '(search)' : ''}`}
    >
      <div className="flex flex-col items-center gap-4 max-w-sm w-full">
        {/* Icon - rendered via CSS background or slot */}
        <div className="w-16 h-16 rounded-full bg-muted/20 flex items-center justify-center text-2xl">
          {variant === 'no-results' && '🔍'}
          {variant === 'no-search' && '📦'}
          {variant === 'error' && '⚠️'}
          {variant === 'load-more-disabled' && '⏳'}
        </div>

        <h2 className="text-xl font-medium text-foreground">{title || 'No results'}</h2>

        <p className="text-muted/60 text-center">{description || 'Try adjusting your search or filters.'}</p>

        {/* Action button */}
        {actionLabel && onAction && (
          <button
            type="button"
            className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            onClick={onAction}
            aria-label={actionLabel}
          >
            {actionLabel}
          </button>
        )}

        {/* Clear filters link */}
        {showClearFilters && clearUrl && (
          <p className="mt-6 text-sm text-muted/60 underline underline-offset-2 cursor-pointer">
            <a href={clearUrl} onClick={(e) => e.preventDefault()}>
              Clear filters
            </a>
          </p>
        )}
      </div>
    </section>
  )
}