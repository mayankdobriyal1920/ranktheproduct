/** /account · Account type, sign out, deletion request and own votes (T12). */

import { redirect } from 'next/navigation'
import { AccountView } from '@/components/account/account-view'
import { getSessionSnapshot } from '@/lib/server/rating-data'
import { myVotesAction } from '@/lib/server/vote-actions'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Account · RankTheProduct',
  robots: { index: false, follow: false },
}

export default async function AccountPage(): Promise<React.ReactElement> {
  const session = await getSessionSnapshot()
  if (!session.isAuthenticated) redirect('/login?return_url=%2Faccount')

  const history = session.isActiveIndividual ? await myVotesAction() : null
  return (
    <AccountView
      accountType={session.accountType}
      isActiveIndividual={session.isActiveIndividual}
      isDeletionRequested={session.isDeletionRequested}
      votes={history?.ok ? history.votes : []}
    />
  )
}
