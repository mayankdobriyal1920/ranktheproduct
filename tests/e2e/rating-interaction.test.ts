/**
 * T12 · Browser E2E verification using synthetic local Supabase stub.
 * Covers guest return, keyboard voting, expired session, offline retry,
 * rate limiting, duplicate prevention, rank changes after edit/removal,
 * persistent favourites across sessions, discovery and hidden records.
 */

import { test, expect, type Page } from '@playwright/test'

const STUB = 'http://127.0.0.1:54329'
const U1 = '11111111-1111-1111-1111-111111111111'
const P1 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const P2 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc'
const P4 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbe'
const P5 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbf'
const COOKIE_NAME = 'sb-127-auth-token'

async function stubPost(path: string, body: Record<string, unknown> = {}): Promise<void> {
  await fetch(`${STUB}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function setSession(page: Page, token: string | null): Promise<void> {
  if (!token) {
    await page.context().clearCookies()
    return
  }
  const userId = token.startsWith('token-individual-2')
    ? '11111111-1111-1111-1111-111111111112'
    : token === 'token-brand'
      ? '22222222-2222-2222-2222-222222222222'
      : U1
  await page.context().addCookies([{
    name: COOKIE_NAME,
    value: JSON.stringify({
      access_token: token,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: 'synthetic-refresh-token',
      user: { id: userId, aud: 'authenticated', role: 'authenticated' },
    }),
    domain: 'localhost',
    path: '/',
    httpOnly: false,
    sameSite: 'Lax',
  }])
}

test.beforeEach(async () => {
  await stubPost('/__test/reset')
})

test.describe('T12 · Rating interaction', () => {
  test('guest returns to right product with no default and no submitted vote', async ({ page }) => {
    const voteRequests: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/api/votes')) voteRequests.push(request.url())
    })

    await page.goto(`/p/${P1}/vote`)
    await expect(page.getByRole('heading', { name: `Rate Example Cocoa Crunch` })).toBeVisible()
    expect(await page.getByRole('radio').count()).toBe(10)
    expect(await page.locator('[role="radio"][aria-checked="true"]').count()).toBe(0)
    await expect(page.getByRole('button', { name: 'Save rating' })).toBeDisabled()
    await expect(page.getByRole('checkbox', { name: /Have you tried this product/ })).not.toBeChecked()

    await page.getByTestId('score-8').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByRole('link', { name: /Sign in with Google/ })).toBeVisible()
    expect(voteRequests).toHaveLength(0)

    const intent = await page.evaluate(() => window.sessionStorage.getItem('rtp_pending_vote_intent'))
    expect(intent).toContain(P1)
    expect(intent).toContain('"score":8')
  })

  test('Google return restores selection without auto-submitting and saves explicitly', async ({ page }) => {
    await page.goto(`/p/${P1}/vote`)
    await page.getByTestId('score-8').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.getByRole('button', { name: 'Save rating' }).click()

    await setSession(page, 'token-individual-1')
    await page.goto(`/p/${P1}/vote?resumed_from=google_callback`)
    await expect(page.getByTestId('vote-notice')).toContainText('review and confirm')
    await expect(page.getByTestId('score-8')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('vote-count')).toHaveText('0')
    await expect(page.getByTestId('my-vote')).toContainText('No rating yet')

    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('vote-notice')).toContainText('Your rating has been saved')
    await expect(page.getByTestId('vote-count')).toHaveText('1')
    await expect(page.getByTestId('display-text')).toHaveText('8.0 Provisional')
    await expect(page.getByTestId('global-rank')).toHaveText('#1')
    await expect(page.getByTestId('my-vote')).toContainText('8/10')
    await expect(page.getByTestId('distribution-total')).toHaveText('Histogram total: 1 vote')
  })

  test('keyboard voting navigates all ten scores with Arrow/Home/End', async ({ page }) => {
    await setSession(page, 'token-individual-1')
    await page.goto(`/p/${P1}/vote`)

    const first = page.getByTestId('score-1')
    await first.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('score-2')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('score-2')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('score-3')).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('End')
    await expect(page.getByTestId('score-10')).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('score-1')).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('ArrowLeft')
    await expect(page.getByTestId('score-10')).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('Home')
    await expect(page.getByTestId('score-1')).toHaveAttribute('aria-checked', 'true')
  })

  test('expired session preserves intent and requires sign-in again', async ({ page }) => {
    await setSession(page, 'expired-token')
    await page.goto(`/p/${P1}/vote`)
    await page.getByTestId('score-6').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('vote-error')).toContainText('sign in with Google')
    await expect(page.getByTestId('score-6')).toHaveAttribute('aria-checked', 'true')

    await setSession(page, 'token-individual-1')
    await page.reload()
    await expect(page.getByTestId('score-6')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('vote-count')).toHaveText('0')
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('vote-count')).toHaveText('1')
  })

  test('offline retry keeps selection and succeeds when back online', async ({ page }) => {
    await setSession(page, 'token-individual-1')
    await page.goto(`/p/${P1}/vote`)
    await page.getByTestId('score-7').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.context().setOffline(true)
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('offline-status')).toBeVisible()
    await expect(page.getByTestId('score-7')).toHaveAttribute('aria-checked', 'true')

    await page.context().setOffline(false)
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('vote-count')).toHaveText('1')
    await expect(page.getByTestId('my-vote')).toContainText('7/10')
  })

  test('rate limiting shows retry message and preserves selection', async ({ page }) => {
    await stubPost('/__test/config', { rateLimited: true })
    await setSession(page, 'token-individual-1')
    await page.goto(`/p/${P1}/vote`)
    await page.getByTestId('score-9').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('vote-error')).toContainText('20 rating changes per minute')
    await expect(page.getByTestId('vote-error')).toContainText('Your selection (9/10) has been kept.')
    await expect(page.getByTestId('score-9')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('retry-countdown')).toBeVisible()
    await expect(page.getByTestId('vote-count')).toHaveText('0')
  })

  test('pending actions are disabled to prevent duplicate submissions', async ({ page }) => {
    await stubPost('/__test/config', { delayMs: 900 })
    const posts: string[] = []
    page.on('request', (request) => {
      if (request.url().endsWith('/api/votes') && request.method() === 'POST') posts.push(request.url())
    })
    await setSession(page, 'token-individual-1')
    await page.goto(`/p/${P1}/vote`)
    await page.getByTestId('score-8').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    await expect(page.getByTestId('score-5')).toBeDisabled()
    expect(posts).toHaveLength(1)
    await expect(page.getByTestId('vote-count')).toHaveText('1')
  })

  test('rank changes after edit and removal and removed votes return to discovery', async ({ page }) => {
    // Seed a competing vote on Vanilla Waves from a second individual
    await setSession(page, 'token-individual-2')
    await page.goto(`/p/${P5}/vote`)
    await page.getByTestId('score-10').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('vote-count')).toHaveText('1')

    await setSession(page, 'token-individual-1')
    await page.goto(`/p/${P4}/vote`)
    await page.getByTestId('score-10').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('global-rank')).toHaveText('#1')
    await expect(page.getByTestId('vote-count')).toHaveText('1')

    await page.getByTestId('score-2').click()
    await page.getByRole('button', { name: 'Update rating' }).click()
    await expect(page.getByTestId('vote-notice')).toContainText('updated')
    await expect(page.getByTestId('vote-count')).toHaveText('1')
    await expect(page.getByTestId('global-rank')).not.toHaveText('#1')

    await page.getByRole('button', { name: 'Remove rating' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Remove rating' }).click()
    await expect(page.getByTestId('vote-count')).toHaveText('0')
    await expect(page.getByTestId('my-vote')).toContainText('No rating yet')

    await page.goto('/me/discover')
    await expect(page.getByTestId('discovery-list')).toContainText('Salted Crisps')
  })

  test('favourites persist in a second session, removal leaves votes, and hidden products stay out of discovery', async ({ page, browser }) => {
    await setSession(page, 'token-individual-1')
    await page.goto(`/p/${P1}/vote`)
    await page.getByTestId('score-8').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('vote-count')).toHaveText('1')
    await page.getByRole('button', { name: /Save to favourites/ }).click()
    await expect(page.getByRole('button', { name: /Saved to favourites/ })).toHaveAttribute('aria-pressed', 'true')

    // Second browser session for the same Google identity
    const secondContext = await browser.newContext()
    const secondPage = await secondContext.newPage()
    await setSession(secondPage, 'token-individual-1-session-2')
    await secondPage.goto('/me/favourites')
    await expect(secondPage.getByText('Example Cocoa Crunch')).toBeVisible()
    await expect(secondPage.getByTestId(`favourite-score-${P1}`)).toContainText('Your rating: 8/10')
    await secondPage.getByRole('button', { name: 'Remove favourite' }).click()
    await expect(secondPage.getByText('No favourites saved yet')).toBeVisible()
    await secondPage.goto('/me')
    await expect(secondPage.getByTestId(`vote-score-${P1}`)).toContainText('8/10')
    await expect(secondPage.getByTestId('taste-descriptor')).toContainText('average 8.0/10')
    await expect(secondPage.getByTestId('history-count')).toHaveText('1')

    // Unrate via confirmation on /me
    await secondPage.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(secondPage.getByRole('dialog')).toBeVisible()
    await secondPage.getByRole('dialog').getByRole('button', { name: 'Remove rating' }).click()
    await expect(secondPage.getByTestId('history-count')).toHaveText('0')
    await expect(secondPage.getByTestId('empty-taste')).toBeVisible()

    await secondPage.goto('/me/discover')
    const discoverText = await secondPage.getByTestId('discovery-list').textContent()
    expect(discoverText).toContain('Example Cocoa Crunch')
    expect(discoverText).not.toContain('Hidden Biscuit')
    expect(discoverText).not.toContain('Pending Noodles')
    await secondContext.close()

    // Hidden and missing products return the same 404
    const hiddenResponse = await page.goto(`/p/${P2}/vote`)
    expect(hiddenResponse?.status()).toBe(404)
    const hiddenBody = await page.locator('body').textContent()
    const missingResponse = await page.goto(`/p/99999999-9999-9999-9999-999999999999/vote`)
    expect(missingResponse?.status()).toBe(404)
    expect(await page.locator('body').textContent()).toBe(hiddenBody)
  })

  test('account shows type, own votes and deletion request confirmation', async ({ page }) => {
    await setSession(page, 'token-individual-1')
    await page.goto(`/p/${P1}/vote`)
    await page.getByTestId('score-9').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('vote-count')).toHaveText('1')

    await page.goto('/account')
    await expect(page.getByTestId('account-type')).toContainText('Individual')
    await expect(page.getByText('Example Cocoa Crunch')).toBeVisible()
    await page.getByRole('button', { name: 'Request account deletion' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Request deletion' }).click()
    await expect(page.getByText('Deletion requested')).toBeVisible()

    await page.goto(`/p/${P4}/vote`)
    await page.getByTestId('score-8').click()
    await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
    await page.getByRole('button', { name: 'Save rating' }).click()
    await expect(page.getByTestId('vote-error')).toContainText('pending deletion request')
  })
})
