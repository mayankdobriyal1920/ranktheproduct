/**
 * Sign Out Button Component
 * 
 * A simple button that signs the user out via the Supabase auth sign-out endpoint.
 * Clears all pending intent and private state on sign-out.
 * 
 * Usage: <SignOutButton /> - appears for authenticated users only.
 * 
 * @remarks
 * - On click, fetches /auth/signout endpoint
 * - Clears sessionStorage (role intent, product ID, return path)
 * - Clears localStorage of voter preferences
 * - Redirects to /login on completion
 */

"use client"

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function SignOutButton() {
  const router = useRouter()
  const [signingOut, setSigningOut] = useState<boolean>(false)

  const handleSignOut = async () => {
    setSigningOut(true)
    
    try {
      // Fetch the sign-out endpoint
      const response = await fetch('/auth/signout', {
        method: 'GET',
        headers: {
          'Accept': 'text/html',
        },
        credentials: 'include', // Include cookies for session
      })

      if (response.ok) {
        // Clear client-side storage
        // Clear sessionStorage - role intent, product ID, return path
        const storageKeys = [
          'user_role_intent',
          'pending_vote_product_id',
          'pending_intent_token',
          'return_path',
          'rtp_pending_vote_intent',
        ]
        
        storageKeys.forEach((key) => {
          try {
            // @ts-ignore - sessionStorage browser API
            window.sessionStorage.removeItem(key)
          } catch {
            // Ignore if not available
          }
        })

        // Clear localStorage of any voter preferences
        try {
          // @ts-ignore - localStorage browser API
          window.localStorage.removeItem('user_ratings_preference')
          window.localStorage.removeItem('voting_filters')
        } catch {
          // Ignore if not available
        }

        // Redirect to login
        router.push('/login')
      } else {
        // Try anyway
        router.push('/login')
      }
    } catch {
      router.push('/login')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <button
      onClick={handleSignOut}
      className="flex items-center gap-2 text-sm text-muted hover:text-foreground transition-colors"
      disabled={signingOut}
      aria-label="Sign out"
    >
      <svg
        className="w-4 h-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="M12 5v14M17 8l5 7-5 7-5-7z" />
      </svg>
      Sign out
    </button>
  )
}