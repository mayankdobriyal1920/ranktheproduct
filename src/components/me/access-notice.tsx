/** Private area access notices for guests and non-individual accounts. */

import Link from 'next/link'
import type { PersonalAccountType } from '@/lib/domain/rating-interaction'

interface AccessNoticeProps {
  accountType: PersonalAccountType
  returnPath: string
}

export function AccessNotice({ accountType, returnPath }: AccessNoticeProps): React.ReactElement {
  const isGuest = accountType === 'guest'
  return (
    <div className="mx-auto max-w-2xl space-y-3 p-6">
      <h1 className="text-2xl font-bold text-foreground">
        {isGuest ? 'Sign in to view your private area' : 'Individual account required'}
      </h1>
      <p className="text-sm text-muted">
        {isGuest
          ? 'Use Google sign-in to access your private ratings, favourites and discovery.'
          : 'This private area is available to active individual accounts. Brand and operator accounts cannot rate products or view personal history.'}
      </p>
      <div className="flex gap-4 text-sm underline">
        {isGuest && <Link href={`/login?return_url=${encodeURIComponent(returnPath)}`}>Sign in with Google</Link>}
        <Link href="/">Browse rankings</Link>
        <Link href="/account">Account</Link>
      </div>
    </div>
  )
}
