'use client'

/**
 * Brand Onboarding Page
 * 
 * Three-step path: Add or claim brand → Add product → Promote
 * 
 * Shows status, rejection reason and next action in the dashboard.
 * 
 * Features:
 * - Brand search: look up existing brands by normalized name
 * - New application: apply for a new brand with proof challenge
 * - Existing claim: claim an unowned existing brand record
 * - Copyable challenge code with seven-day expiry
 * - Conflict resolution for competing submissions
 * - Proof URL validation (HTTPS only, text-only)
 * - 10 submissions per day per owner limit
 * - Normalized duplicate detection
 */

import { useState, useEffect, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'

import { createSupabaseBrowserClient } from '@/lib/supabase/browser'

interface BrandApplicationFormData {
  name: string
  normalized_name: string
  market: string
  logo_path?: string
  proof_url: string
}

interface BrandSearchResult {
  id: string
  name: string
  normalized_name: string
  market: string
  owner?: string
  status: string
  is_owned_by_current_user: boolean
  has_pending_submission: boolean
}

export default function BrandOnboarding() {
  const searchParams = useSearchParams()
  const router = useRouter()

  // Parse mode from query params: 'new' or 'claim'
  const mode = searchParams.get('mode') || 'new'
  const brandId = searchParams.get('brandId')

  const [isLoading, setIsLoading] = useState(false)
  const [searchResults, setSearchResults] = useState<BrandSearchResult[]>([])
  const [showSearchResults, setShowSearchResults] = useState(false)
  const [selectedExistingBrand, setSelectedExistingBrand] = useState<BrandSearchResult | null>(null)
  const [challengeCode, setChallengeCode] = useState('')
  const [challengeExpiry, setChallengeExpiry] = useState('')

  // Form state
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<BrandApplicationFormData>({
    mode: 'onBlur',
    defaultValues: {
      name: '',
      normalized_name: '',
      market: 'global',
      logo_path: '',
      proof_url: '',
    },
  })

  // Generate a new challenge code (random 8-char alphanumeric)
  useEffect(() => {
    const generateChallenge = (): string => {
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
      let result = ''
      for (let i = 0; i < 8; i++) {
        result += chars[Math.floor(Math.random() * chars.length)]
      }
      return result
    }

    const expiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
    setChallengeCode(generateChallenge())
    setChallengeExpiry(expiry.toISOString())
  }, [])

  // Search for existing brands
  useEffect(() => {
    let timeoutId: NodeJS.Timeout
    if (isLoading) {
      clearTimeout(timeoutId)
      return
    }
    timeoutId = setTimeout(async () => {
      if (!register || !errors) return
      
      try {
        const supabase = createSupabaseBrowserClient()
        const normalized = register.normalized_name.trim().toLowerCase().replace(/\s+/g, ' ')
        
        if (normalized.length < 2) {
          setSearchResults([])
          setShowSearchResults(false)
          return
        }

        const { data, error } = await supabase
          .from('brands')
          .select('id, name, normalized_name, market, owner_id, status')
          .eq('normalized_name', normalized)
          .eq('market', register.market || 'global')

        if (error) throw error

        const results: BrandSearchResult[] = (data || []).map(brand => ({
          id: brand.id,
          name: brand.name,
          normalized_name: brand.normalized_name,
          market: brand.market,
          owner: brand.owner_id ? 'Owner' : undefined,
          status: brand.status,
          is_owned_by_current_user: false, // Simplified - will be checked on form submit
          has_pending_submission: false, // Will be checked separately if needed
        }))

        setSearchResults(results)
        setShowSearchResults(results.length > 0)
      } catch {
        setSearchResults([])
        setShowSearchResults(false)
      }
    }, 250)

    return () => clearTimeout(timeoutId)
  }, [register, isLoading, showSearchResults])

  // Handle form submission
  const onSubmit = async (data: BrandApplicationFormData) => {
    setIsLoading(true)
    try {
      // Normalize the brand name
      const normalized = data.normalized_name
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ')

      // Submit via API route
      const response = await fetch('/api/brand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.name,
          normalized_name: normalized,
          market: data.market,
          logo_path: data.logo_path,
          proof_url: data.proof_url,
        }),
      })
      
      const result = await response.json()
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to submit brand application')
      }

      // Navigate based on flow type
      if (result.flow === 'existing_claim') {
        // User claimed an existing brand - redirect to brand dashboard
        router.push(`/brand/${result.submission.id}`)
      } else {
        // New application - show success with challenge info
        // The challenge code and expiry are already set in the state
        // User can copy them
        alert(
          `Brand application submitted successfully!\n\n` +
          `Challenge Code: ${challengeCode}\n` +
          `Challenge Expires: ${new Date(challengeExpiry).toLocaleDateString()}\n\n` +
          `Share this challenge code with the brand's official website or social profile. ` +
          `The operator will verify the proof within 7 days.`
        )
        router.push('/')
      }
    } catch (error: any) {
      alert(error.message || 'Failed to submit brand application. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  // Handle search input change - debounced search
  const onSearchChange = useCallback((value: string) => {
    // Normalize on search
    const normalized = value.trim().toLowerCase().replace(/\s+/g, ' ')
    // Update form state
    reset({ 
      ...register, 
      normalized_name: normalized,
      name: data?.name || normalized.replace(/^./, c => c.toUpperCase() + c.toLowerCase())
    })
    setShowSearchResults(false)
  }, [register])

  // Handle selection of existing brand
  const handleSelectBrand = (brand: BrandSearchResult) => {
    setSelectedExistingBrand(brand)
    // Pre-fill the form with existing brand data
    reset({
      name: brand.name,
      normalized_name: brand.normalized_name,
      market: brand.market,
      logo_path: '',
      proof_url: '',
    })
    setShowSearchResults(false)
    setSelectedExistingBrand(null)
  }

  // Regenerate challenge code
  const regenerateChallenge = () => {
    const expiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    let result = ''
    for (let i = 0; i < 8; i++) {
      result += chars[Math.floor(Math.random() * chars.length)]
    }
    setChallengeCode(result)
    setChallengeExpiry(expiry.toISOString())
  }

  // Format challenge expiry for display
  const formatExpiry = (): string => {
    const date = new Date(challengeExpiry)
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString()
  }

  if (mode === 'claim' && brandId) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <h1 className="text-2xl font-bold mb-6">Claim Existing Brand</h1>
        
        <div className="bg-white p-6 rounded-lg shadow-md max-w-md mx-auto">
          <p className="text-gray-600 mb-4">
            You are claiming an existing brand record. This will submit a claim application
            for operator review. The first verified applicant becomes the brand owner.
          </p>
          
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Brand Name</label>
              <input
                {...register('name', { required: 'Brand name is required' })}
                value={register('name', { value: selectedExistingBrand?.name || '' })}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled
              />
              {errors.name && <p className="text-sm text-red-600">{errors.name.message}</p>}
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Normalized Name</label>
              <input
                {...register('normalized_name', { required: 'Normalized name is required' })}
                value={register('normalized_name', { value: selectedExistingBrand?.normalized_name || '' })}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled
              />
              {errors.normalized_name && <p className="text-sm text-red-600">{errors.normalized_name.message}</p>}
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Market</label>
              <select
                {...register('market', { required: 'Market is required' })}
                value={register('market', { value: selectedExistingBrand?.market || 'global' })}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="global">Global</option>
                <option value="in">India</option>
              </select>
              {errors.market && <p className="text-sm text-red-600">{errors.market.message}</p>}
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Official HTTPS URL</label>
              <input
                {...register('proof_url', { 
                  required: 'Proof URL is required',
                  pattern: /^https:\/\//i,
                  promptMessage: 'Must start with https://'
                })}
                value={register('proof_url', { value: '' })}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="https://example.com"
              />
              {errors.proof_url && <p className="text-sm text-red-600">{errors.proof_url.message}</p>}
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Logo (optional)</label>
              <input
                {...register('logo_path')}
                value={register('logo_path', { value: selectedExistingBrand?.logo_path || '' })}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Logo path or URL"
                type="text"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Challenge Code</label>
              <div className="bg-gray-100 p-3 rounded">
                <span className="font-mono text-blue-600">{challengeCode}</span>
                <button
                  onClick={regenerateChallenge}
                  className="mt-2 text-xs text-blue-500 hover:underline"
                >
                  Regenerate
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Valid for 7 days: {formatExpiry()}
              </p>
            </div>
            
            <button
              type="submit"
              className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700"
            >
              Submit Claim Application
            </button>
          </form>
        </div>
      </div>
    )
  }

  // New application mode or search mode
  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <h1 className="text-2xl font-bold mb-6">
        {mode === 'claim' ? 'Claim Existing Brand' : 'Brand Application'}
      </h1>
      
      {/* Search section for existing brands */}
      {mode === 'new' && (
        <div className="mb-6 bg-white p-4 rounded-lg shadow-sm mb-6">
          <div className="flex gap-2">
            <input
              {...register('normalized_name', { 
                required: 'Brand name is required',
                minLength: { value: 2, message: 'Must be at least 2 characters' },
                maxLength: { value: 80, message: 'Must be at most 80 characters' }
              })}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search for existing brand name..."
              className="flex-1 px-3 py-2 border border-gray-300 rounded-l focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled
            />
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="px-4 py-2 border border-gray-300 rounded-r bg-blue-50 text-blue-600 hover:bg-blue-100"
            >
              Search
            </button>
          </div>
          
          {showSearchResults && searchResults.length > 0 && (
            <div className="mt-3 max-h-40 overflow-y-auto">
              {searchResults.map((result, index) => (
                <div
                  key={index}
                  onClick={() => handleSelectBrand(result)}
                  className="px-3 py-2 cursor-pointer hover:bg-gray-100 rounded"
                >
                  <span className="font-medium">{result.name}</span>
                  <span className="text-xs text-gray-500 ml-2">({result.market})</span>
                  {result.is_owned_by_current_user && (
                    <span className="text-green-600 ml-2">· Owned by you</span>
                  )}
                  {!result.is_owned_by_current_user && result.has_pending_submission && (
                    <span className="text-yellow-600 ml-2">· Pending submission</span>
                  )}
                </div>
              ))}
            </div>
          )}
          
          {searchResults.length === 0 && showSearchResults && (
            <p className="mt-2 text-sm text-gray-500">
              No existing brands found. Submit a new application below.
            </p>
          )}
        </div>
      )}

      {/* Application form */}
      <form onSubmit={handleSubmit(onSubmit)} className="bg-white p-6 rounded-lg shadow-md max-w-md mx-auto">
        
        {/* Brand name - auto-capitalized */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Brand Name</label>
          <input
            {...register('name', { 
              required: 'Brand name is required',
              minLength: { value: 2, message: 'Must be at least 2 characters' },
              maxLength: { value: 80, message: 'Must be at most 80 characters' }
            })}
            onChange={(e) => {
              // Auto-normalize: update normalized_name when name changes
              const val = e.target.value.trim()
              const normalized = val.toLowerCase().replace(/\s+/g, ' ')
              reset({ ...register, normalized_name: normalized })
            }}
            value={register('name', { value: '' }).value || ''}
            className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="e.g., Example Foods"
          />
          {errors.name && <p className="text-sm text-red-600">{errors.name.message}</p>}
        </div>
        
        {/* Normalized name (hidden, computed) */}
        <input
          {...register('normalized_name', { 
            required: 'Normalized name is required',
            minLength: { value: 2, message: 'Must be at least 2 characters' },
            maxLength: { value: 80, message: 'Must be at most 80 characters' }
          })}
          value={register('normalized_name', { value: '' }).value || ''}
          className="hidden"
        />
        
        {/* Market */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Market</label>
          <select
            {...register('market', { required: 'Market is required' })}
            value={register('market', { value: 'global' })}
            className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="global">Global</option>
            <option value="in">India</option>
          </select>
          {errors.market && <p className="text-sm text-red-600">{errors.market.message}</p>}
        </div>
        
        {/* Proof URL */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Official HTTPS URL</label>
          <input
            {...register('proof_url', { 
              required: 'Proof URL is required',
              pattern: { value: /^https:\/\//i, message: 'Must start with https://' },
              required: true
            })}
            value={register('proof_url', { value: '' }).value || ''}
            className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="https://example.com or https://twitter.com/example"
            aria-describedby="proof-url-help"
          />
          <p id="proof-url-help" className="mt-1 text-xs text-gray-500">
            Share the official website or established social profile URL. Server validates format only —
            no fetching occurs. Must use HTTPS.
          </p>
          {errors.proof_url && <p className="text-sm text-red-600">{errors.proof_url.message}</p>}
        </div>
        
        {/* Logo (optional) */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Logo (optional)</label>
          <input
            {...register('logo_path')}
            value={register('logo_path', { value: '' }).value || ''}
            className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Logo path or URL (optional)"
            type="text"
          />
          <p className="mt-1 text-xs text-gray-500">
            Optional. Will be added to the brand profile after T15.
          </p>
        </div>
        
        {/* Challenge code section */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Challenge Code</label>
          <div className="bg-gray-100 p-3 rounded">
            <span className="font-mono text-blue-600">{challengeCode}</span>
            <button
              onClick={regenerateChallenge}
              className="mt-2 text-xs text-blue-500 hover:underline"
            >
              Regenerate
            </button>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Valid for 7 days: {formatExpiry()}
          </p>
          <p className="mt-2 text-xs text-gray-500">
            Copy this code and share it with the brand's official website or social profile. 
            The operator will check this proof during verification.
          </p>
        </div>
        
        {/* Submit button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {isLoading ? 'Submitting...' : 'Submit Brand Application'}
        </button>
      </form>
      
      {/* Competing submission notice */}
      {showSearchResults && searchResults.some(r => !r.is_owned_by_current_user && r.has_pending_submission) && (
        <div className="mt-4 p-3 bg-yellow-100 border-l-4 border-yellow-500 rounded text-sm">
          <p className="text-yellow-800">
            Note: Another applicant may be submitting for this brand simultaneously. Your application
            will be queued for operator review. The first verified applicant will become the owner.
          </p>
        </div>
      )}
    </div>
  )
}