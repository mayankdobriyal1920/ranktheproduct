"use client"

import { createClient } from '@supabase/supabase-js'
import { useState } from 'react'

// Client Component: create Supabase client for browser
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
)

export default function LoginForm() {
  const [error, setError] = useState<string | null>(null)

  const signInWithGoogle = async (role: 'individual' | 'brand') => {
    setError(null)
    try {
      // Store role intent before OAuth (lasts 15 minutes)
      localStorage.setItem('ranktheproduct:role', role)
      
      // Proper Supabase Google OAuth - redirects to Google consent screen
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          // Redirect to /auth/callback after Google authorization
          redirectTo: `${window.location.origin}/auth/callback?role=${role}`,
          skipBrowserRedirect: false,
        },
      })

      if (error) {
        console.error('OAuth error:', error.message)
        setError('Google sign-in failed. Please try again.')
      }
    } catch (err) {
      console.error('Sign-in error:', err)
      setError('Google sign-in failed. Please try again.')
    }
  }

  return (
    <div id="auth" className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-8">
        <h2 className="text-2xl font-bold text-gray-900 text-center mb-6">
          Welcome to RankTheProduct
        </h2>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
            {error}
          </div>
        )}

        <p className="text-gray-600 text-sm mb-6">
          Sign in with Google to continue.
        </p>

        <div className="space-y-3">
          <button
            onClick={() => signInWithGoogle('individual')}
            className="w-full btn hot"
            aria-label="Sign in as individual to rate products"
          >
            <svg
              className="mr-2 -ml-1 h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22.54 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32l.45-.95c.29-.37.45-.89.45-1.41 0-1.48-.76-2.59-2.26-3.37a4.89 4.89 0 0 0-1.87-.61l-.45.94a6.53 6.53 0 0 1-6.6 3.24 6.55 6.55 0 0 1-2.21-.06 6.55 6.55 0 0 1-2.16-3.08 4.93 4.93 0 0 0-1.66-.57l-.43.91a4.89 4.89 0 0 0-.5 1.06 4.97 4.97 0 0 0 .29 1.39 4.95 4.95 0 0 0 1.53.21 4.92 4.92 0 0 0 3.06.06 4.95 4.95 0 0 0 2.17-1.31z"/>
              <circle cx="12" cy="12" r="10"/>
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.08-1.92 3.27-4.74 3.27-8.09z"/>
            </svg>
            Individual — rate products
          </button>
          <button
            onClick={() => signInWithGoogle('brand')}
            className="w-full btn"
            aria-label="Sign in as brand to list and promote products"
          >
            <svg
              className="mr-2 -ml-1 h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 11.08h-2.31a6.97 6.97 0 0 0-.67 2.06c0 1.66-.43 2.84-1.27 3.93l.66 5.83a.75.75 0 0 0 .71 1.22h7.59a.75.75 0 0 0 .71-1.22l.66-5.83c.84-1.09 1.27-2.27 1.27-3.93 0-1.51-.5-2.79-1.4-3.86h-2.31"/>
            </svg>
            Brand — list and promote products
          </button>
        </div>
        <p className="text-xs text-gray-500 text-center mt-4">
          Google supplies identity and email privately. No email or password required.
        </p>
      </div>
    </div>
  )
}