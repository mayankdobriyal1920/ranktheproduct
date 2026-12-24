import { chromium, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
const expect = baseExpect.configure({ timeout: 60000 })
const base = 'http://127.0.0.1:34678'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
})
const output = 'catalogue-evidence'
fs.mkdirSync(output, { recursive: true })
try {
  const ssr = await browser.newPage({ javaScriptEnabled: false })
  await ssr.goto(base)
  await expect(ssr.locator('ol li')).toHaveCount(20)
  await ssr.close()
  for (const width of [1360, 360, 390, 820]) {
    const page = await browser.newPage({ viewport: { width, height: 860 } })
    const errors = []
    page.setDefaultTimeout(60000)
    page.on('response', r => { if (width === 1360 && /\/(b|p)\//.test(r.url())) process.stdout.write(r.status()+' '+new URL(r.url()).pathname+'\n') })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(base)
    const rows = page.locator('ol li')
    await expect(rows).toHaveCount(20)
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
    await page.screenshot({ path: output + '/' + width + '.png' })
    for (const count of [40, 41]) {
      await page
        .getByRole('button', { name: 'Load more' })
        .scrollIntoViewIfNeeded()
      await expect(rows).toHaveCount(count)
    }
    await page.getByRole('button', { name: 'Snacks' }).click()
    await expect(rows).toHaveCount(9)
    await page.getByRole('searchbox').fill('xyz')
    await expect(page.getByText('No products found')).toBeVisible()
    await page.getByText('Clear filters').click()
    await expect(rows).toHaveCount(20)
    await page.getByRole('searchbox').fill('simulate-failure')
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
    await page.getByRole('searchbox').fill('Mango')
    await expect(rows).toHaveCount(8)
    if (width === 1360) {
      await rows.first().getByRole('link', { name: /^Mango/ }).click()
      await expect(page.getByTestId('vote-count')).toHaveText('10')
      await page.waitForURL(/\/p\/[0-9a-f-]+$/)
      await page.waitForLoadState('networkidle')
      const brandLink = page.getByRole('link', { name: 'Test Kitchen' })
      const brandPath = await brandLink.getAttribute('href')
      expect(brandPath).toMatch(/^\/b\/[0-9a-f-]+$/)
      await brandLink.focus()
      await brandLink.press('Enter')
      await page.waitForURL(base + brandPath)
      await expect(
        page.getByRole('heading', { name: 'Test Kitchen' }),
      ).toBeVisible()
      await expect(page.locator('ul li')).toHaveCount(41)
      expect(
        (await page.request.get(base + '/api/products?offset=-1')).status(),
      ).toBe(400)
      expect((await page.request.post(base + '/api/media')).status()).toBe(503)
    }
    expect(errors).toEqual([])
    process.stdout.write(width + 'px passed\n')
    await page.close()
  }
} finally {
  await browser.close()
}
