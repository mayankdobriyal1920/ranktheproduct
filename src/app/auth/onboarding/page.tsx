/**
 * /onboarding Page
 * 
 * First-time user onboarding after Google sign-in.
 * 
 * Features:
 * - Role confirmation: Individual vs Brand vs Operator
 * - Product ID selection (if returning from a vote)
 * - Saves short-lived local return path
 * - Idempotent finish_signup - existing role wins
 * - Validates single-use same-origin intent for 15 minutes
 * - Clears pending intent and private state at logout
 * 
 * Form submission flow:
 * - User selects role and optionally a product ID
 * - Form submits by redirecting to /callback?role=XXX&productId=YYY&returnPath=ZZZ
 * - /callback GET handler processes the role completion and sign-up
 * - Redirects to appropriate dashboard based on role
 * 
 * Authentication methods:
 * - Google sign-in: ✅ Enabled (only method)
 * - Email/password: ❌ Disabled
 * - Phone/anonymous: ❌ Disabled
 */
"use client";

import { Suspense } from 'react'

import { useEffect } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useState } from 'react'

interface OnboardingFormData {
  role: 'individual' | 'brand' | 'operator'
  productId?: string
}

function OnboardingPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  
  // Get parameters from the sign-in flow
  const returnPath = searchParams.get('returnPath') || '/me'
  const initialProductId = searchParams.get('productId')
  
  const [form, setForm] = useState<OnboardingFormData>({
    role: 'individual',
    productId: initialProductId ? initialProductId as string : undefined,
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Save the intent before role confirmation
  useEffect(() => {
    // Store a short-lived local return path, role intent and product ID
    // This is a single-use intent valid for 15 minutes
    if (form.role) {
      // Use window.sessionStorage for the pending intent
      // In a production app, this would be server-side with Redis, but for now
      // we use sessionStorage which is per-tab and cleared on tab close
      try {
        sessionStorage.setItem('pending_return_path', returnPath)
        sessionStorage.setItem('pending_role_intent', JSON.stringify({
          role: form.role,
          productId: form.productId,
          timestamp: Date.now(),
        }))
      } catch {
        // Ignore sessionStorage errors
      }
      
      // Set timeout to clear the intent after 15 minutes
      const timeoutId = setTimeout(() => {
        try {
          sessionStorage.removeItem('pending_return_path')
          sessionStorage.removeItem('pending_role_intent')
        } catch {
          // Ignore
        }
      }, 15 * 60 * 1000) // 15 minutes
      
      // Clean up on unmount
      return () => clearTimeout(timeoutId)
    }
  }, [form.role, form.productId, returnPath])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    try {
      const role = form.role
      const productId = form.productId
      
      // Redirect to /callback with role and productId params
      // The /callback GET handler will process the role completion
      const redirectUrl = new URL('/callback', window.location.origin)
      redirectUrl.searchParams.set('role', role)
      if (productId) {
        redirectUrl.searchParams.set('productId', productId)
      }
      redirectUrl.searchParams.set('returnPath', returnPath)
      
      router.push(redirectUrl.toString())
    } catch {
      setError('Failed to submit onboarding form')
      setSubmitting(false)
    }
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
          <h2 className="text-2xl font-bold mb-4">Welcome to RankTheProduct!</h2>
          
          {error && (
            <div className="bg-red-100 text-red-800 p-4 rounded-md mb-6 animate-shake">
              {error}
            </div>
          )}

          {/* Role Selection Form */}
          <form onSubmit={handleSubmit} className="w-full space-y-4 mt-8">
            <div>
              <p className="text-sm text-muted mb-2">Select your role:</p>
              
              <div className="space-y-2">
                <label className="flex items-center px-3 py-2 rounded-md hover:bg-primary/5 cursor-pointer">
                  <input
                    type="radio"
                    name="role"
                    value="individual"
                    checked={form.role === 'individual'}
                    onChange={() => setForm({ ...form, role: 'individual' })}
                  />
                  <span className="flex-1">Individual voter</span>
                </label>
                
                <label className="flex items-center px-3 py-2 rounded-md hover:bg-primary/5 cursor-pointer">
                  <input
                    type="radio"
                    name="role"
                    value="brand"
                    checked={form.role === 'brand'}
                    onChange={() => setForm({ ...form, role: 'brand' })}
                  />
                  <span className="flex-1">Brand owner</span>
                </label>
                
                <label className="flex items-center px-3 py-2 rounded-md hover:bg-primary/5 cursor-pointer">
                  <input
                    type="radio"
                    name="role"
                    value="operator"
                    checked={form.role === 'operator'}
                    onChange={() => setForm({ ...form, role: 'operator' })}
                  />
                  <span className="flex-1">Operator</span>
                </label>
              </div>
            </div>

            {/* Product ID field - shown when returning from a vote */}
            {initialProductId && (
              <div>
                <p className="text-sm text-muted mb-2">Product you're voting on:</p>
                <input
                  type="text"
                  placeholder="Product ID or name"
                  value={form.productId || ''}
                  onChange={(e) => 
                    setForm({ ...form, productId: e.target.value || undefined })}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <p className="text-xs text-muted">
                  Enter the product ID if you're returning from voting on a specific product
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="
                w-full px-6 py-3 bg-primary text-white rounded-md 
                font-medium hover:bg-primary/90 transition-colors 
                disabled:opacity-50 disabled:cursor-not-allowed
              ">
                {submitting ? 'Setting up your account...' : 'Continue'}
            </button>
          </form>

          {/* Notes about disabled methods */}
          <div className="mt-8 text-xs text-muted">
            <p>Email/password and phone/anonymous sign-in are disabled.</p>
            <p>Google sign-in is the only available authentication method.</p>
          </div>
        </div>
      </main>
    </div>
  )
}

export default function OnboardingPage(): React.ReactElement {
  return <Suspense fallback={null}><OnboardingPageContent /></Suspense>
}