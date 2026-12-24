# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: rating-interaction.test.ts >> T12 · Rating interaction >> account shows type, own votes and deletion request confirmation
- Location: tests/e2e/rating-interaction.test.ts:270:3

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByTestId('vote-error')
Expected substring: "pending deletion request"
Received string:    "This account type cannot rate products. Use an active individual account."
Timeout: 7000ms

Call log:
  - Expect "toContainText" getByTestId('vote-error') with timeout 7000ms
  - waiting for getByTestId('vote-error')
    18 × locator resolved to <div role="alert" data-testid="vote-error" class="rounded-md border border-border bg-muted/10 p-3 text-sm text-foreground">…</div>
       - unexpected value "This account type cannot rate products. Use an active individual account."

```

```yaml
- alert:
  - paragraph: This account type cannot rate products. Use an active individual account.
```

# Test source

```ts
  190 |     // Seed a competing vote on Vanilla Waves from a second individual
  191 |     await setSession(page, 'token-individual-2')
  192 |     await page.goto(`/p/${P5}/vote`)
  193 |     await page.getByTestId('score-10').click()
  194 |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  195 |     await page.getByRole('button', { name: 'Save rating' }).click()
  196 |     await expect(page.getByTestId('vote-count')).toHaveText('1')
  197 | 
  198 |     await setSession(page, 'token-individual-1')
  199 |     await page.goto(`/p/${P4}/vote`)
  200 |     await page.getByTestId('score-10').click()
  201 |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  202 |     await page.getByRole('button', { name: 'Save rating' }).click()
  203 |     await expect(page.getByTestId('global-rank')).toHaveText('#1')
  204 |     await expect(page.getByTestId('vote-count')).toHaveText('1')
  205 | 
  206 |     await page.getByTestId('score-2').click()
  207 |     await page.getByRole('button', { name: 'Update rating' }).click()
  208 |     await expect(page.getByTestId('vote-notice')).toContainText('updated')
  209 |     await expect(page.getByTestId('vote-count')).toHaveText('1')
  210 |     await expect(page.getByTestId('global-rank')).not.toHaveText('#1')
  211 | 
  212 |     await page.getByRole('button', { name: 'Remove rating' }).click()
  213 |     const dialog = page.getByRole('dialog')
  214 |     await expect(dialog).toBeVisible()
  215 |     await dialog.getByRole('button', { name: 'Remove rating' }).click()
  216 |     await expect(page.getByTestId('vote-count')).toHaveText('0')
  217 |     await expect(page.getByTestId('my-vote')).toContainText('No rating yet')
  218 | 
  219 |     await page.goto('/me/discover')
  220 |     await expect(page.getByTestId('discovery-list')).toContainText('Salted Crisps')
  221 |   })
  222 | 
  223 |   test('favourites persist in a second session, removal leaves votes, and hidden products stay out of discovery', async ({ page, browser }) => {
  224 |     await setSession(page, 'token-individual-1')
  225 |     await page.goto(`/p/${P1}/vote`)
  226 |     await page.getByTestId('score-8').click()
  227 |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  228 |     await page.getByRole('button', { name: 'Save rating' }).click()
  229 |     await expect(page.getByTestId('vote-count')).toHaveText('1')
  230 |     await page.getByRole('button', { name: /Save to favourites/ }).click()
  231 |     await expect(page.getByRole('button', { name: /Saved to favourites/ })).toHaveAttribute('aria-pressed', 'true')
  232 | 
  233 |     // Second browser session for the same Google identity
  234 |     const secondContext = await browser.newContext()
  235 |     const secondPage = await secondContext.newPage()
  236 |     await setSession(secondPage, 'token-individual-1-session-2')
  237 |     await secondPage.goto('/me/favourites')
  238 |     await expect(secondPage.getByText('Example Cocoa Crunch')).toBeVisible()
  239 |     await expect(secondPage.getByTestId(`favourite-score-${P1}`)).toContainText('Your rating: 8/10')
  240 |     await secondPage.getByRole('button', { name: 'Remove favourite' }).click()
  241 |     await expect(secondPage.getByText('No favourites saved yet')).toBeVisible()
  242 |     await secondPage.goto('/me')
  243 |     await expect(secondPage.getByTestId(`vote-score-${P1}`)).toContainText('8/10')
  244 |     await expect(secondPage.getByTestId('taste-descriptor')).toContainText('average 8.0/10')
  245 |     await expect(secondPage.getByTestId('history-count')).toHaveText('1')
  246 | 
  247 |     // Unrate via confirmation on /me
  248 |     await secondPage.getByRole('button', { name: 'Remove', exact: true }).click()
  249 |     await expect(secondPage.getByRole('dialog')).toBeVisible()
  250 |     await secondPage.getByRole('dialog').getByRole('button', { name: 'Remove rating' }).click()
  251 |     await expect(secondPage.getByTestId('history-count')).toHaveText('0')
  252 |     await expect(secondPage.getByTestId('empty-taste')).toBeVisible()
  253 | 
  254 |     await secondPage.goto('/me/discover')
  255 |     const discoverText = await secondPage.getByTestId('discovery-list').textContent()
  256 |     expect(discoverText).toContain('Example Cocoa Crunch')
  257 |     expect(discoverText).not.toContain('Hidden Biscuit')
  258 |     expect(discoverText).not.toContain('Pending Noodles')
  259 |     await secondContext.close()
  260 | 
  261 |     // Hidden and missing products return the same 404
  262 |     const hiddenResponse = await page.goto(`/p/${P2}/vote`)
  263 |     expect(hiddenResponse?.status()).toBe(404)
  264 |     const hiddenBody = await page.locator('body').textContent()
  265 |     const missingResponse = await page.goto(`/p/99999999-9999-9999-9999-999999999999/vote`)
  266 |     expect(missingResponse?.status()).toBe(404)
  267 |     expect(await page.locator('body').textContent()).toBe(hiddenBody)
  268 |   })
  269 | 
  270 |   test('account shows type, own votes and deletion request confirmation', async ({ page }) => {
  271 |     await setSession(page, 'token-individual-1')
  272 |     await page.goto(`/p/${P1}/vote`)
  273 |     await page.getByTestId('score-9').click()
  274 |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  275 |     await page.getByRole('button', { name: 'Save rating' }).click()
  276 |     await expect(page.getByTestId('vote-count')).toHaveText('1')
  277 | 
  278 |     await page.goto('/account')
  279 |     await expect(page.getByTestId('account-type')).toContainText('Individual')
  280 |     await expect(page.getByText('Example Cocoa Crunch')).toBeVisible()
  281 |     await page.getByRole('button', { name: 'Request account deletion' }).click()
  282 |     await expect(page.getByRole('dialog')).toBeVisible()
  283 |     await page.getByRole('dialog').getByRole('button', { name: 'Request deletion' }).click()
  284 |     await expect(page.getByText('Deletion requested')).toBeVisible()
  285 | 
  286 |     await page.goto(`/p/${P4}/vote`)
  287 |     await page.getByTestId('score-8').click()
  288 |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  289 |     await page.getByRole('button', { name: 'Save rating' }).click()
> 290 |     await expect(page.getByTestId('vote-error')).toContainText('pending deletion request')
      |                                                  ^ Error: expect(locator).toContainText(expected) failed
  291 |   })
  292 | })
  293 | 
```