/** /me · Private individual dashboard (T12). */

import { redirect } from 'next/navigation'
import { AccessNotice } from '@/components/me/access-notice'
import { PersonalDashboard } from '@/components/me/personal-dashboard'
import { getPersonalDashboardBundle, getSessionSnapshot } from '@/lib/server/rating-data'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'My ratings · RankTheProduct',
  robots: { index: false, follow: false },
}

export default async function MePage(): Promise<React.ReactElement> {
  const session = await getSessionSnapshot()
  if (!session.isAuthenticated) redirect('/login?return_url=%2Fme')
  if (!session.isActiveIndividual) {
    return <AccessNotice accountType={session.accountType} returnPath="/me" />
  }

  const bundle = await getPersonalDashboardBundle()
  return (
    <PersonalDashboard
      votes={bundle.votes}
      favouritesCount={bundle.favourites.length}
      discoveryCount={bundle.discovery.length}
    />
  )
}
