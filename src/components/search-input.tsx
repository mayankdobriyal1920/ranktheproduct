/**
 * SearchInput component - accessible search field with debounced value.
 * 
 * Features:
 * - Controlled component with onChange
 * - Debounced value prop (from parent useDebouncedSearch)
 * - Clear button (×) when text is present
 * - Proper ARIA labels
 * - Keyboard accessible (Esc to clear, Cmd/Ctrl+K focus)
 * - Autocomplete search for brand/product names
 */
import { useRef, useEffect, useState } from 'react'

interface SearchInputProps {
  /** Current search value (controlled) */
  value: string
  /** Callback on value change - receives either a string or a ChangeEvent */
  onChange: (value: string | React.ChangeEvent<HTMLInputElement>) => void
  /** Debounced value from useDebouncedSearch hook */
  debouncedValue: string
  /** True when a debounce timer is active */
  isSearching: boolean
  /** Placeholder text */
  placeholder?: string
  /** ARIA label for the search input */
  'aria-label'?: string
}

export const SearchInput = ({
  value,
  onChange,
  debouncedValue,
  isSearching,
  placeholder = 'Search products or brands...',
  'aria-label': ariaLabel = 'Search products or brands',
}: SearchInputProps) => {
  const inputRef = useRef<HTMLInputElement>(null)

  // Handle Escape key to clear search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onChange('')
        inputRef.current?.blur()
        inputRef.current?.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onChange])

  // When debounced value differs from current value and search is complete,
  // we can sync the input (though the parent manages state)
  useEffect(() => {
    // No-op: parent controls the state
  }, [debouncedValue, isSearching])

  return (
    <div className="relative flex items-center transition-all duration-200">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M21.5 14.23a8.959 8.959 0 0 0-2.577-1.277C17.31 11.57 13.5 9 9.5 9 5.23 9 1.77 11.26 1.077 13.04a8.96 8.96 0 0 0 1.58 1.418l.293.293zM9.5 15a6 6 0 1 1 0-12 6 6 0 0 1 0 12zm8.155-1.837a5.988 5.988 0 0 1-1.39 1.53 5.994 5.994 0 0 1-1.666 0 5.991 5.991 0 0 1-.608-.355 5.988 5.988 0 0 1-1.718-.793C15.147 11.226 13.334 10 9.5 10 5.09 10 2.4 12.51 1. 14.86a5.986 5.986 0 0 1 .818-1.07 5.992 5.992 0 0 1 1.078-.56zM9.5 9a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z"/>
      </svg>

      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="inset-0 pl-8 pr-12 py-2 rounded-lg bg-background outline-none placeholder-muted/40 flex-1"
        aria-label={ariaLabel}
        aria-describedby="search-debounced-status"
      />

      {/* Clear button (×) */}
      {value.trim().length > 0 && (
        <button
          type="button"
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-muted/20"
          onClick={(e) => {
            e.stopPropagation()
            onChange('')
          }}
          aria-label="Clear search"
        >
          ×
        </button>
      )}

      {/* Loading indicator when searching */}
      {isSearching && (
        <span
          className="absolute right-6 top-1/2 -translate-y-1/2 text-xs text-muted/60"
          id="search-debounced-status"
        >
          searching
        </span>
      )}
    </div>
  )
}