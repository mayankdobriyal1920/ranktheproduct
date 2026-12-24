/**
 * /p/[id]/vote · Direct voting URL.
 *
 * Renders the accessible Rate panel for a published product. A guest or
 * returning Google user always confirms explicitly; no vote is submitted
 * automatically on page load or callback return.
 */

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SiteHeader } from '@/components/site-header'
import { VotePanel } from '@/components/rating/vote-panel'
import { getProductRatingDetails, getSessionSnapshot } from '@/lib/server/rating-data'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Rate product · RankTheProduct',
  description: 'Choose a whole-number score from 1 (Disliked) to 10 (Loved) for a product you have tried.',
}

export default async function VotePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ resumed_from?: string }>
}): Promise<React.ReactElement> {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const [product, session] = await Promise.all([
    getProductRatingDetails(id),
    getSessionSnapshot(),
  ])

  if (!product) notFound()

  return (
    <>
      <SiteHeader accountType={session.accountType} />
      <main id="main-content" className="mx-auto max-w-4xl space-y-5 p-4">
        <div className="space-y-1">
          <Link href={`/p/${product.product_id}`} className="text-sm text-muted underline">
            ← Back to {product.product_name}
          </Link>
          <h1 className="text-2xl font-bold text-foreground">
            Rate {product.product_name}
          </h1>
          <p className="text-sm text-muted">
            {product.brand_name} · {product.category} · {product.market}
          </p>
        </div>

        <VotePanel
          product={product}
          accountType={session.accountType}
          isAuthenticated={session.isAuthenticated}
          isActiveIndividual={session.isActiveIndividual}
          fromGoogleReturn={query.resumed_from === 'google_callback'}
        />
      </main>
    </>
  )
}
