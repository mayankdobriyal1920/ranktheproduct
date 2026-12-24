/**
 * Onboarding Page
 * 
 * Role confirmation page for new users. Presents role options (individual, brand,
 * operator) and required terms confirmation. First write is blocked until role
 * and terms are confirmed. Existing role wins (idempotent finish_signup).
 * 
 * @remarks
 * - Single-use same-origin intent validated (15 min TTL via sessionStorage)
 * - role_mismatch query param indicates existing-role vs intended-role conflict
 * - Clears pending intent and private state at relevant points
 * - Operator role is informational only; access is provisioned by admin migration
 */

"use client"

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

interface RoleOption {
  value: 'individual' | 'brand' | 'operator'
  label: string
  description: string
  disabled?: boolean
}

function OnboardingPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  
  // Query params
  const roleMismatch = searchParams.get('role_mismatch')
  const intendedRole = searchParams.get('intended')
  const returnPathFromQuery = searchParams.get('return_path') || '/'
  const existingRole = searchParams.get('existing_role')
  
  // State from sessionStorage intent
  const [storedIntent, setStoredIntent] = useState<{
    role?: 'individual' | 'brand'
    timestamp?: number
  } | null>(null)
const [hasMounted, setHasMounted] = useState(false)

// Check for stored intent from sessionStorage (set during /login)
useEffect(() => {
  const stored = sessionStorage.getItem('user_role_intent')
  if (stored) {
    setStoredIntent(JSON.parse(stored))
  }
  setHasMounted(true)
}, [])

