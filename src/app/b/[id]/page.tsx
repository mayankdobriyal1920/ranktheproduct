/**
 * /b/[id] · Public brand detail with approved products and ranking info.
 * Missing and hidden brands return the same unavailable 404 screen.
 * Shows a claim link for unowned records.
 * Never shows voter identities or private data.
 */

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SiteHeader } from '@/components/site-header'
import { getBrandWithRankedProducts } from '@/lib/domain'
import { createSupabaseServerClient } from '@/lib/server/auth-helpers'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Brand · RankTheProduct',
  description: 'Verified brand and its published products.',
}

export default async function BrandPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [{ id }] = await Promise.all([params])
  const products = await getBrandWithRankedProducts({ brandId: id })

  if (!products || products.length === 0) notFound()

  // Fetch the brand's verified status
  const supabase = await createSupabaseServerClient()
  const { data: brand, error } = await supabase
    .from('brands')
    .select('name, verified_at, market, status')
    .eq('id', id)
    .single()

  if (error || !brand) notFound()

  return (
    <>
      <SiteHeader accountType="guest" />
      <main className="mx-auto max-w-4xl space-y-5 p-4">
        <header className="space-y-1">
          <h1 className="text-2xl font-bold text-foreground">
            {brand.name}
          </h1>

          <p className="text-xs text-muted">
            Market: {brand.market} · {brand.verified_at ? 'Verified' : 'Unverified'}
          </p>
        </header>

        {/* Brand description and products list */}
        <div className="space-y-4">
          {/* Claim link for unowned records */}
          {!brand.verified_at && (
            <div className="pt-4 border-t border-border text-sm text-muted">
              <p className="text-muted/60 mb-2">
                This brand is unclaimed. <Link href="/login" className="underline text-primary">
                  Sign in with Google</Link> to claim it and manage your products.
                </p>
            </div>
          )}

          {/* Published products */}
          {products.length === 0 ? (
            <p className="text-muted">
              No published products found for this brand.
            </p>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map((product) => (
                <li
                  key={product.product_id}
                  className="border rounded-md p-3 hover:bg-muted/20 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">
                      {product.product_name}
                    </span>

                    <span className="text-xs text-muted">
                      #{product.global_rank}
                    </span>
                  </div>

                  <p className="text-xs text-muted mt-1">
                    {product.vote_count} votes{' '}
                    {product.is_provisional ? '(Provisional)' : ''}
                  </p>

                  <div className="mt-2">
                    <span className="text-[0.7em] text-muted">
                      Mean: {product.ordinary_mean?.toFixed(1) || 'N/A'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </>
  )
}