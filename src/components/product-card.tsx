/**
 * Product Card component for ranked product list.
 * 
 * Renders a single product row with:
 * - Rank number
 * - Product name (linked to product detail)
 * - Brand name
 * - Market flag
 * - Score/rating count and display text
 * - Provisional status badge
 * 
 * Keyboard accessible: focusable with tabIndex=0, has visible focus ring.
 */
import Link from 'next/link'
import { getDisplayText } from '@/lib/domain'

interface ProductCardProps {
  productId: string
  rank: number
  productName: string
  brandName: string
  market: string
  voteCount: number
  displayText: string
  isProvisional: boolean
}

export const ProductCard = ({
  productId,
  rank,
  productName,
  brandName,
  market,
  voteCount,
  displayText,
  isProvisional,
}: ProductCardProps) => {
  return (
    <li
      key={productId}
      className="group border-b last:border-0 py-3 last:pb-3"
      role="button"
      tabIndex={0}
    >
      {/* Rank badge */}
      <span className="rank-badge inline-flex items-center justify-center w-8 min-w-8 rounded-md bg-muted/30 text-muted xs:w-6 xs/min-w-[32px]">
        {rank}
      </span>

      {/* Product info */}
      <div className="flex-1 flex flex-col space-y-1.5">
        <Link
          href={`/p/${productId}`}
          className="font-medium text-foreground hover:text-primary transition-colors"
        >
          {productName}
        </Link>

        <div className="text-xs text-muted">
          {brandName}
        </div>
      </div>

      {/* Market */}
      <span className="market-badge inline-flex items-center justify-center rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-xs">
        {market}
      </span>

      {/* Score/rating count */}
      <div className="text-right">
        <span className="text-xs text-muted">{displayText}</span>
        {voteCount > 0 && (
          <span className="ml-1 text-[0.7em] text-muted">
            ({voteCount} votes)
          </span>
        )}
      </div>

      {/* Provisional badge */}
      {isProvisional && (
        <span className="provisional-badge inline-flex items-center justify-center rounded-xs bg-orange/10 text-orange px-2 py-0.5 text-[0.65em]">
          Provisional
        </span>
      )}
    </li>
  )
}