'use client'

/**
 * /account · Account type, sign out, deletion request and own votes.
 * Unsupported actions state the account type needed.
 */

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ConfirmDialog } from '@/components/rating/confirm-dialog'
import { SignOutButton } from '@/components/auth/sign-out-button'
import { PrivateNav } from '@/components/me/private-nav'
import type { PersonalAccountType } from '@/lib/domain/rating-interaction'
import type { MyVoteHistoryItem } from '@/lib/domain/votes'

interface AccountViewProps {
  accountType: PersonalAccountType
  isActiveIndividual: boolean
  isDeletionRequested: boolean
  votes: MyVoteHistoryItem[]
}

export function AccountView({
  accountType,
  isActiveIndividual,
  isDeletionRequested: initialDeletionRequested,
  votes,
}: AccountViewProps): React.ReactElement {
  const router = useRouter()
  const [confirmDeletion, setConfirmDeletion] = useState<boolean>(false)
  const [deletionRequested, setDeletionRequested] = useState<boolean>(initialDeletionRequested)
  const [pending, setPending] = useState<boolean>(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submitDeletion = useCallback(async (): Promise<void> => {
    if (pending) return
    setPending(true)
    setError(null)
    setNotice(null)
    try {
      const response = await fetch('/api/account/deletion', { method: 'POST' })
      const body = (await response.json()) as Record<string, unknown>
      if (!response.ok || body.ok !== true) {
        setError(typeof body.message === 'string' ? body.message : 'Could not record your deletion request.')
        return
      }
      setDeletionRequested(true)
      setConfirmDeletion(false)
      setNotice(typeof body.message === 'string' ? body.message : 'Your deletion request has been received.')
      router.refresh()
    } catch {
      setError('You appear to be offline. Your deletion request has not been submitted.')
    } finally {
      setPending(false)
    }
  }, [pending, router])

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Account</h1>
        <p className="text-sm text-muted">Your account type, private ratings and account controls.</p>
      </header>
      <PrivateNav />

      <section aria-labelledby="account-type-heading" className="rounded-lg border border-border p-4">
        <h2 id="account-type-heading" className="text-lg font-semibold text-foreground">Account type</h2>
        <p className="mt-1 text-sm text-foreground" data-testid="account-type">
          {accountType === 'individual'
            ? 'Individual — rate products, save favourites and view your private history.'
            : accountType === 'brand'
              ? 'Brand — list and promote products.'
              : accountType === 'operator'
                ? 'Operator — administration and moderation.'
                : 'Guest — no account yet.'}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <SignOutButton />
          {isActiveIndividual && (
            <button
              type="button"
              onClick={() => setConfirmDeletion(true)}
              disabled={deletionRequested || pending}
              className="text-sm text-muted underline hover:text-foreground disabled:opacity-50"
            >
              {deletionRequested ? 'Deletion requested' : 'Request account deletion'}
            </button>
          )}
        </div>
        {deletionRequested && (
          <p className="mt-3 text-sm text-foreground" role="status">
            New rating and favourite activity is paused while your deletion request is reviewed.
          </p>
        )}
        {!isActiveIndividual && accountType !== 'guest' && (
          <p className="mt-3 text-sm text-muted">
            Personal ratings, favourites and self-service deletion require an active individual account.
            Brand and operator accounts use the operator support process instead.
          </p>
        )}
        <div aria-live="polite" className="mt-3 space-y-2">
          {notice && <p className="text-sm text-foreground">{notice}</p>}
          {error && <p role="alert" className="text-sm text-foreground">{error}</p>}
        </div>
      </section>

      <section aria-labelledby="own-votes-heading" className="space-y-3">
        <h2 id="own-votes-heading" className="text-lg font-semibold text-foreground">Your own votes</h2>
        {!isActiveIndividual ? (
          <p className="rounded-lg border border-border p-4 text-sm text-muted">
            {accountType === 'guest'
              ? 'Sign in with Google as an individual to see your own votes.'
              : 'Only individual accounts have personal votes.'}
          </p>
        ) : votes.length === 0 ? (
          <p className="rounded-lg border border-border p-4 text-sm text-muted">
            You have not submitted any ratings yet. <Link href="/me/discover" className="underline">Discover products</Link>
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border" role="list">
            {votes.map((vote) => (
              <li key={vote.product_id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <div>
                  <Link href={`/p/${vote.product_id}`} className="font-medium text-foreground hover:underline">
                    {vote.product_name}
                  </Link>
                  <p className="text-xs text-muted">{vote.brand_name} · {vote.category}</p>
                </div>
                <span className="font-semibold text-foreground">{vote.score}/10</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirmDeletion}
        title="Request account deletion?"
        description="New ratings and favourites will be paused immediately. Your votes, favourites and identity will be removed under the privacy process."
        confirmLabel="Request deletion"
        pending={pending}
        onConfirm={() => { void submitDeletion() }}
        onCancel={() => setConfirmDeletion(false)}
      />
    </div>
  )
}
