"use client"

import { useEffect } from "react"

export default function Error({
  error,
  reset,
}: {
  error: Error
  reset: () => void
}) {
  useEffect(() => {
    // Error logged server-side; client UI only shows user-friendly message
  }, [error])

  return (
    <div id="error-boundary" aria-label="Error">
      <h2>Something went wrong</h2>
      <p>We encountered an unexpected error. Please try again.</p>
      <button onClick={reset} aria-label="Try again">
        Try again
      </button>
    </div>
  )
}