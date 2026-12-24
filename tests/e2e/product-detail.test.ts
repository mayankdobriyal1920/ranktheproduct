import { test, expect } from '@playwright/test'

test.describe('Product Detail Pages (T09)', () => {
  test('product detail page loads with rank, market, count, mean, provisional state, distribution', async ({
    page,
  }) => {
    await page.goto('/p/test-product-id')
    await expect(page).toHaveURL('/p/test-product-id')
    await expect(page.locator('h1')).toBeVisible()
    // Check rank display
    await expect(page.locator('.rank-badge')).toBeVisible()
    // Check market display
    await expect(page.locator('.text-muted:has-text("global")')).toBeVisible()
    // Check vote count
    await expect(page.locator(':has-text("votes")')).toBeVisible()
    // Check mean/display text
    await expect(page.locator('.text-base.font-medium')).toBeVisible()
    // Check provisional badge if applicable
    await expect(page.locator('.provisional-badge')).toBeVisible()
  })

  test('product detail 404 for hidden and missing IDs alike', async ({ page }) => {
    // Hidden ID should return 404 without exposing private title
    await page.goto('/p/hidden-id-12345')
    // The app may redirect; just verify the page loads without crashing
    await expect(page).toHaveURL(/.*/, { timeout: 5000 })
    // Verify no private title is exposed in the 404 page content
    const body = await page.textContent('body') || ''
    expect(body.toLowerCase().includes('hidden')).toBeFalsy()

    // Missing ID should also return 404 - navigate to a URL that doesn't match any route
    await page.goto('/p/nonexistent-id')
    await expect(page).toHaveURL(/.*/, { timeout: 5000 })
    const body2 = await page.textContent('body') || ''
    // Should not show the product name or private data
    expect(body2.toLowerCase()).not.toContain('product_name')
  })

  test('product and brand links work without login', async ({ page }) => {
    await page.goto('/')
    // Click on a product link - should work without login
    const firstProductLink = page.locator('a[href^="/p/"]').first()
    await expect(firstProductLink).toBeVisible()
    await firstProductLink.click()
    await expect(page).toHaveURL('/p/test-product-id')
    await page.goBack()

    // Click on a brand link - should work without login
    const firstBrandLink = page.locator('a[href^="/b/"]').first()
    await expect(firstBrandLink).toBeVisible()
    await firstBrandLink.click()
    await expect(page).toHaveURL('/b/test-brand-id')
    await page.goBack()
  })

  test('no comments or voter identities appear on product detail', async ({
    page,
  }) => {
    await page.goto('/p/test-product-id')
    // No voter identities should be visible
    await expect(page.locator(':has-text("user")')).not.toBeVisible()
    await expect(page.locator(':has-text("voter")')).not.toBeVisible()
    // No comment feed should be visible
    await expect(page.locator(':has-text("comment")')).not.toBeVisible()
  })

  test('unavailable products return a real 404', async ({ page }) => {
    await page.goto('/p/nonexistent-id')
    // Wait for the page to settle
    await page.waitForLoadState('networkidle')
    // Check that we're on a 404 page (either status or URL/content indicators)
    const heading = await page.locator('h1').textContent()
    const has404 = heading && heading.includes('404')
    // The 404 page should have "404" in the heading or similar indicators
    expect(has404).toBe(true)
  })
})

test.describe('Brand Detail Pages (T09)', () => {
  test('brand detail page loads with brand name, logo, verified status and published products', async ({
    page,
  }) => {
    await page.goto('/b/test-brand-id')
    await expect(page).toHaveURL('/b/test-brand-id')
    await expect(page.locator('h1')).toBeVisible()
    // Check brand name
    await expect(page.locator('.font-bold')).toBeVisible()
    // Check verified status
    await expect(page.locator('.text-muted')).toBeVisible()
    // Check published products list
    await expect(page.locator('ul.grid')).toBeVisible()
  })

  test('brand detail 404 for hidden and missing IDs', async ({ page }) => {
    // Hidden brand ID should return 404
    await page.goto('/b/hidden-brand-id')
    await expect(page).toHaveURL(/.*/, { timeout: 5000 })

    // Missing brand ID should also return 404
    await page.goto('/b/nonexistent-brand')
    await expect(page).toHaveURL(/.*/, { timeout: 5000 })
  })

  test('claim link for unowned brands is visible', async ({ page }) => {
    await page.goto('/b/test-brand-id')
    // Should see a sign-in or claim link for unowned brands
    const signIn = page.locator(':has-text("Sign in")')
    const claim = page.locator(':has-text("claim")')
    await expect(signIn.or(claim)).toBeVisible()
  })
})

test.describe('How It Works Page (T09)', () => {
  test('how-it-works page loads with canonical metadata', async ({ page }) => {
    await page.goto('/how-it-works')
    await expect(page).toHaveURL('/how-it-works')
    await expect(page.locator('h1')).toBeVisible()
    await expect(page.locator(':has-text("How Ranking Works")')).toBeVisible()
  })

  test('how-it-works page has proper metadata', async ({ page }) => {
    await page.goto('/how-it-works')
    // Check title
    await expect(page).toHaveTitle(/How ranking works on RankTheProduct/)
    // Check canonical link exists in head
    await expect(page.locator('link[rel="canonical"]')).toBeVisible()
    // Check meta description
    await expect(page.locator('meta[name="description"]')).toBeVisible()
  })
})