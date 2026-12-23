/**
 * /login Page
 * 
 * Google sign-in entry point for RankTheProduct.
 * 
 * Flow:
 * 1. User clicks "Continue with Google"
 * 2. Redirect to /callback?init=google which initiates OAuth to Google's consent screen
 * 3. User consents on Google's page
 * 4. Google redirects back to /callback?code=...
 * 5. /callback exchanges code for Supabase session, sets cookies
 * 6. Checks user profile role, redirects to onboarding or dashboard
 * 
 * Authentication methods:
 * - Google sign-in: ✅ Enabled (only method)
 * - Email/password: ❌ Disabled
 * - Phone/anonymous: ❌ Disabled
 */
"use client";

import { useEffect } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useState } from 'react'

export default function LoginPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const returnPath = searchParams.get('returnPath') || '/me'
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    // No auto sign-in on page load - sign-in is user-initiated
    // The session is managed by Supabase cookies and the /callback handler
  }, [])

  const handleGoogleSignIn = () => {
    setLoading(true)
    window.location.href = '/callback?init=google'
  }

  return (
    <div className="min-h-screen bg-background p-4 max-w-md mx-auto">
      <nav className="p-4 border-b">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <a href="/" className="text-lg font-medium">
            RankTheProduct
          </a>
          <a href="/" className="text-sm text-muted hover:text-foreground">
            ← Back to home
          </a>
        </div>
      </nav>

      <main className="flex flex-col items-center justify-center py-12">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4">Sign in to RankTheProduct</h2>
          
          {/* Google Sign-In Button - primary action */}
          <button
            onClick={() => {
              handleGoogleSignIn()
            }}
            disabled={loading}
            className="w-full px-6 py-3 bg-primary text-white rounded-md font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Signing in with Google...' : 'Continue with Google'}
          </button>
        </div>
      </main>
    </div>
  )
}
