/**
 * T12 · React component behaviour for the rating panel and private dashboard.
 * Uses React 19 act + jsdom (no additional test dependencies required).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'

const refreshMock = vi.fn()
const pushMock = vi.fn()

vi.mock('next/navigation', (): Record<string, unknown> => ({
  useRouter: (): Record<string, unknown> => ({ push: pushMock, replace: vi.fn(), refresh: refreshMock, back: vi.fn() }),
  useSearchParams: (): URLSearchParams => new URLSearchParams(),
  usePathname: (): string => '/',
}))

import { ScoreSelector } from '@/components/rating/score-selector'
import { VotePanel } from '@/components/rating/vote-panel'
import { PersonalDashboard } from '@/components/me/personal-dashboard'
import { VOTE_INTENT_STORAGE_KEY, type ProductRatingDetails } from '@/lib/domain/rating-interaction'
import type { MyVoteHistoryItem } from '@/lib/domain/votes'

const PRODUCT_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const BRAND_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'

const PRODUCT: ProductRatingDetails = {
  ok: true,
  product_id: PRODUCT_ID,
  brand_id: BRAND_ID,
  product_name: 'Example Cocoa Crunch',
  brand_name: 'Example Foods',
  category: 'chocolates',
  market: 'global',
  vote_count: 4,
  weighted_score: 6.5,
  ordinary_mean: 7.5,
  is_provisional: false,
  display_text: '7.5',
  global_rank: 3,
  distribution: Array.from({ length: 10 }, (_, index) => ({
    score: index + 1,
    count: index + 1 === 8 ? 4 : 0,
  })),
  my_vote: null,
  is_favourite: false,
  voting_enabled: true,
  request_id: 'req-product',
}

function makeVote(score: number, updatedAt: string, name: string, category = 'chocolates'): MyVoteHistoryItem {
  return {
    vote_id: `vote-${name}`,
    product_id: `bbbbbbbb-bbbb-bbbb-bbbb-${name.replace(/[^a-z0-9]/gi, '').padEnd(12, '0').slice(0, 12)}`,
    product_name: name,
    brand_id: BRAND_ID,
    brand_name: 'Example Foods',
    category,
    market: 'global',
    score,
    created_at: updatedAt,
    updated_at: updatedAt,
    is_favourite: false,
  }
}

let container: HTMLDivElement
let root: Root

async function render(element: ReactElement): Promise<void> {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root.render(element)
  })
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
  })
}

function query<T extends Element = HTMLElement>(selector: string): T {
  const node = container.querySelector<T>(selector)
  if (!node) throw new Error(`Expected element ${selector} not found`)
  return node
}

function byTestId(id: string): HTMLElement {
  return query<HTMLElement>(`[data-testid="${id}"]`)
}

function buttonByText(text: string): HTMLButtonElement {
  const buttons = Array.from(container.querySelectorAll('button'))
  const match = buttons.find((button) => button.textContent?.trim().includes(text))
  if (!match) throw new Error(`Button containing "${text}" not found`)
  return match
}

const fetchMock = vi.fn()

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  document.body.innerHTML = ''
  sessionStorage.clear()
  refreshMock.mockReset()
  pushMock.mockReset()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
})

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  container?.remove()
  vi.unstubAllGlobals()
})

describe('T12 · accessible score selector', () => {
  it('renders ten radios with no default selection and roving keyboard selection', async () => {
    const onSelect = vi.fn()
    await render(createElement(ScoreSelector, { selectedScore: null, onSelect }))

    const group = query('[role="radiogroup"]')
    expect(group.getAttribute('aria-required')).toBe('true')
    const radios = Array.from(container.querySelectorAll('[role="radio"]'))
    expect(radios).toHaveLength(10)
    expect(radios.every((radio) => radio.getAttribute('aria-checked') === 'false')).toBe(true)
    expect(radios.at(0)?.getAttribute('aria-label')).toContain('Disliked')
    expect(radios.at(9)?.getAttribute('aria-label')).toContain('Loved')
    const firstRadio = query<HTMLButtonElement>('[data-score="1"]')
    const secondRadio = query<HTMLButtonElement>('[data-score="2"]')
    expect(firstRadio.tabIndex).toBe(0)
    expect(secondRadio.tabIndex).toBe(-1)

    await act(async () => {
      firstRadio.focus()
      firstRadio.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })
    expect(onSelect).toHaveBeenCalledWith(2)
    expect(document.activeElement).toBe(secondRadio)
  })
})

describe('T12 · VotePanel submission lifecycle', () => {
  it('has no default score, requires tried confirmation and locks pending submissions', async () => {
    let resolveFetch!: (value: unknown) => void
    fetchMock.mockImplementation(() => new Promise((resolve) => { resolveFetch = resolve }))
    await render(createElement(VotePanel, {
      product: PRODUCT,
      accountType: 'individual',
      isAuthenticated: true,
      isActiveIndividual: true,
    }))

    const save = buttonByText('Save rating')
    expect(save.hasAttribute('disabled')).toBe(true)
    expect(byTestId('my-vote').textContent).toContain('No rating yet')

    await act(async () => { byTestId('score-8').click() })
    expect(buttonByText('Save rating').hasAttribute('disabled')).toBe(true)

    const tried = query<HTMLInputElement>('input[type="checkbox"]')
    await act(async () => { tried.click() })
    expect(buttonByText('Save rating').hasAttribute('disabled')).toBe(false)

    await act(async () => { buttonByText('Save rating').click() })
    expect(buttonByText('Saving…').hasAttribute('disabled')).toBe(true)
    await act(async () => { buttonByText('Saving…').click() })
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveFetch({
        ok: true,
        json: async () => ({
          ok: true,
          status: 'created',
          message: 'Your rating has been saved.',
          my_vote: 8,
          vote_count: 5,
          display_text: '7.6',
          global_rank: 2,
          distribution: Array.from({ length: 10 }, (_, i) => ({ score: i + 1, count: i + 1 === 8 ? 5 : 0 })),
        }),
      })
    })
    await flush()
    expect(byTestId('vote-count').textContent).toBe('5')
    expect(byTestId('display-text').textContent).toBe('7.6')
    expect(byTestId('global-rank').textContent).toBe('#2')
    expect(byTestId('my-vote').textContent).toContain('8/10')
    expect(refreshMock).toHaveBeenCalled()
  })

  it('preserves selection during recoverable errors and rate limiting', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({ ok: false, code: 'RETRYABLE', message: 'We could not save your rating right now. Please try again.' }),
    })
    await render(createElement(VotePanel, {
      product: PRODUCT,
      accountType: 'individual',
      isAuthenticated: true,
      isActiveIndividual: true,
    }))

    await act(async () => { byTestId('score-8').click() })
    await act(async () => { query<HTMLInputElement>('input[type="checkbox"]').click() })
    await act(async () => { buttonByText('Save rating').click() })
    await flush()

    expect(byTestId('vote-error').textContent).toContain('Your selection (8/10) has been kept.')
    expect(query<HTMLInputElement>('input[type="checkbox"]').checked).toBe(true)
    expect(byTestId('score-8').getAttribute('aria-checked')).toBe('true')

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 429,
      json: async () => ({
        ok: false,
        code: 'RATE_LIMITED',
        message: 'You have reached the limit of 20 rating changes per minute. Try again in 35 seconds.',
        retry_after_seconds: 35,
      }),
    })
    await act(async () => { buttonByText('Save rating').click() })
    await flush()
    expect(byTestId('vote-error').textContent).toContain('35 seconds')
    expect(byTestId('score-8').getAttribute('aria-checked')).toBe('true')
  })

  it('stores pending intent on expired session and never auto-submits after Google return', async () => {
    await render(createElement(VotePanel, {
      product: PRODUCT,
      accountType: 'guest',
      isAuthenticated: false,
      isActiveIndividual: false,
    }))

    await act(async () => { byTestId('score-7').click() })
    await act(async () => { query<HTMLInputElement>('input[type="checkbox"]').click() })
    await act(async () => { buttonByText('Save rating').click() })
    await flush()

    const stored = sessionStorage.getItem(VOTE_INTENT_STORAGE_KEY)
    expect(stored).toBeTruthy()
    expect(JSON.parse(stored ?? '{}')).toMatchObject({ productId: PRODUCT_ID, score: 7, tried: true, action: 'save' })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(query('a[href*="/login"]').textContent).toContain('Sign in with Google')

    // Simulate Google return to the right product with the intent restored.
    await act(async () => { root.unmount() })
    await render(createElement(VotePanel, {
      product: PRODUCT,
      accountType: 'individual',
      isAuthenticated: true,
      isActiveIndividual: true,
      fromGoogleReturn: true,
    }))
    await flush()
    expect(byTestId('score-7').getAttribute('aria-checked')).toBe('true')
    expect(byTestId('vote-notice').textContent).toContain('review and confirm')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('keeps selection when offline and retries after coming back online', async () => {
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false })
    await render(createElement(VotePanel, {
      product: PRODUCT,
      accountType: 'individual',
      isAuthenticated: true,
      isActiveIndividual: true,
    }))

    await act(async () => { byTestId('score-6').click() })
    await act(async () => { query<HTMLInputElement>('input[type="checkbox"]').click() })
    await act(async () => { buttonByText('Save rating').click() })
    await flush()

    expect(byTestId('offline-status')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(byTestId('score-6').getAttribute('aria-checked')).toBe('true')

    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
    await act(async () => { window.dispatchEvent(new Event('online')) })
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ok: true, status: 'created', message: 'Your rating has been saved.',
        my_vote: 6, vote_count: 5, display_text: '7.4', global_rank: 2,
        distribution: PRODUCT.distribution,
      }),
    })
    await act(async () => { buttonByText('Save rating').click() })
    await flush()
    expect(byTestId('my-vote').textContent).toContain('6/10')
  })

  it('confirms removal via dialog and clears the personal vote', async () => {
    const existingProduct: ProductRatingDetails = { ...PRODUCT, my_vote: 8 }
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ok: true, status: 'removed', message: 'Your rating has been removed.',
        my_vote: null, vote_count: 3, display_text: '7.0', global_rank: 4,
        distribution: Array.from({ length: 10 }, (_, i) => ({ score: i + 1, count: i + 1 === 8 ? 3 : 0 })),
      }),
    })
    await render(createElement(VotePanel, {
      product: existingProduct,
      accountType: 'individual',
      isAuthenticated: true,
      isActiveIndividual: true,
    }))

    expect(buttonByText('Update rating')).toBeTruthy()
    expect(buttonByText('Remove rating')).toBeTruthy()

    await act(async () => { buttonByText('Remove rating').click() })
    const dialog = query('[role="dialog"]')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    await act(async () => { buttonByText('Cancel').click() })
    expect(container.querySelector('[role="dialog"]')).toBeNull()

    await act(async () => { buttonByText('Remove rating').click() })
    const confirmButtons = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'))
    const confirm = confirmButtons.find((button) => button.textContent?.includes('Remove rating'))
    expect(confirm).toBeTruthy()
    await act(async () => { confirm?.click() })
    await flush()

    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/votes/remove?productId='), expect.objectContaining({ method: 'DELETE' }))
    expect(byTestId('my-vote').textContent).toContain('No rating yet')
    expect(byTestId('vote-count').textContent).toBe('3')
  })
})

describe('T12 · personal dashboard', () => {
  it('shows an honest empty taste profile and supports filtering and sorting', async () => {
    await render(createElement(PersonalDashboard, { votes: [], favouritesCount: 0, discoveryCount: 4 }))
    expect(byTestId('empty-taste').textContent).toContain('taste profile appears once you rate')
    expect(byTestId('history-count').textContent).toBe('0')
  })

  it('renders category summaries and filters history without affecting counts', async () => {
    const votes = [
      makeVote(9, '2026-12-24T10:00:00Z', 'Dark Bites'),
      makeVote(4, '2026-12-20T10:00:00Z', 'Salted Crisps', 'snacks'),
    ]
    await render(createElement(PersonalDashboard, { votes, favouritesCount: 1, discoveryCount: 2 }))
    expect(byTestId('taste-descriptor').textContent).toContain('average 6.5/10')
    expect(query('select[aria-label="Filter rating history by category"]')).toBeTruthy()
    expect(query('select[aria-label="Sort rating history"]')).toBeTruthy()

    await act(async () => {
      const select = query<HTMLSelectElement>('select[aria-label="Filter rating history by category"]')
      select.value = 'snacks'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    const list = byTestId('history-list')
    expect(list.textContent).toContain('Salted Crisps')
    expect(list.textContent).not.toContain('Dark Bites')
  })
})
