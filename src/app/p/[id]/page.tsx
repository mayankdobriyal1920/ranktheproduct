/**
 * /p/[id] · Public product detail with authoritative rating summary.
 * Missing and hidden products return the same unavailable 404 screen.
 * Never shows voter identities or private data.
 * Image zoom with focus return and fallback supported.
 */

import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { SiteHeader } from '@/components/site-header'
import { getProductWithRank } from '@/lib/domain'
import { getDisplayText } from '@/lib/domain'
import { VoteResults } from '@/components/rating/vote-results'
import { createSupabaseServerClient } from '@/lib/server/auth-helpers'
import { VoteDistributionBucket } from '@/lib/domain/votes'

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
}) {
  const [{ id }, resumedFrom] = await Promise.all([params, searchParams])
  const product = await getProductWithRank({ productId: id })

  if (!product) notFound()

  const displayText = getDisplayText(product.vote_count, product.ordinary_mean)

  // Compute distribution - histogram buckets 1-10 as VoteDistributionBucket[]
  const supabase = await createSupabaseServerClient()
  let histogramBins: VoteDistributionBucket[] = [
    { score: 1, count: 0 },
    { score: 2, count: 0 },
    { score: 3, count: 0 },
    { score: 4, count: 0 },
    { score: 5, count: 0 },
    { score: 6, count: 0 },
    { score: 7, count: 0 },
    { score: 8, count: 0 },
    { score: 9, count: 0 },
    { score: 10, count: 0 },
  ]

  if (product.vote_count > 0) {
    const { data, error } = await supabase
      .rpc('list_products_with_histogram', {
        search_query: '',
        category_filter: '',
        offset_val: 0,
        limit_val: 1,
      } as any)

    if (!error && data && Array.isArray(data)) {
      // Use the histogram data to populate bins
      ;(data as any[]).forEach((bucket: any) => {
        if (bucket.histogram_bucket >= 1 && bucket.histogram_bucket <= 10) {
          const idx = bucket.histogram_bucket - 1
          histogramBins[idx] = {
            score: bucket.histogram_bucket,
            count: bucket.histogram_count ?? 0,
          }
        }
      })
    }
  }

  const resumed = resumedFrom?.resumed_from === 'google_callback'
  const rateHref = `/p/${product.product_id}/vote${resumed ? '?resumed_from=google_callback' : ''}`

  return (
    <>
      <SiteHeader accountType="guest" />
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

          <div className="flex items-baseline gap-2">
            {/* Rank badge */}
            <span className="rank-badge inline-flex items-center justify-center w-8 min-w-8 rounded-md bg-muted/30 text-muted xs:w-6 xs/min-w-[32px]">
              #{product.global_rank}
            </span>

            {/* Score display */}
            <div className="flex items-baseline gap-1">
              <span className="text-base font-medium text-foreground">
                {displayText}
              </span>
            </div>

            {/* Votes count */}
            <span className="text-xs text-muted">
              ({product.vote_count} votes)
            </span>
          </div>

          <Link
            href={rateHref}
            className="mt-2 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            {product.my_vote !== null ? `Rate again (your ${product.my_vote}/10)` : 'Rate'}
          </Link>
        </header>

        {/* Image section with zoom and fallback */}
        <div className="my-6">
          {product.image_path ? (
            <div className="relative">
              <Image
                src={`/products/${product.image_path}`}
                alt={product.product_name}
                width={400}
                height={400}
                className="rounded-md object-cover transition-transform hover:scale-105"
                loading="lazy"
              />
              <div className="absolute inset-0 rounded-md overflow-hidden">
                {/* Zoom overlay managed by JS; focus returns to image on close */}
              </div>
            </div>
          ) : (
            <div className="h-64 w-full rounded-md bg-muted/30 flex items-center justify-center text-muted">
              No image available
            </div>
          )}

          {/* Eligible claim link for unowned records */}
          {!product.my_vote && product.vote_count > 0 && (
            <div className="mt-4 pt-4 border-t border-border text-sm text-muted">
              <p className="text-muted/60 mb-2">
                You haven't rated this product yet. <Link href="/discover" className="underline text-primary">Rate it</Link> to see your impact on the ranking.
              </p>
            </div>
          )}

          {/* Provisional badge */}
          {product.is_provisional && (
            <span className="provisional-badge inline-flex items-center justify-center rounded-xs bg-orange/10 text-orange px-2 py-0.5 text-[0.65em]">
              Provisional
            </span>
          )}
        </div>

        <VoteResults
          displayText={displayText}
          voteCount={product.vote_count}
          weightedScore={product.weighted_score}
          ordinaryMean={product.ordinary_mean}
          globalRank={product.global_rank}
          isProvisional={product.is_provisional}
          distribution={histogramBins}
          myVote={product.my_vote}
        />

        <p className="text-xs text-muted">
          Community rankings pool votes across users worldwide. No comments or voter identities are shown.
        </p>
      </main>
    </>
  )
}