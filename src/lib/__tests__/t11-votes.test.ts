/**
 * T11 · Vote functions: validation, error mapping and server actions.
 * Database-level transactional behaviour is verified separately by
 * tests/db/run-t11-db-tests.sh against real PostgreSQL.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  mapVoteRpcError,
  safeVoteErrorMessage,
  validateRemoveVoteInput,
  validateSetVoteInput,
  voteErrorHttpStatus,
  VOTE_DAY_LIMIT,
  VOTE_MINUTE_LIMIT,
  VOTE_SCORE_MAX,
  VOTE_SCORE_MIN,
} from '@/lib/domain/votes'

const rpcMock = vi.fn()
const revalidatePathMock = vi.fn()

vi.mock('next/cache', (): { revalidatePath: (path: string) => void } => ({
  revalidatePath: (path: string): void => revalidatePathMock(path),
}))

vi.mock('@/lib/server/auth-helpers', (): { createSupabaseServerClient: () => Promise<{ rpc: (...args: unknown[]) => unknown }> } => ({
  createSupabaseServerClient: async (): Promise<{ rpc: (...args: unknown[]) => unknown }> => ({
    rpc: (...args: unknown[]): unknown => rpcMock(...args),
  }),
}))

import {
  myVotesAction,
  removeVoteAction,
  setVoteAction,
} from '@/lib/server/vote-actions'

const PRODUCT_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const BRAND_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'

const SUCCESS_PAYLOAD = {
  ok: true,
  code: 'OK',
  status: 'created',
  message: 'Your rating has been saved.',
  product_id: PRODUCT_ID,
  brand_id: BRAND_ID,
  my_vote: 8,
  vote_count: 1,
  weighted_score: 5.7272727272727275,
  ordinary_mean: 8.0,
  is_provisional: true,
  display_text: '8.0 Provisional',
  global_rank: 1,
  distribution: Array.from({ length: 10 }, (_, i) => ({ score: i + 1, count: i + 1 === 8 ? 1 : 0 })),
  minute_remaining: 19,
  day_remaining: 149,
  request_id: 'req-fixed',
}

beforeEach(() => {
  rpcMock.mockReset()
  revalidatePathMock.mockReset()
})

describe('T11 · vote constants and input validation', () => {
  it('uses the specified limits and score bounds', () => {
    expect(VOTE_MINUTE_LIMIT).toBe(20)
    expect(VOTE_DAY_LIMIT).toBe(150)
    expect(VOTE_SCORE_MIN).toBe(1)
    expect(VOTE_SCORE_MAX).toBe(10)
  })

  it('accepts integer scores 1-10 with a valid product and tried=true', () => {
    for (let score = 1; score <= 10; score += 1) {
      const result = validateSetVoteInput({ productId: PRODUCT_ID, score, tried: true })
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.value).toEqual({ productId: PRODUCT_ID, score, tried: true })
      }
    }
  })

  it('rejects invalid scores, non-integers, non-UUID products and unconfirmed tried', () => {
    const invalid = [
      { productId: PRODUCT_ID, score: 0, tried: true },
      { productId: PRODUCT_ID, score: 11, tried: true },
      { productId: PRODUCT_ID, score: -3, tried: true },
      { productId: PRODUCT_ID, score: 7.5, tried: true },
      { productId: PRODUCT_ID, score: Number.NaN, tried: true },
      { productId: PRODUCT_ID, score: '8', tried: true },
      { productId: 'not-a-uuid', score: 8, tried: true },
      { productId: PRODUCT_ID, score: 8, tried: false },
      { productId: PRODUCT_ID, score: 8, tried: null },
      { productId: PRODUCT_ID, score: 8 },
      null,
    ]

    for (const input of invalid) {
      const result = validateSetVoteInput(input)
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.code).toBe('INVALID_INPUT')
        expect(result.message.length).toBeGreaterThan(10)
        expect(result.request_id).toBeTruthy()
      }
    }
  })

  it('validates removal input and accepts either string or object', () => {
    expect(validateRemoveVoteInput(PRODUCT_ID).ok).toBe(true)
    expect(validateRemoveVoteInput({ productId: PRODUCT_ID }).ok).toBe(true)
    expect(validateRemoveVoteInput('bad').ok).toBe(false)
    expect(validateRemoveVoteInput({}).ok).toBe(false)
  })
})

describe('T11 · stable error codes and safe messages', () => {
  it('maps known codes and statuses without leaking raw SQL', () => {
    expect(mapVoteRpcError({ code: 'LOGIN_REQUIRED', message: 'auth.uid() is null' })).toBe('LOGIN_REQUIRED')
    expect(mapVoteRpcError({ message: 'RATE_LIMITED: too many' })).toBe('RATE_LIMITED')
    expect(mapVoteRpcError({ code: '23514', message: 'violates check constraint' })).toBe('INVALID_INPUT')
    expect(mapVoteRpcError({ status: 401 })).toBe('LOGIN_REQUIRED')
    expect(mapVoteRpcError({ status: 403 })).toBe('FORBIDDEN')
    expect(mapVoteRpcError({ status: 429 })).toBe('RATE_LIMITED')
    expect(mapVoteRpcError({ message: 'permission denied for table profiles' })).toBe('LOGIN_REQUIRED')
    expect(mapVoteRpcError({ message: 'relation "votes" does not exist' })).toBe('RETRYABLE')
  })

  it('returns actionable messages and HTTP statuses', () => {
    expect(voteErrorHttpStatus('LOGIN_REQUIRED')).toBe(401)
    expect(voteErrorHttpStatus('FORBIDDEN')).toBe(403)
    expect(voteErrorHttpStatus('VOTING_DISABLED')).toBe(403)
    expect(voteErrorHttpStatus('INVALID_INPUT')).toBe(400)
    expect(voteErrorHttpStatus('UNAVAILABLE')).toBe(404)
    expect(voteErrorHttpStatus('RATE_LIMITED')).toBe(429)
    expect(voteErrorHttpStatus('RETRYABLE')).toBe(503)

    expect(safeVoteErrorMessage('LOGIN_REQUIRED')).toContain('Google')
    expect(safeVoteErrorMessage('RATE_LIMITED', 'Try again in 42 seconds.')).toContain('42 seconds')
    expect(safeVoteErrorMessage('RETRYABLE', 'SQLSTATE 42P01 in public.votes')).not.toContain('SQLSTATE')
  })
})

describe('T11 · setVoteAction', () => {
  it('wraps set_vote with validated params and refreshes all affected views', async () => {
    rpcMock.mockResolvedValue({ data: SUCCESS_PAYLOAD, error: null })

    const result = await setVoteAction({ productId: PRODUCT_ID, score: 8, tried: true })

    expect(rpcMock).toHaveBeenCalledWith('set_vote', {
      p_product: PRODUCT_ID,
      p_score: 8,
      p_tried: true,
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.status).toBe('created')
      expect(result.vote_count).toBe(1)
      expect(result.ordinary_mean).toBe(8)
      expect(result.global_rank).toBe(1)
      expect(result.distribution).toHaveLength(10)
      expect(result.minute_remaining).toBe(19)
      expect(result.day_remaining).toBe(149)
      expect(result.request_id).toBe('req-fixed')
    }

    expect(revalidatePathMock).toHaveBeenCalledWith('/')
    expect(revalidatePathMock).toHaveBeenCalledWith(`/p/${PRODUCT_ID}`)
    expect(revalidatePathMock).toHaveBeenCalledWith(`/p/${PRODUCT_ID}/vote`)
    expect(revalidatePathMock).toHaveBeenCalledWith(`/b/${BRAND_ID}`)
    expect(revalidatePathMock).toHaveBeenCalledWith('/me')
    expect(revalidatePathMock).toHaveBeenCalledWith('/me/favourites')
    expect(revalidatePathMock).toHaveBeenCalledWith('/me/discover')
    expect(revalidatePathMock).toHaveBeenCalledWith('/api/products')
  })

  it('does not call the RPC on invalid input', async () => {
    const result = await setVoteAction({ productId: PRODUCT_ID, score: 8, tried: false })
    expect(result.ok).toBe(false)
    expect(rpcMock).not.toHaveBeenCalled()
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('returns idempotent unchanged status without extra revalidation', async () => {
    rpcMock.mockResolvedValue({ data: { ...SUCCESS_PAYLOAD, status: 'unchanged' }, error: null })
    const result = await setVoteAction({ productId: PRODUCT_ID, score: 8, tried: true })
    expect(result.ok && result.status).toBe('unchanged')
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('returns RATE_LIMITED with retry seconds and no raw SQL', async () => {
    rpcMock.mockResolvedValue({
      data: {
        ok: false,
        code: 'RATE_LIMITED',
        message: 'You have reached the limit of 20 rating changes per minute. Try again in 35 seconds.',
        retry_after_seconds: 35,
        request_id: 'req-limited',
      },
      error: null,
    })

    const result = await setVoteAction({ productId: PRODUCT_ID, score: 9, tried: true })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('RATE_LIMITED')
      expect(result.retry_after_seconds).toBe(35)
      expect(result.message).toContain('35 seconds')
      expect(result.request_id).toBe('req-limited')
    }
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('maps guests, disabled voting and RPC failures to safe codes', async () => {
    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'permission denied for table votes' },
    })
    const guest = await setVoteAction({ productId: PRODUCT_ID, score: 6, tried: true })
    expect(!guest.ok && guest.code).toBe('LOGIN_REQUIRED')

    rpcMock.mockResolvedValueOnce({
      data: { ok: false, code: 'VOTING_DISABLED', message: 'Voting is temporarily paused.' },
      error: null,
    })
    const paused = await setVoteAction({ productId: PRODUCT_ID, score: 6, tried: true })
    expect(!paused.ok && paused.code).toBe('VOTING_DISABLED')

    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { code: '42P01', message: 'relation "public.votes" does not exist' },
    })
    const broken = await setVoteAction({ productId: PRODUCT_ID, score: 6, tried: true })
    expect(!broken.ok && broken.code).toBe('RETRYABLE')
    if (!broken.ok) expect(broken.message).not.toContain('42P01')
  })
})

describe('T11 · removeVoteAction and myVotesAction', () => {
  it('removes a vote and refreshes views', async () => {
    rpcMock.mockResolvedValue({
      data: { ...SUCCESS_PAYLOAD, status: 'removed', message: 'Your rating has been removed.', vote_count: 0, my_vote: null },
      error: null,
    })

    const result = await removeVoteAction({ productId: PRODUCT_ID })
    expect(rpcMock).toHaveBeenCalledWith('remove_vote', { p_product: PRODUCT_ID })
    expect(result.ok && result.status).toBe('removed')
    expect(revalidatePathMock).toHaveBeenCalledWith(`/p/${PRODUCT_ID}`)
    expect(revalidatePathMock).toHaveBeenCalledWith('/me')
  })

  it('treats a second removal as safe and idempotent', async () => {
    rpcMock.mockResolvedValue({
      data: { ...SUCCESS_PAYLOAD, status: 'already_absent', message: 'You have no rating to remove.' },
      error: null,
    })

    const result = await removeVoteAction({ productId: PRODUCT_ID })
    expect(result.ok && result.status).toBe('already_absent')
    expect(revalidatePathMock).not.toHaveBeenCalled()
  })

  it('returns private history via my_votes and blocks non-individuals', async () => {
    const vote = {
      vote_id: 'vote-1',
      product_id: PRODUCT_ID,
      product_name: 'Example Cocoa Crunch',
      brand_id: BRAND_ID,
      brand_name: 'Example Foods',
      category: 'chocolates',
      market: 'global',
      score: 8,
      created_at: '2026-12-24T00:00:00Z',
      updated_at: '2026-12-24T00:00:00Z',
      is_favourite: false,
    }
    rpcMock.mockResolvedValueOnce({ data: { ok: true, votes: [vote], count: 1, request_id: 'req-history' }, error: null })
    const history = await myVotesAction()
    expect(rpcMock).toHaveBeenCalledWith('my_votes')
    expect(history.ok && history.count).toBe(1)
    expect(history.ok && history.votes.length === 1 && history.votes.some((v) => v.score === 8)).toBe(true)

    rpcMock.mockResolvedValueOnce({
      data: { ok: false, code: 'FORBIDDEN', message: 'Only individual accounts have personal rating history.' },
      error: null,
    })
    const forbidden = await myVotesAction()
    expect(!forbidden.ok && forbidden.code).toBe('FORBIDDEN')
  })
})
