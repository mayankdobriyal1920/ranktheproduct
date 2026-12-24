/**
 * /p/[id] · Public product detail with authoritative rating summary.
 * Missing and hidden products return the same unavailable 404 screen.
 * Never shows voter identities or private data.
 */

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SiteHeader } from '@/components/site-header'
import { VoteResults } from '@/components/rating/vote-results'
import { getProductRatingDetails, getSessionSnapshot } from '@/lib/server/rating-data'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Product ratings · RankTheProduct',
  description: 'Community ratings for a packaged food product.',
}

export default async function ProductPage({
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

  const resumed = query.resumed_from === 'google_callback'
  const rateHref = `/p/${product.product_id}/vote${resumed ? '?resumed_from=google_callback' : ''}`

  return (
    <>
      <SiteHeader accountType={session.accountType} />
      <main id="main-content" className="mx-auto max-w-4xl space-y-5 p-4">
        {resumed && (
          <p className="rounded-md border border-border bg-muted/10 p-3 text-sm text-foreground" role="status">
            Signed in with Google. Choose a score and confirm to submit your rating — no rating was submitted automatically.
          </p>
        )}

        <header className="space-y-1">
          <p className="text-xs text-muted">
            {product.category} · {product.market} · Brand: {product.brand_name}
          </p>
          <h1 className="text-2xl font-bold text-foreground">{product.product_name}</h1>
          <Link
            href={rateHref}
            className="mt-2 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            {product.my_vote !== null ? `Rate again (your ${product.my_vote}/10)` : 'Rate'}
          </Link>
        </header>

        <VoteResults
          displayText={product.display_text}
          voteCount={product.vote_count}
          weightedScore={product.weighted_score}
          ordinaryMean={product.ordinary_mean}
          globalRank={product.global_rank}
          isProvisional={product.is_provisional}
          distribution={product.distribution}
          myVote={product.my_vote}
        />

        <p className="text-xs text-muted">
          Community rankings pool votes across users worldwide. No comments or voter identities are shown.
        </p>
      </main>
    </>
  )
}
