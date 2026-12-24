/** /me/discover · Unrated published products (T12). */

import { redirect } from 'next/navigation'
import { AccessNotice } from '@/components/me/access-notice'
import { DiscoverView } from '@/components/me/discover-view'
import { myDiscoveryAction } from '@/lib/server/favourite-actions'
import { getSessionSnapshot } from '@/lib/server/rating-data'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Discover unrated products · RankTheProduct',
  robots: { index: false, follow: false },
}

export default async function DiscoverPage(): Promise<React.ReactElement> {
  const session = await getSessionSnapshot()
  if (!session.isAuthenticated) redirect('/login?return_url=%2Fme%2Fdiscover')
  if (!session.isActiveIndividual) {
    return <AccessNotice accountType={session.accountType} returnPath="/me/discover" />
  }

  const result = await myDiscoveryAction()
  return <DiscoverView products={result.ok ? result.products : []} />
}
