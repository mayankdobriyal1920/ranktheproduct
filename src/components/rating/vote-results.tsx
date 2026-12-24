'use client'

/**
 * Authoritative rating summary and ten-bin histogram.
 * Bin counts always sum to the displayed eligible vote count.
 */

import { distributionTotal, getScoreLabel } from '@/lib/domain/rating-interaction'
import type { VoteDistributionBucket } from '@/lib/domain/votes'

interface VoteResultsProps {
  displayText: string
  voteCount: number
  weightedScore: number | null
  ordinaryMean: number | null
  globalRank: number | null
  isProvisional: boolean
  distribution: VoteDistributionBucket[]
  myVote: number | null
}

export function VoteResults({
  displayText,
  voteCount,
  weightedScore,
  ordinaryMean,
  globalRank,
  isProvisional,
  distribution,
  myVote,
}: VoteResultsProps): React.ReactElement {
  const maxCount = Math.max(1, ...distribution.map((bucket) => bucket.count))
  const total = distributionTotal(distribution)

  return (
    <section aria-label="Community ratings" className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">Community ratings</h2>
        <span className="text-xs text-muted">Community rankings · global votes</span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted">Displayed score</dt>
          <dd className="text-lg font-semibold text-foreground" data-testid="display-text">{displayText}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Eligible votes</dt>
          <dd className="text-lg font-semibold text-foreground" data-testid="vote-count">{voteCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Global rank</dt>
          <dd className="text-lg font-semibold text-foreground" data-testid="global-rank">
            {globalRank !== null ? `#${globalRank}` : 'Unranked'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Your rating</dt>
          <dd className="text-lg font-semibold text-foreground" data-testid="my-vote">
            {myVote !== null ? `${myVote}/10 · ${getScoreLabel(myVote)}` : 'No rating yet'}
          </dd>
        </div>
      </dl>

      {isProvisional && voteCount > 0 && (
        <p className="mt-2 text-xs text-muted">
          Provisional — based on fewer than five ratings.
          {weightedScore !== null && ` Weighted score ${weightedScore.toFixed(2)}.`}
        </p>
      )}
      {ordinaryMean !== null && voteCount >= 5 && (
        <p className="mt-2 text-xs text-muted">Ordinary mean {ordinaryMean.toFixed(1)} / 10.</p>
      )}

      <div className="mt-4" aria-label="Rating distribution">
        <p className="mb-2 text-xs font-medium text-muted">Score distribution (1–10)</p>
        <ol className="flex items-end gap-1" role="list">
          {distribution.map((bucket) => (
            <li key={bucket.score} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[0.7rem] text-muted" aria-hidden="true">{bucket.count}</span>
              <div
                className="w-full rounded-t bg-primary/70"
                style={{ height: `${Math.max(4, Math.round((bucket.count / maxCount) * 64))}px` }}
                role="img"
                aria-label={`Score ${bucket.score}, ${getScoreLabel(bucket.score)}: ${bucket.count} ${bucket.count === 1 ? 'vote' : 'votes'}`}
              />
              <span className="text-[0.7rem] text-muted" aria-hidden="true">{bucket.score}</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[0.7rem] text-muted" data-testid="distribution-total">
          Histogram total: {total} {total === 1 ? 'vote' : 'votes'}
        </p>
      </div>
    </section>
  )
}
