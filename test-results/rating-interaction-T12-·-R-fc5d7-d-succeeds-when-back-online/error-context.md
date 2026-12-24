# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: rating-interaction.test.ts >> T12 · Rating interaction >> offline retry keeps selection and succeeds when back online
- Location: tests/e2e/rating-interaction.test.ts:142:3

# Error details

```
TimeoutError: locator.click: Timeout 10000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Save rating' })
    - locator resolved to <button disabled type="button" aria-busy="false" class="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">Save rating</button>
  - attempting click action
    2 × waiting for element to be visible, enabled and stable
      - element is not enabled
    - retrying click action
    - waiting 20ms
    2 × waiting for element to be visible, enabled and stable
      - element is not enabled
    - retrying click action
      - waiting 100ms
    19 × waiting for element to be visible, enabled and stable
       - element is not enabled
     - retrying click action
       - waiting 500ms

```

# Page snapshot

```yaml
- generic [ref=e1]:
  - link "Skip to main content" [ref=e2] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=e3]:
    - navigation "Main navigation" [ref=e4]:
      - link "RankTheProduct" [ref=e5] [cursor=pointer]:
        - /url: /
      - generic [ref=e6]:
        - link "Browse rankings" [ref=e7] [cursor=pointer]:
          - /url: /
        - link "My ratings" [ref=e8] [cursor=pointer]:
          - /url: /me
  - main [ref=e9]:
    - generic [ref=e10]:
      - link "← Back to Example Cocoa Crunch" [ref=e11] [cursor=pointer]:
        - /url: /p/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb
      - heading "Rate Example Cocoa Crunch" [level=1] [ref=e12]
      - paragraph [ref=e13]: Example Foods · chocolates · global
    - generic [ref=e14]:
      - region "Community ratings" [ref=e15]:
        - generic [ref=e16]:
          - heading "Community ratings" [level=2] [ref=e17]
          - text: Community rankings · global votes
        - generic [ref=e18]:
          - generic [ref=e19]:
            - term [ref=e20]: Displayed score
            - definition [ref=e21]: No ratings yet
          - generic [ref=e22]:
            - term [ref=e23]: Eligible votes
            - definition [ref=e24]: "0"
          - generic [ref=e25]:
            - term [ref=e26]: Global rank
            - definition [ref=e27]: "#1"
          - generic [ref=e28]:
            - term [ref=e29]: Your rating
            - definition [ref=e30]: No rating yet
        - generic "Rating distribution" [ref=e31]:
          - paragraph [ref=e32]: Score distribution (1–10)
          - list [ref=e33]:
            - listitem [ref=e34]:
              - text: "0"
              - 'img "Score 1, Disliked: 0 votes" [ref=e35]'
              - text: "1"
            - listitem [ref=e36]:
              - text: "0"
              - 'img "Score 2, Very poor: 0 votes" [ref=e37]'
              - text: "2"
            - listitem [ref=e38]:
              - text: "0"
              - 'img "Score 3, Poor: 0 votes" [ref=e39]'
              - text: "3"
            - listitem [ref=e40]:
              - text: "0"
              - 'img "Score 4, Below average: 0 votes" [ref=e41]'
              - text: "4"
            - listitem [ref=e42]:
              - text: "0"
              - 'img "Score 5, Average: 0 votes" [ref=e43]'
              - text: "5"
            - listitem [ref=e44]:
              - text: "0"
              - 'img "Score 6, Good: 0 votes" [ref=e45]'
              - text: "6"
            - listitem [ref=e46]:
              - text: "0"
              - 'img "Score 7, Very good: 0 votes" [ref=e47]'
              - text: "7"
            - listitem [ref=e48]:
              - text: "0"
              - 'img "Score 8, Great: 0 votes" [ref=e49]'
              - text: "8"
            - listitem [ref=e50]:
              - text: "0"
              - 'img "Score 9, Excellent: 0 votes" [ref=e51]'
              - text: "9"
            - listitem [ref=e52]:
              - text: "0"
              - 'img "Score 10, Loved: 0 votes" [ref=e53]'
              - text: "10"
          - paragraph [ref=e54]: "Histogram total: 0 votes"
      - region "Rate this product" [ref=e55]:
        - generic [ref=e56]:
          - heading "Rate this product" [level=2] [ref=e57]
          - button "☆ Save to favourites" [ref=e58] [cursor=pointer]
        - paragraph [ref=e59]: Choose one number from 1 (Disliked) to 10 (Loved). No score is selected until you choose one.
        - generic [ref=e60]:
          - paragraph [ref=e61]: Your score (required)
          - radiogroup "Your score (required)" [required] [ref=e62]:
            - radio "Score 1 of 10, Disliked" [ref=e63] [cursor=pointer]:
              - text: 1Disliked
              - generic [ref=e64]: Disliked
            - radio "Score 2 of 10, Very poor" [ref=e65] [cursor=pointer]:
              - text: "2"
              - generic [ref=e66]: Very poor
            - radio "Score 3 of 10, Poor" [ref=e67] [cursor=pointer]:
              - text: "3"
              - generic [ref=e68]: Poor
            - radio "Score 4 of 10, Below average" [ref=e69] [cursor=pointer]:
              - text: "4"
              - generic [ref=e70]: Below average
            - radio "Score 5 of 10, Average" [ref=e71] [cursor=pointer]:
              - text: "5"
              - generic [ref=e72]: Average
            - radio "Score 6 of 10, Good" [ref=e73] [cursor=pointer]:
              - text: "6"
              - generic [ref=e74]: Good
            - radio "Score 7 of 10, Very good" [checked] [ref=e75] [cursor=pointer]:
              - text: "7"
              - generic [ref=e76]: Very good
            - radio "Score 8 of 10, Great" [ref=e77] [cursor=pointer]:
              - text: "8"
              - generic [ref=e78]: Great
            - radio "Score 9 of 10, Excellent" [ref=e79] [cursor=pointer]:
              - text: "9"
              - generic [ref=e80]: Excellent
            - radio "Score 10 of 10, Loved" [ref=e81] [cursor=pointer]:
              - text: 10Loved
              - generic [ref=e82]: Loved
          - paragraph [ref=e83]: "Selected: 7 of 10,"
        - generic [ref=e85]:
          - checkbox "Have you tried this product?Only rate foods you have personally tried. Confirmation is required to save or update." [checked] [active] [ref=e86]
          - generic [ref=e87]: Have you tried this product?Only rate foods you have personally tried. Confirmation is required to save or update.
        - status [ref=e89]: Offline — your selection is saved locally. Retry when connected.
        - button "Save rating" [disabled] [ref=e91] [cursor=pointer]
        - paragraph [ref=e92]: Your ratings and favourites are private. No voter identities are shown publicly.
  - alert [ref=e93]
```

