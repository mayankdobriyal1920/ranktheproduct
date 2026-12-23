import { test, expect } from '@playwright/test'

test.describe('Homepage', () => {
  test('has title and navigation', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/RankTheProduct/)
    await expect(page.locator('nav')).toBeVisible()
    await expect(page.locator('text=RankTheProduct')).toBeVisible()
  })

  test('has search functionality', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('[data-testid="search-input"]')).toBeVisible()
  })
})