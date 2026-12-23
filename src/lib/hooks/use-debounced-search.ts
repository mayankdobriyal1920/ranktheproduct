/**
 * Custom hook: useDebouncedSearch
 * 
 * Provides a debounced value that updates after a specified delay (ms).
 * Also tracks whether a search is currently in flight, allowing callers
 * to discard stale results.
 * 
 * Usage:
 *   const { debouncedValue, isSearching } = useDebouncedSearch(
 *     searchQuery, 250
 *   )
 * 
 * The debouncedValue is throttled: it only changes after the delay has
 * elapsed without a new input. This prevents rapid successive updates
 * from overwhelming the system.
 * 
 * isSearching is true when a debounce timer is active, allowing the
 * caller to suppress or replace a results update if a newer search
 * has already been triggered.
 */
import { useEffect, useRef, useState } from 'react'

type UseDebouncedSearchOptions = {
  /** Debounce delay in milliseconds. Default: 250 */
  delay?: number
}

/**
 * Returns the debounced version of the input value and a flag indicating
 * if a debounce timer is currently active.
 */
export function useDebouncedSearch(
  value: string,
  delay: number = 250,
  options: UseDebouncedSearchOptions = {}
): {
  debouncedValue: string
  isSearching: boolean
} {
  const { delay: debounceDelay = delay } = options
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestValueRef = useRef<string>(value)
  const [debouncedValue, setDebouncedValue] = useState<string>(value)
  const [isSearching, setIsSearching] = useState<boolean>(false)

  // Update the ref with the latest value
  latestValueRef.current = value

  useEffect(() => {
    // Clear any existing timer
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }

    // If value is empty, immediately set debounced value and exit
    if (value.trim() === '') {
      setDebouncedValue('')
      setIsSearching(false)
      return
    }

    // Set flag that search is starting
    setIsSearching(true)

    // Set new timer
    timerRef.current = setTimeout(() => {
      // After delay, set the debounced value to the latest ref value
      // This ensures we always use the most recent value even if
      // multiple calls raced
      setDebouncedValue(latestValueRef.current)
      setIsSearching(false)
      timerRef.current = null
    }, debounceDelay)

    // Cleanup on effect re-run
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [value, debounceDelay])

  return { debouncedValue, isSearching }
}