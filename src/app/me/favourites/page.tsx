/** /me/favourites · Private persistent favourites (T12). */

import { redirect } from 'next/navigation'
import { AccessNotice } from '@/components/me/access-notice'
import { FavouritesView } from '@/components/me/favourites-view'
import { myFavouritesAction } from '@/lib/server/favourite-actions'
import { getSessionSnapshot } from '@/lib/server/rating-data'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'My favourites · RankTheProduct',
  robots: { index: false, follow: false },
}

export default async function FavouritesPage(): Promise<React.ReactElement> {
  const session = await getSessionSnapshot()
  if (!session.isAuthenticated) redirect('/login?return_url=%2Fme%2Ffavourites')
  if (!session.isActiveIndividual) {
    return <AccessNotice accountType={session.accountType} returnPath="/me/favourites" />
  }

  const result = await myFavouritesAction()
  return <FavouritesView initialFavourites={result.ok ? result.favourites : []} />
}
