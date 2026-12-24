/**
 * Shared validation, stable error codes and result types for T11 vote functions.
 *
 * Pure module (no server-only imports) so both server actions and tests can
 * use the same rules. Authoritative decisions remain in SQL RPCs
 * (`my_votes`, `set_vote`, `remove_vote` in 003_vote_functions.sql).
 */

export const VOTE_SCORE_MIN = 1
export const VOTE_SCORE_MAX = 10
export const VOTE_MINUTE_LIMIT = 20
export const VOTE_DAY_LIMIT = 150

export type VoteErrorCode =
  | 'LOGIN_REQUIRED'
  | 'FORBIDDEN'
  | 'INVALID_INPUT'
  | 'UNAVAILABLE'
  | 'VOTING_DISABLED'
  | 'RATE_LIMITED'
  | 'RETRYABLE'

export type VoteStatus =
  | 'created'
  | 'updated'
  | 'unchanged'
  | 'removed'
  | 'already_absent'

export interface VoteDistributionBucket {
  score: number
  count: number
}

export interface VoteRefreshState {
  product_id: string
  brand_id: string | null
  product_name?: string
  brand_name?: string
  category?: string
  market?: string
  my_vote: number | null
  vote_count: number | null
  weighted_score: number | null
  ordinary_mean: number | null
  is_provisional: boolean | null
  display_text: string | null
  global_rank: number | null
  distribution: VoteDistributionBucket[]
  minute_remaining: number | null
  day_remaining: number | null
}

export interface VoteSuccessResult extends VoteRefreshState {
  ok: true
  code: 'OK'
  status: VoteStatus
  message: string
  request_id: string
}

export interface VoteErrorResult {
  ok: false
  code: VoteErrorCode
  message: string
  retry_after_seconds: number | null
  request_id: string
}

export type VoteMutationResult = VoteSuccessResult | VoteErrorResult

export interface MyVoteHistoryItem {
  vote_id: string
  product_id: string
  product_name: string
  brand_id: string
  brand_name: string
  category: string
  market: string
  score: number
  created_at: string
  updated_at: string
  is_favourite: boolean
}

export type MyVotesResult =
  | { ok: true; code: 'OK'; votes: MyVoteHistoryItem[]; count: number; request_id: string }
  | VoteErrorResult

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface SetVoteInput {
  productId: string
  score: number
  tried: boolean
}

export function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value.trim())
}

export function voteError(
  code: VoteErrorCode,
  message: string,
  requestId: string = createRequestId(),
  retryAfterSeconds: number | null = null
): VoteErrorResult {
  return { ok: false, code, message, retry_after_seconds: retryAfterSeconds, request_id: requestId }
}

/**
 * Validate a save before any RPC call. Rejects non-integer scores, scores
 * outside 1-10, malformed product IDs and unconfirmed tried status.
 */
export function validateSetVoteInput(
  input: unknown
): { ok: true; value: SetVoteInput } | VoteErrorResult {
  const requestId = createRequestId()

  if (!input || typeof input !== 'object') {
    return voteError('INVALID_INPUT', 'A product ID, whole-number score (1-10) and tried confirmation are required.', requestId)
  }

  const { productId, score, tried } = input as Record<string, unknown>

  if (!isValidUuid(productId)) {
    return voteError('INVALID_INPUT', 'Choose a valid product before rating it.', requestId)
  }

  if (
    typeof score !== 'number' ||
    !Number.isFinite(score) ||
    !Number.isInteger(score) ||
    score < VOTE_SCORE_MIN ||
    score > VOTE_SCORE_MAX
  ) {
    return voteError(
      'INVALID_INPUT',
      `Choose a whole-number score from ${VOTE_SCORE_MIN} to ${VOTE_SCORE_MAX}.`,
      requestId
    )
  }

  if (tried !== true) {
    return voteError('INVALID_INPUT', 'Please confirm you have tried this product before rating it.', requestId)
  }

  return { ok: true, value: { productId: productId.trim(), score, tried: true } }
}

/** Validate a removal request. */
export function validateRemoveVoteInput(
  input: unknown
): { ok: true; productId: string } | VoteErrorResult {
  const requestId = createRequestId()
  const productId = typeof input === 'string' ? input : (input as Record<string, unknown> | null)?.productId

  if (!isValidUuid(productId)) {
    return voteError('INVALID_INPUT', 'Choose a valid product before removing your rating.', requestId)
  }

  return { ok: true, productId: productId.trim() }
}

const KNOWN_CODES: VoteErrorCode[] = [
  'LOGIN_REQUIRED',
  'FORBIDDEN',
  'INVALID_INPUT',
  'UNAVAILABLE',
  'VOTING_DISABLED',
  'RATE_LIMITED',
  'RETRYABLE',
]

/** Map a PostgREST error (or thrown error) to a stable, safe error code. */
export function mapVoteRpcError(
  error: { message?: string; code?: string; status?: number } | unknown
): VoteErrorCode {
  const raw = (error ?? {}) as { message?: string; code?: string; status?: number }
  const text = `${raw.code ?? ''} ${raw.message ?? ''}`

  for (const code of KNOWN_CODES) {
    if (text.includes(code)) return code
  }

  if (raw.status === 401) return 'LOGIN_REQUIRED'
  if (raw.status === 403) return 'FORBIDDEN'
  if (raw.status === 429) return 'RATE_LIMITED'
  if (/permission denied|row-level security|jwt|auth/i.test(text)) return 'LOGIN_REQUIRED'
  if (/invalid|syntax|uuid|integer|check constraint/i.test(text)) return 'INVALID_INPUT'

  return 'RETRYABLE'
}

export function voteErrorHttpStatus(code: VoteErrorCode): number {
  switch (code) {
    case 'LOGIN_REQUIRED': return 401
    case 'FORBIDDEN':
    case 'VOTING_DISABLED': return 403
    case 'INVALID_INPUT': return 400
    case 'UNAVAILABLE': return 404
    case 'RATE_LIMITED': return 429
    case 'RETRYABLE': return 503
  }
}

const SAFE_MESSAGES: Record<VoteErrorCode, string> = {
  LOGIN_REQUIRED: 'Please sign in with Google to rate products. Your selection will be kept.',
  FORBIDDEN: 'This account type cannot rate products. Use an active individual account.',
  INVALID_INPUT: 'Check your score and tried confirmation, then try again.',
  UNAVAILABLE: 'This product is not available for ratings right now.',
  VOTING_DISABLED: 'Voting is temporarily paused. Please try again later.',
  RATE_LIMITED: 'You have made too many rating changes. Wait a moment and try again.',
  RETRYABLE: 'We could not save your rating right now. Please try again.',
}

/** Never return raw SQL, OAuth or provider errors to the browser. */
export function safeVoteErrorMessage(code: VoteErrorCode, detail?: string | null): string {
  if (code === 'RATE_LIMITED' && detail && /try again in/i.test(detail)) {
    return detail
  }
  return SAFE_MESSAGES[code]
}
