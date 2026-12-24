/**
 * Login Page
 * 
 * Offers "Individual — rate products" and "Brand — list and promote products"
 * role selection, followed by "Continue with Google". Existing users can sign
 * in directly. Remember intended role and safe internal destination for 15 minutes.
 * No email field, password, recovery, phone or guest voting. Explain that Google
 * supplies identity and email privately.
 */

"use client"

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

interface RoleOption {
  value: 'individual' | 'brand' | 'operator'
  label: string
  description: string
}

function LoginPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [showRoleSelection, setShowRoleSelection] = useState(true)
  const [selectedRole, setSelectedRole] = useState<'individual' | 'brand' | 'operator'>(
    'individual'
  )
  const [returnPath, setReturnPath] = useState<string>('/')
  const [showTerms, setShowTerms] = useState(false)

  // Check for existing intent token in sessionStorage or URL
  useEffect(() => {
    // Try to get return path from query params first
    const urlReturnPath = searchParams.get('return_url')
    if (urlReturnPath) {
      setReturnPath(urlReturnPath)
    }
  }, [searchParams])

  const roleOptions: RoleOption[] = [
    {
      value: 'individual',
      label: 'Individual — rate products',
      description:
        'Sign in to rate foods you have tried, save favourites, and discover unrated products.',
    },
    {
      value: 'brand',
      label: 'Brand — list and promote products',
      description:
        'Sign in to apply for a brand, add products, and request sponsored placement.',
    },
    // Operator role is not available through the public sign-in flow;
    // operator access is provisioned by trusted database migration using a verified Google account UUID.
  ]

  const handleRoleSelect = (role: 'individual' | 'brand') => {
    setSelectedRole(role)
    setShowRoleSelection(false)
    
    // Store role intent in sessionStorage with 15-minute TTL
    const intentData = {
      role,
      timestamp: Date.now(),
    }
    sessionStorage.setItem('user_role_intent', JSON.stringify(intentData))
    
    // Navigate to Google sign-in
    router.push(`/auth/callback?role=${role}&return_url=${encodeURIComponent(returnPath)}`)
  }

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
        {showRoleSelection && roleOptions.length > 0 ? (
          <div className="w-full space-y-4">
            <h1 className="text-2xl font-bold text-center">
              Welcome to RankTheProduct
            </h1>

            <p className="text-muted text-center">
              Sign in with Google to continue
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                // User clicked continue without role selection - default to individual
                handleRoleSelect('individual')
              }}
            >
              {roleOptions.map((option) => (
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
              ))}

              <button
                type="submit"
                className="w-full mt-4 bg-primary text-primary-foreground py-3 rounded font-medium hover:bg-primary/90 transition-colors"
                disabled={showTerms}
              >
                {showTerms ? 'Continuing...' : 'Continue with Google'}
              </button>
            </form>

            {/* Terms disclosure */}
            <div className="text-center text-xs text-muted/50 mt-2">
              By continuing, you agree that Google supplies your identity and email
              privately. No email field, password, or recovery is required.
            </div>
          </div>
        ) : (
          // After role selection - show Google sign button
          <div className="w-full space-y-4">
            <h1 className="text-2xl font-bold text-center">
              Confirm Your Role
            </h1>

            <p className="text-muted text-center">
              You selected: <strong className="text-foreground">
                {selectedRole === 'individual'
                  ? 'Individual — rate products'
                  : selectedRole === 'brand'
                  ? 'Brand — list and promote products'
                  : 'Operator'}
              </strong>
            </p>

            <p className="text-muted text-center text-sm">
              This role choice is saved for 15 minutes. You can change it within
              that window before signing in with Google.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                // Save terms and proceed to Google sign-in
                setShowTerms(true)
              }}
            >
              <div className="p-4 bg-muted rounded-lg mb-4">
                <p className="text-xs text-muted/60">
                  By signing in with Google, you agree to our terms of service and
                  confirm the role selected above. Google will provide your identity
                  and primary email address privately. No password or recovery options
                  are needed.
                </p>
              </div>

              <button
                type="submit"
                className="w-full bg-primary text-primary-foreground py-3 rounded font-medium hover:bg-primary/90 transition-colors"
                disabled={!showTerms}
              >
                Confirm and Continue with Google
              </button>
            </form>

            {/* Role change window notice */}
            <div className="text-center text-xs text-muted/50 mt-4">
              Role choice valid for 15 minutes from selection. Existing role wins on
              subsequent sign-ins (idempotent finish_signup).
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default function LoginPage(): React.ReactElement {
  return <Suspense fallback={null}><LoginPageContent /></Suspense>
}