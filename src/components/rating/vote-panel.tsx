'use client'

/**
 * T12 · Rate voting panel.
 *
 * Ten numbered score buttons with no default for a first vote, explicit
 * "Have you tried this product?" confirmation, Save / Update / Remove with
 * unrate confirmation dialog, private favourite toggle, duplicate-submission
 * locking, selection preservation on recoverable errors, expired-session
 * intent storage (never auto-submits after Google return) and authoritative
 * result refresh after every mutation.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ScoreSelector } from './score-selector'
import { VoteResults } from './vote-results'
import { ConfirmDialog } from './confirm-dialog'
import {
  VOTE_INTENT_STORAGE_KEY,
  createVoteIntent,
  deserializeVoteIntent,
  isRecoverableVoteError,
  serializeVoteIntent,
  type PersonalAccountType,
  type ProductRatingDetails,
  type VoteActionIntent,
  type VoteIntent,
} from '@/lib/domain/rating-interaction'
import type { VoteErrorCode, VoteMutationResult } from '@/lib/domain/votes'

type PendingAction = VoteActionIntent | 'favourite' | null

interface PanelError {
  code: VoteErrorCode
  message: string
  retryAfterSeconds: number | null
  requestId: string | null
}

interface VotePanelProps {
  product: ProductRatingDetails
  accountType: PersonalAccountType
  isAuthenticated: boolean
  isActiveIndividual: boolean
  fromGoogleReturn?: boolean
}

const KNOWN_ERROR_CODES: VoteErrorCode[] = [
  'LOGIN_REQUIRED',
  'FORBIDDEN',
  'INVALID_INPUT',
  'UNAVAILABLE',
  'VOTING_DISABLED',
  'RATE_LIMITED',
  'RETRYABLE',
]

function normalizeErrorPayload(body: unknown, status: number, fallbackId: string): PanelError {
  const payload = (body ?? {}) as Record<string, unknown>
  const rawCode = String(payload.code ?? '')
  const code: VoteErrorCode = KNOWN_ERROR_CODES.includes(rawCode as VoteErrorCode)
    ? (rawCode as VoteErrorCode)
    : status === 401
      ? 'LOGIN_REQUIRED'
      : status === 403
        ? 'FORBIDDEN'
        : status === 429
          ? 'RATE_LIMITED'
          : 'RETRYABLE'
  const retryAfter = Number(payload.retry_after_seconds)
  return {
    code,
    message: typeof payload.message === 'string' && payload.message.length > 0
      ? payload.message
      : 'We could not complete that action. Please try again.',
    retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
    requestId: typeof payload.request_id === 'string' ? payload.request_id : fallbackId,
  }
}

function applyRefresh(results: ProductRatingDetails, payload: VoteMutationResult): ProductRatingDetails {
  if (!payload.ok) return results
  return {
    ...results,
    my_vote: payload.my_vote,
    vote_count: payload.vote_count ?? results.vote_count,
    weighted_score: payload.weighted_score ?? results.weighted_score,
    ordinary_mean: payload.ordinary_mean ?? results.ordinary_mean,
    is_provisional: payload.is_provisional ?? results.is_provisional,
    display_text: payload.display_text ?? results.display_text,
    global_rank: payload.global_rank ?? results.global_rank,
    distribution: payload.distribution.length > 0 ? payload.distribution : results.distribution,
  }
}

export function VotePanel({
  product,
  accountType,
  isAuthenticated,
  isActiveIndividual,
  fromGoogleReturn = false,
}: VotePanelProps): React.ReactElement {
  const router = useRouter()
  const returnPath = `/p/${product.product_id}/vote`

  const [results, setResults] = useState<ProductRatingDetails>(product)
  const [selectedScore, setSelectedScore] = useState<number | null>(product.my_vote)
  const [tried, setTried] = useState<boolean>(product.my_vote !== null)
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const pendingRef = useRef<PendingAction>(null)
  const [error, setError] = useState<PanelError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<boolean>(false)
  const [sessionExpired, setSessionExpired] = useState<boolean>(false)
  const [offline, setOffline] = useState<boolean>(false)
  const [retryAfter, setRetryAfter] = useState<number>(0)
  const statusRef = useRef<HTMLDivElement>(null)

  const lock = (action: PendingAction): boolean => {
    if (pendingRef.current !== null) return false
    pendingRef.current = action
    setPendingAction(action)
    return true
  }
  const unlock = (): void => {
    pendingRef.current = null
    setPendingAction(null)
  }

  // Restore a saved pending selection after Google sign-in or an expired session.
  // The intent is consumed once and is never auto-submitted.
  useEffect(() => {
    let raw: string | null = null
    try {
      raw = window.sessionStorage.getItem(VOTE_INTENT_STORAGE_KEY)
      window.sessionStorage.removeItem(VOTE_INTENT_STORAGE_KEY)
    } catch {
      raw = null
    }
    const intent = deserializeVoteIntent(raw)
    if (intent && intent.productId === product.product_id) {
      setSelectedScore(intent.score)
      setTried(intent.tried)
      if (!isAuthenticated) setSessionExpired(true)
      if (fromGoogleReturn && isAuthenticated) {
        setNotice('Signed in with Google. Your selection is restored — review and confirm to submit it.')
      }
    } else if (fromGoogleReturn && isAuthenticated) {
      setNotice('Signed in with Google. Choose a score and confirm before saving your rating.')
    }
  }, [product.product_id, isAuthenticated, fromGoogleReturn])

  useEffect(() => {
    const updateOnline = (): void => setOffline(!navigator.onLine)
    updateOnline()
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    return () => {
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
    }
  }, [])

  useEffect(() => {
    if (retryAfter <= 0) return
    const timer = window.setInterval(() => {
      setRetryAfter((current) => (current <= 1 ? 0 : current - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [retryAfter])

  const savePendingIntent = useCallback((action: VoteActionIntent): void => {
    const intent: VoteIntent = createVoteIntent({
      productId: product.product_id,
      score: action === 'remove' ? results.my_vote : selectedScore,
      tried,
      action,
      returnPath,
    })
    try {
      window.sessionStorage.setItem(VOTE_INTENT_STORAGE_KEY, serializeVoteIntent(intent))
    } catch {
      // Storage unavailable; selection remains in component state.
    }
  }, [product.product_id, results.my_vote, selectedScore, tried, returnPath])

  const handleFailure = useCallback((panelError: PanelError, action: VoteActionIntent): void => {
    setError(panelError)
    setNotice(null)

    if (panelError.code === 'LOGIN_REQUIRED' || !isAuthenticated) {
      savePendingIntent(action)
      setSessionExpired(true)
    }
    if (panelError.code === 'RATE_LIMITED' && panelError.retryAfterSeconds) {
      setRetryAfter(panelError.retryAfterSeconds)
    }
    // Selection and tried confirmation are intentionally kept on all errors.
  }, [isAuthenticated, savePendingIntent])

  const handleOfflineFailure = useCallback((action: VoteActionIntent): void => {
    setOffline(true)
    setError({
      code: 'RETRYABLE',
      message: 'You appear to be offline. Your selection has been kept — retry when your connection returns.',
      retryAfterSeconds: null,
      requestId: null,
    })
    savePendingIntent(action)
  }, [savePendingIntent])

  const submitVote = useCallback(async (action: 'save' | 'update'): Promise<void> => {
    if (!lock(action)) return
    setError(null)
    setNotice(null)

    if (!isAuthenticated) {
      unlock()
      savePendingIntent(action)
      setSessionExpired(true)
      setError({
        code: 'LOGIN_REQUIRED',
        message: 'Please sign in with Google to rate products. Your selection will be kept.',
        retryAfterSeconds: null,
        requestId: null,
      })
      return
    }

    if (!isActiveIndividual) {
      unlock()
      setError({
        code: 'FORBIDDEN',
        message: 'This account type cannot rate products. Use an active individual account.',
        retryAfterSeconds: null,
        requestId: null,
      })
      return
    }

    if (selectedScore === null) {
      unlock()
      setError({
        code: 'INVALID_INPUT',
        message: 'Choose a score from 1 (Disliked) to 10 (Loved) before saving.',
        retryAfterSeconds: null,
        requestId: null,
      })
      return
    }

    if (!tried) {
      unlock()
      setError({
        code: 'INVALID_INPUT',
        message: 'Please confirm you have tried this product before rating it.',
        retryAfterSeconds: null,
        requestId: null,
      })
      return
    }

    if (!navigator.onLine) {
      unlock()
      handleOfflineFailure(action)
      return
    }

    try {
      const response = await fetch('/api/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.product_id, score: selectedScore, tried: true }),
      })
      const body = (await response.json()) as VoteMutationResult
      if (!response.ok || !body.ok) {
        unlock()
        handleFailure(normalizeErrorPayload(body, response.status, ''), action)
        return
      }

      setResults((current) => applyRefresh(current, body))
      setSessionExpired(false)
      setOffline(false)
      setRetryAfter(0)
      setNotice(body.message)
      try { window.sessionStorage.removeItem(VOTE_INTENT_STORAGE_KEY) } catch { /* ignore */ }
      unlock()
      router.refresh()
      statusRef.current?.focus()
    } catch {
      unlock()
      handleOfflineFailure(action)
    }
  }, [
    isAuthenticated,
    isActiveIndividual,
    selectedScore,
    tried,
    product.product_id,
    savePendingIntent,
    handleOfflineFailure,
    handleFailure,
    router,
  ])

  const submitRemoval = useCallback(async (): Promise<void> => {
    if (!lock('remove')) return
    setError(null)
    setNotice(null)

    if (!isAuthenticated) {
      unlock()
      setConfirmRemove(false)
      savePendingIntent('remove')
      setSessionExpired(true)
      setError({
        code: 'LOGIN_REQUIRED',
        message: 'Please sign in with Google to remove your rating.',
        retryAfterSeconds: null,
        requestId: null,
      })
      return
    }

    if (!isActiveIndividual) {
      unlock()
      setConfirmRemove(false)
      setError({
        code: 'FORBIDDEN',
        message: 'This account type cannot remove ratings.',
        retryAfterSeconds: null,
        requestId: null,
      })
      return
    }

    if (!navigator.onLine) {
      unlock()
      setConfirmRemove(false)
      handleOfflineFailure('remove')
      return
    }

    try {
      const response = await fetch(`/api/votes/remove?productId=${encodeURIComponent(product.product_id)}`, {
        method: 'DELETE',
      })
      const body = (await response.json()) as VoteMutationResult
      if (!response.ok || !body.ok) {
        unlock()
        setConfirmRemove(false)
        handleFailure(normalizeErrorPayload(body, response.status, ''), 'remove')
        return
      }

      setResults((current) => applyRefresh(current, body))
      setSelectedScore(null)
      setTried(false)
      setRetryAfter(0)
      setNotice(body.message)
      setConfirmRemove(false)
      unlock()
      router.refresh()
      statusRef.current?.focus()
    } catch {
      unlock()
      setConfirmRemove(false)
      handleOfflineFailure('remove')
    }
  }, [
    isAuthenticated,
    isActiveIndividual,
    product.product_id,
    savePendingIntent,
    handleOfflineFailure,
    handleFailure,
    router,
  ])

  const toggleFavourite = useCallback(async (): Promise<void> => {
    if (!lock('favourite')) return
    setError(null)
    const nextValue = !results.is_favourite
    try {
      const response = await fetch('/api/favourites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.product_id, favourite: nextValue }),
      })
      const body = (await response.json()) as Record<string, unknown>
      if (!response.ok || body.ok !== true) {
        unlock()
        setError(normalizeErrorPayload(body, response.status, ''))
        return
      }
      setResults((current) => ({ ...current, is_favourite: nextValue }))
      setNotice(typeof body.message === 'string' ? body.message : 'Your favourites are up to date.')
      unlock()
      router.refresh()
    } catch {
      unlock()
      setError({
        code: 'RETRYABLE',
        message: 'We could not update your favourites right now. Please try again.',
        retryAfterSeconds: null,
        requestId: null,
      })
    }
  }, [lock, results.is_favourite, product.product_id, router])

  const existingVote = results.my_vote !== null
  const busy = pendingAction !== null
  const canSubmit =
    !busy &&
    results.voting_enabled &&
    isActiveIndividual &&
    selectedScore !== null &&
    tried &&
    retryAfter === 0 &&
    !offline
  const scoreChanged = existingVote && selectedScore !== results.my_vote

  return (
    <div className="space-y-5" aria-busy={busy}>
      <VoteResults
        displayText={results.display_text}
        voteCount={results.vote_count}
        weightedScore={results.weighted_score}
        ordinaryMean={results.ordinary_mean}
        globalRank={results.global_rank}
        isProvisional={results.is_provisional}
        distribution={results.distribution}
        myVote={results.my_vote}
      />

      <section aria-labelledby="rate-heading" className="rounded-lg border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="rate-heading" className="text-lg font-semibold text-foreground">Rate this product</h2>
          <button
            type="button"
            onClick={() => { void toggleFavourite() }}
            disabled={busy || !isActiveIndividual}
            aria-pressed={results.is_favourite}
            className="rounded-md border border-border px-3 py-1.5 text-sm text-foreground hover:border-primary disabled:opacity-50"
          >
            {results.is_favourite ? '★ Saved to favourites' : '☆ Save to favourites'}
          </button>
        </div>

        <p className="mt-1 text-sm text-muted">
          {existingVote
            ? `Your current rating is ${results.my_vote}/10. Choose another number to update it, or remove it.`
            : 'Choose one number from 1 (Disliked) to 10 (Loved). No score is selected until you choose one.'}
        </p>

        {!results.voting_enabled && (
          <p className="mt-3 rounded-md bg-muted/20 p-3 text-sm text-foreground" role="status">
            Voting is temporarily paused. Your selection will be kept for later.
          </p>
        )}

        <div className="mt-4">
          <p id="score-prompt" className="mb-2 text-sm font-medium text-foreground">
            Your score <span className="text-muted">(required)</span>
          </p>
          <ScoreSelector
            selectedScore={selectedScore}
            onSelect={setSelectedScore}
            disabled={busy || !results.voting_enabled}
            labelledBy="score-prompt"
          />
          <p className="mt-2 text-xs text-muted" aria-live="polite">
            {selectedScore === null
              ? 'No score selected.'
              : `Selected: ${selectedScore} of 10, ${selectedScore === 1 ? 'Disliked' : selectedScore === 10 ? 'Loved' : ''}`.trim()}
          </p>
        </div>

        <div className="mt-4">
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={tried}
              disabled={busy || !results.voting_enabled}
              onChange={(event) => setTried(event.target.checked)}
              className="mt-0.5 h-4 w-4"
              aria-describedby="tried-help"
            />
            <span>
              Have you tried this product?
              <span id="tried-help" className="block text-xs text-muted">
                Only rate foods you have personally tried. Confirmation is required to save or update.
              </span>
            </span>
          </label>
        </div>

        <div ref={statusRef} tabIndex={-1} aria-live="polite" className="mt-4 space-y-2 focus:outline-none">
          {notice && (
            <p className="rounded-md border border-border bg-muted/10 p-3 text-sm text-foreground" data-testid="vote-notice">
              {notice}
            </p>
          )}
          {error && (
            <div role="alert" className="rounded-md border border-border bg-muted/10 p-3 text-sm text-foreground" data-testid="vote-error">
              <p>{error.message}</p>
              {isRecoverableVoteError(error.code) && selectedScore !== null && (
                <p className="mt-1 text-xs text-muted">
                  Your selection ({selectedScore}/10) has been kept.
                </p>
              )}
              {error.code === 'LOGIN_REQUIRED' && (
                <Link
                  href={`/login?return_url=${encodeURIComponent(returnPath)}&product_id=${encodeURIComponent(product.product_id)}`}
                  className="mt-2 inline-block font-medium underline"
                >
                  Sign in with Google to continue
                </Link>
              )}
            </div>
          )}
          {offline && (
            <p role="status" className="text-xs text-muted" data-testid="offline-status">
              Offline — your selection is saved locally. Retry when connected.
            </p>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          {!existingVote ? (
            <button
              type="button"
              onClick={() => { void submitVote('save') }}
              disabled={!canSubmit}
              aria-busy={pendingAction === 'save'}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pendingAction === 'save' ? 'Saving…' : 'Save rating'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => { void submitVote('update') }}
                disabled={!canSubmit || !scoreChanged}
                aria-busy={pendingAction === 'update'}
                className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pendingAction === 'update' ? 'Updating…' : 'Update rating'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                disabled={busy || !results.voting_enabled}
                className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:border-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                Remove rating
              </button>
            </>
          )}
          {sessionExpired && (
            <Link href={`/login?return_url=${encodeURIComponent(returnPath)}`} className="text-sm underline">
              Sign in again
            </Link>
          )}
          {retryAfter > 0 && (
            <span className="text-xs text-muted" data-testid="retry-countdown">
              Try again in {retryAfter} seconds.
            </span>
          )}
        </div>

        <p className="mt-4 text-xs text-muted">
          {accountType === 'guest'
            ? 'Ratings are private to your Google account. Your selection is kept if your session expires.'
            : accountType !== 'individual'
              ? 'You are signed in with a non-individual account. Switch to an individual account to rate.'
              : 'Your ratings and favourites are private. No voter identities are shown publicly.'}
        </p>
      </section>

      <ConfirmDialog
        open={confirmRemove}
        title="Remove your rating?"
        description="Your rating will be removed from the community score and your private history. This does not remove favourites."
        confirmLabel="Remove rating"
        pending={pendingAction === 'remove'}
        onConfirm={() => { void submitRemoval() }}
        onCancel={() => setConfirmRemove(false)}
      />
    </div>
  )
}
