import { test, expect } from '@playwright/test'

test.describe('Product Detail Pages', () => {
  test('product detail page loads', async ({ page }) => {
    await page.goto('/p/test-product-id')
    await expect(page).toHaveURL(/\/p\/test-product-id/)
    await expect(page.locator('h1')).toBeVisible()
  })

  test('brand detail page loads', async ({ page }) => {
    await page.goto('/b/test-brand-id')
    await expect(page).toHaveURL(/\/b\/test-brand-id/)
    await expect(page.locator('h1')).toBeVisible()
  })
})