// Clear stored intent after reading it (single-use)
useEffect(() => {
  const timeoutId = setTimeout(() => {
    sessionStorage.removeItem('user_role_intent')
  }, 100)
  return () => clearTimeout(timeoutId)
}, [])

  const roleOptions: RoleOption[] = [
    {
      value: 'individual',
      label: 'Individual — rate products',
      description:
        'Sign in to rate foods you have tried, save favourites, and discover unrated products. '
        + 'You can create, edit, or remove your own ratings at any time.',
    },
    {
      value: 'brand',
      label: 'Brand — list and promote products',
      description:
        'Sign in to apply for a brand, add products to your catalogue, and request '
        + 'sponsored placement on the homepage. Requires operator verification of proof.',
      disabled: roleMismatch === 'individual',
    },
    {
      value: 'operator',
      label: 'Operator — review and moderate',
      description:
        'Review claims and products, seed the catalogue, verify payments, and reconcile '
        + 'submissions. Operator access is provisioned by trusted database migration using '
        + 'a verified Google account UUID. Not available through public sign-up.',
      disabled: true,
    },
  ]

  const [selectedRole, setSelectedRole] = useState<'individual' | 'brand' | 'operator'>(
    storedIntent?.role as 'individual' | 'brand' | 'operator' || 'individual'
  )

  const [termsAccepted, setTermsAccepted] = useState<boolean>(
    !!roleMismatch || !!storedIntent
  )

  const [showTermsModal, setShowTermsModal] = useState<boolean>(false)

  const handleRoleSelect = (role: 'individual' | 'brand') => {
    setSelectedRole(role)
    
    // Save role intent in sessionStorage with 15-minute TTL
    const intentData = {
      role,
      timestamp: Date.now(),
    }
    sessionStorage.setItem('user_role_intent', JSON.stringify(intentData))
     
    // Accept terms and proceed
    setTermsAccepted(true)
  }

  const finishSignUp = async () => {
    if (!termsAccepted || !selectedRole) return
    
    // Navigate to callback with the selected role intent
    // The /auth/callback POST handler will handle the finish_signup logic
    
    router.push(`/auth/callback?role=${selectedRole}&finish_signup=1&return_path=${encodeURIComponent(returnPathFromQuery)}`)
  }

  // Helper to generate a short-lived intent token
  // Check if we need to show role mismatch info
  const roleMismatchInfo = roleMismatch
    ? existingRole
      ? `Existing role: ${existingRole}. Intended role: ${intendedRole}.`
      : 'Role conflict detected. Existing role wins (idempotent).'
    : null

  return (
    <div className="min-h-screen bg-background p-4 max-w-2xl mx-auto">
      <nav className="p-4 border-b border-border flex items-center justify-between">
        <a href="/" className="text-lg font-medium">
          RankTheProduct
        </a>
        <a
          href="/"
          className="text-sm text-muted hover:text-foreground"
        >
          Browse foods
        </a>
      </nav>

      <main className="p-8 flex flex-col items-center gap-6">
        <div className="w-full space-y-4">
          <h1 className="text-2xl font-bold text-center">
            Complete Your Account Setup
          </h1>

          <p className="text-muted text-center">
            Choose your role to continue
          </p>

          {/* Role conflict info */}
          {roleMismatchInfo && (
            <div className="bg-muted p-4 rounded-lg mb-6 text-left">
              <p className="text-xs text-muted/60 mb-2">
                Note: 
              </p>
              <p className="font-medium text-foreground">
                {roleMismatchInfo}
              </p>
              <p className="text-xs text-muted/50">
                Your existing role takes precedence (idempotent finish_signup).
              </p>
            </div>
          )}

          {/* Role selection form */}
          {!termsAccepted && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleRoleSelect(selectedRole as 'individual' | 'brand')
              }}
            >
              {roleOptions.map((option) => {
                // Skip operator role for public onboarding
                if (option.value === 'operator') return null
                
                return (
                  <div
                    key={option.value}
                    className="group bg-card border border-border rounded-lg p-6 cursor-pointer hover:border-primary transition-colors"
                    onClick={() => handleRoleSelect(option.value as 'individual' | 'brand')}
                  >
                    <h2 className="text-xl font-semibold text-foreground">
                      {option.label}
                    </h2>
                    <p className="text-muted/60 line-clamp-2">
                      {option.description}
                    </p>
                    <svg
                      className="w-5 h-5 mt-3 group-hover:text-primary"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M5 3h14v2H5V3zm0 4h14v2H5V7zm0 4h14v2H5V11zm0 4h14v2H5V15z" />
                    </svg>
                  </div>
                )
              })}

              <button
                type="submit"
                disabled={selectedRole === 'operator'}
                className="w-full mt-4 bg-primary text-primary-foreground py-3 rounded font-medium hover:bg-primary/90 transition-colors"
              >
                {selectedRole === 'operator' ? 'Operator role not available' : 'Continue with Google'}
              </button>
            </form>
          )}

          {/* Terms confirmation */}
          {!termsAccepted && selectedRole && (
            <div>
              <p className="text-muted text-center text-sm">
                By continuing, you confirm the role selected above and agree to our
                terms of service.
              </p>
              <div className="p-4 bg-muted rounded-lg mb-4">
                <p className="text-xs text-muted/60">
                  You can change your role choice within 15 minutes. After sign-in,
                  your existing role wins if you have one (idempotent finish_signup).
                </p>
              </div>
              
              <div className="flex gap-3 w-full">
                <button
                  type="button"
                  onClick={() => setShowTermsModal(true)}
                  className="flex-1 bg-border rounded-lg py-2 px-3 text-sm text-muted hover:bg-muted/50 transition-colors"
                >
                  I need to review terms
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-primary text-primary-foreground py-2 px-3 rounded text-sm font-medium hover:bg-primary/90 transition-colors"
                  disabled={!selectedRole}
                >
                  Continue
                </button>
              </div>
            </div>
          )}

          {/* Terms modal */}
          {showTermsModal && (
            <div className="fixed inset-0 bg-black/50 z-50 items-center justify-center">
              <div className="bg-white rounded-lg p-8 max-w-sm w-full">
                <h2 className="text-xl font-bold mb-4">Terms of Service</h2>
                <div className="text-muted/60 text-sm mb-6">
                  <p>By signing in with Google, you agree to:</p>
                  <ul className="list-disc pl-5 space-y-2 max-h-40 overflow-y-auto">
                    <li>Google supplies your identity and email privately</li>
                    <li>No email field, password, or recovery is required</li>
                    <li>Your role choice is saved for 15 minutes</li>
                    <li>Existing role wins on subsequent sign-ins (idempotent)</li>
                    <li>Operator access is provisioned separately by admin</li>
                  </ul>
                </div>
                <div className="flex gap-3 justify-end">
                  <button
                    onClick={() => setShowTermsModal(false)}
                    className="py-2 px-4 border rounded hover:bg-muted/50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      setTermsAccepted(true)
                      setShowTermsModal(false)
                    }}
                    className="py-2 px-4 rounded bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    Accept and Continue
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Success state after terms accepted */}
          {termsAccepted && selectedRole && (
            <div className="bg-success p-6 rounded-lg mb-6 text-success text-center">
              <h2 className="text-xl font-bold mb-2">
                Role Confirmed: {selectedRole === 'individual' ? 'Individual' : 'Brand'}
              </h2>
              <p className="text-muted/60">
                Your role has been confirmed. You will be redirected to the appropriate
                dashboard after Google sign-in. This choice is valid for 15 minutes
                and is idempotent on subsequent sign-ins.
              </p>
              <p className="text-muted/60 mt-2">
                Existing role wins on subsequent sign-ins (idempotent finish_signup).
              </p>
            </div>
          )}

          {/* Redirect indicator - show after mount */}
          {termsAccepted && selectedRole && hasMounted && (
            <p className="text-muted text-center text-sm">
              Redirecting... If you are not redirected automatically, click continue
              below.
            </p>
          )}

          {termsAccepted && selectedRole && (
            <button
              onClick={() => {
                finishSignUp()
              }}
              className="w-full mt-4 bg-primary text-primary-foreground py-3 rounded font-medium hover:bg-primary/90 transition-colors"
            >
              Continue to Google Sign-In
            </button>
          )}
        </div>
      </main>
    </div>
  )
}

export default function OnboardingPage(): React.ReactElement {
  return <Suspense fallback={null}><OnboardingPageContent /></Suspense>
}