# Test source

```ts
  48  |     httpOnly: false,
  49  |     sameSite: 'Lax',
  50  |   }])
  51  | }
  52  | 
  53  | test.beforeEach(async () => {
  54  |   await stubPost('/__test/reset')
  55  | })
  56  | 
  57  | test.describe('T12 · Rating interaction', () => {
  58  |   test('guest returns to right product with no default and no submitted vote', async ({ page }) => {
  59  |     const voteRequests: string[] = []
  60  |     page.on('request', (request) => {
  61  |       if (request.url().includes('/api/votes')) voteRequests.push(request.url())
  62  |     })
  63  | 
  64  |     await page.goto(`/p/${P1}/vote`)
  65  |     await expect(page.getByRole('heading', { name: `Rate Example Cocoa Crunch` })).toBeVisible()
  66  |     expect(await page.getByRole('radio').count()).toBe(10)
  67  |     expect(await page.locator('[role="radio"][aria-checked="true"]').count()).toBe(0)
  68  |     await expect(page.getByRole('button', { name: 'Save rating' })).toBeDisabled()
  69  |     await expect(page.getByRole('checkbox', { name: /Have you tried this product/ })).not.toBeChecked()
  70  | 
  71  |     await page.getByTestId('score-8').click()
  72  |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  73  |     await page.getByRole('button', { name: 'Save rating' }).click()
  74  |     await expect(page.getByRole('link', { name: /Sign in with Google/ })).toBeVisible()
  75  |     expect(voteRequests).toHaveLength(0)
  76  | 
  77  |     const intent = await page.evaluate(() => window.sessionStorage.getItem('rtp_pending_vote_intent'))
  78  |     expect(intent).toContain(P1)
  79  |     expect(intent).toContain('"score":8')
  80  |   })
  81  | 
  82  |   test('Google return restores selection without auto-submitting and saves explicitly', async ({ page }) => {
  83  |     await page.goto(`/p/${P1}/vote`)
  84  |     await page.getByTestId('score-8').click()
  85  |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  86  |     await page.getByRole('button', { name: 'Save rating' }).click()
  87  | 
  88  |     await setSession(page, 'token-individual-1')
  89  |     await page.goto(`/p/${P1}/vote?resumed_from=google_callback`)
  90  |     await expect(page.getByTestId('vote-notice')).toContainText('review and confirm')
  91  |     await expect(page.getByTestId('score-8')).toHaveAttribute('aria-checked', 'true')
  92  |     await expect(page.getByTestId('vote-count')).toHaveText('0')
  93  |     await expect(page.getByTestId('my-vote')).toContainText('No rating yet')
  94  | 
  95  |     await page.getByRole('button', { name: 'Save rating' }).click()
  96  |     await expect(page.getByTestId('vote-notice')).toContainText('Your rating has been saved')
  97  |     await expect(page.getByTestId('vote-count')).toHaveText('1')
  98  |     await expect(page.getByTestId('display-text')).toHaveText('8.0 Provisional')
  99  |     await expect(page.getByTestId('global-rank')).toHaveText('#1')
  100 |     await expect(page.getByTestId('my-vote')).toContainText('8/10')
  101 |     await expect(page.getByTestId('distribution-total')).toHaveText('Histogram total: 1 vote')
  102 |   })
  103 | 
  104 |   test('keyboard voting navigates all ten scores with Arrow/Home/End', async ({ page }) => {
  105 |     await setSession(page, 'token-individual-1')
  106 |     await page.goto(`/p/${P1}/vote`)
  107 | 
  108 |     const first = page.getByTestId('score-1')
  109 |     await first.focus()
  110 |     await page.keyboard.press('ArrowRight')
  111 |     await expect(page.getByTestId('score-2')).toHaveAttribute('aria-checked', 'true')
  112 |     await expect(page.getByTestId('score-2')).toBeFocused()
  113 |     await page.keyboard.press('ArrowRight')
  114 |     await expect(page.getByTestId('score-3')).toHaveAttribute('aria-checked', 'true')
  115 |     await page.keyboard.press('End')
  116 |     await expect(page.getByTestId('score-10')).toHaveAttribute('aria-checked', 'true')
  117 |     await page.keyboard.press('ArrowRight')
  118 |     await expect(page.getByTestId('score-1')).toHaveAttribute('aria-checked', 'true')
  119 |     await page.keyboard.press('ArrowLeft')
  120 |     await expect(page.getByTestId('score-10')).toHaveAttribute('aria-checked', 'true')
  121 |     await page.keyboard.press('Home')
  122 |     await expect(page.getByTestId('score-1')).toHaveAttribute('aria-checked', 'true')
  123 |   })
  124 | 
  125 |   test('expired session preserves intent and requires sign-in again', async ({ page }) => {
  126 |     await setSession(page, 'expired-token')
  127 |     await page.goto(`/p/${P1}/vote`)
  128 |     await page.getByTestId('score-6').click()
  129 |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  130 |     await page.getByRole('button', { name: 'Save rating' }).click()
  131 |     await expect(page.getByTestId('vote-error')).toContainText('sign in with Google')
  132 |     await expect(page.getByTestId('score-6')).toHaveAttribute('aria-checked', 'true')
  133 | 
  134 |     await setSession(page, 'token-individual-1')
  135 |     await page.reload()
  136 |     await expect(page.getByTestId('score-6')).toHaveAttribute('aria-checked', 'true')
  137 |     await expect(page.getByTestId('vote-count')).toHaveText('0')
  138 |     await page.getByRole('button', { name: 'Save rating' }).click()
  139 |     await expect(page.getByTestId('vote-count')).toHaveText('1')
  140 |   })
  141 | 
  142 |   test('offline retry keeps selection and succeeds when back online', async ({ page }) => {
  143 |     await setSession(page, 'token-individual-1')
  144 |     await page.goto(`/p/${P1}/vote`)
  145 |     await page.getByTestId('score-7').click()
  146 |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  147 |     await page.context().setOffline(true)
> 148 |     await page.getByRole('button', { name: 'Save rating' }).click()
      |                                                             ^ TimeoutError: locator.click: Timeout 10000ms exceeded.
  149 |     await expect(page.getByTestId('offline-status')).toBeVisible()
  150 |     await expect(page.getByTestId('score-7')).toHaveAttribute('aria-checked', 'true')
  151 | 
  152 |     await page.context().setOffline(false)
  153 |     await page.getByRole('button', { name: 'Save rating' }).click()
  154 |     await expect(page.getByTestId('vote-count')).toHaveText('1')
  155 |     await expect(page.getByTestId('my-vote')).toContainText('7/10')
  156 |   })
  157 | 
  158 |   test('rate limiting shows retry message and preserves selection', async ({ page }) => {
  159 |     await stubPost('/__test/config', { rateLimited: true })
  160 |     await setSession(page, 'token-individual-1')
  161 |     await page.goto(`/p/${P1}/vote`)
  162 |     await page.getByTestId('score-9').click()
  163 |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  164 |     await page.getByRole('button', { name: 'Save rating' }).click()
  165 |     await expect(page.getByTestId('vote-error')).toContainText('20 rating changes per minute')
  166 |     await expect(page.getByTestId('vote-error')).toContainText('Your selection (9/10) has been kept.')
  167 |     await expect(page.getByTestId('score-9')).toHaveAttribute('aria-checked', 'true')
  168 |     await expect(page.getByTestId('retry-countdown')).toBeVisible()
  169 |     await expect(page.getByTestId('vote-count')).toHaveText('0')
  170 |   })
  171 | 
  172 |   test('pending actions are disabled to prevent duplicate submissions', async ({ page }) => {
  173 |     await stubPost('/__test/config', { delayMs: 900 })
  174 |     const posts: string[] = []
  175 |     page.on('request', (request) => {
  176 |       if (request.url().endsWith('/api/votes') && request.method() === 'POST') posts.push(request.url())
  177 |     })
  178 |     await setSession(page, 'token-individual-1')
  179 |     await page.goto(`/p/${P1}/vote`)
  180 |     await page.getByTestId('score-8').click()
  181 |     await page.getByRole('checkbox', { name: /Have you tried this product/ }).check()
  182 |     await page.getByRole('button', { name: 'Save rating' }).click()
  183 |     await expect(page.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  184 |     await expect(page.getByTestId('score-5')).toBeDisabled()
  185 |     expect(posts).toHaveLength(1)
  186 |     await expect(page.getByTestId('vote-count')).toHaveText('1')
  187 |   })
  188 | 
  189 |   test('rank changes after edit and removal and removed votes return to discovery', async ({ page }) => {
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
```