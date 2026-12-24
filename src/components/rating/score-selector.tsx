'use client'

/**
 * Accessible ten-number rating selector.
 *
 * No default selection for a first vote. Implements the ARIA radiogroup
 * pattern with roving tabindex, Arrow/Home/End keyboard selection and
 * explicit endpoint labels: 1 "Disliked" .. 10 "Loved".
 */

import { useRef, type KeyboardEvent } from 'react'
import {
  SCORE_VALUES,
  getNextRovingScore,
  getScoreAriaLabel,
  getScoreLabel,
} from '@/lib/domain/rating-interaction'

interface ScoreSelectorProps {
  selectedScore: number | null
  onSelect: (score: number) => void
  disabled?: boolean
  labelledBy?: string
}

export function ScoreSelector({
  selectedScore,
  onSelect,
  disabled = false,
  labelledBy,
}: ScoreSelectorProps): React.ReactElement {
  const buttonRefs = useRef<Record<number, HTMLButtonElement | null>>({})

  const tabbableScore = selectedScore ?? 1

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, score: number): void => {
    const next = getNextRovingScore(score, event.key)
    if (next === null || disabled) return
    event.preventDefault()
    onSelect(next)
    buttonRefs.current[next]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : 'Choose a rating from 1 (Disliked) to 10 (Loved)'}
      aria-required="true"
      className="grid grid-cols-5 gap-2 sm:grid-cols-10"
    >
      {SCORE_VALUES.map((score) => {
        const isSelected = selectedScore === score
        return (
          <button
            key={score}
            ref={(node) => { buttonRefs.current[score] = node }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={getScoreAriaLabel(score)}
            data-score={score}
            data-testid={`score-${score}`}
            tabIndex={disabled ? -1 : tabbableScore === score ? 0 : -1}
            disabled={disabled}
            aria-disabled={disabled}
            onClick={() => onSelect(score)}
            onKeyDown={(event) => handleKeyDown(event, score)}
            className={[
              'flex h-12 min-w-0 flex-col items-center justify-center rounded-md border text-sm font-medium transition-colors',
              isSelected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-foreground hover:border-primary',
              disabled ? 'cursor-not-allowed opacity-60' : '',
            ].join(' ')}
          >
            <span aria-hidden="true">{score}</span>
            {score === 1 && (
              <span className="text-[0.65rem] font-normal" aria-hidden="true">Disliked</span>
            )}
            {score === 10 && (
              <span className="text-[0.65rem] font-normal" aria-hidden="true">Loved</span>
            )}
            <span className="sr-only">{getScoreLabel(score)}</span>
          </button>
        )
      })}
    </div>
  )
}
