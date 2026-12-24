/**
 * /how-it-works · Public information page explaining the scoring methodology.
 * Server Component with generateMetadata and canonical links for SEO.
 */

import { generateMetadata } from '@/lib/domain'

export const dynamic = 'force-dynamic'

export const metadata = generateMetadata(
  'how-it-works',
  'How ranking works on RankTheProduct'
)

export default function HowItWorksPage() {
  return (
    <main className="mx-auto max-w-3xl p-4 space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-foreground">
          How Ranking Works
        </h1>

        <p className="text-muted/60">
          Understanding the distinction between weighted and ordinary mean scores.
        </p>
      </header>

      <section className="prose max-w-none">
        <h2>Weighted Score (Used for ranking)</h2>
        <p>
          Products are sorted by a weighted score that uses full precision for ordering.
          The formula is:
        </p>
        <pre>
          weighted = (sum of eligible scores + 55) / (eligible count + 10)
        </pre>
        <p>
          The ten assumed votes at the scale midpoint (5.5) limit early swings in the
          rank, giving products with more votes a more stable position.
        </p>

        <h2>Ordinary Mean (Displayed to users)</h2>
        <p>
          The ordinary mean is the simple average of all eligible scores, rounded to
          one decimal place for display. It is shown separately below the weighted
          score so visitors can see the distinction.
        </p>

        <h2>Provisional Status</h2>
        <p>
          Products with fewer than 5 votes show their ordinary mean with the label
          "Provisional", indicating the score is based on a small sample. Products
          with 5 or more votes display just the ordinary mean without the label.
        </p>

        <h2>Tie-breaking</h2>
        <p>
          When two products have the same weighted score, the tie is broken by:
        </p>
        <ol className="list-decimal list-inside space-y-1">
          <li>Higher eligible vote count</li>
          <li>Ascending immutable product ID</li>
        </ol>
      </section>

      <footer>
        <p className="text-xs text-muted/60">
          Sponsorship is explicitly excluded from the ranking calculation. Advertising
          has no effect on organic rank, score or search results.
        </p>
      </footer>
    </main>
  )
}