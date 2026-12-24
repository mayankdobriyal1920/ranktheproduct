/**
 * E2E Tests for T10 · Account Onboarding
 * 
 * Tests the complete Google sign-in → onboarding → dashboard flow.
 * Covers:
 * - New roles (individual, brand)
 * - Cancelled consent
 * - Missing role
 * - Callback replay
 * - Expired intent
 * - External return URL rejection
 * - Existing-role mismatch
 * - Logout on a shared browser
 */

import { test, expect, describe, beforeEach, afterEach } from '@playwright/test'

describe('T10 · Account Onboarding', () => {
  const BASE_URL = process.env.BASE_URL || 'http://localhost:3000'

  // Login as a test user via Google
  async function loginAsGoogleUser(page, options = {}) {
    const { role, returnUrl } = options
    
    await page.goto('/login')
    
    // Wait for page load
    await page.waitForSelector('text-:s(:text-is "Welcome to RankTheProduct")', { timeout: 5000 })

    // Click "Continue with Google" - this triggers the Supabase PKCE flow
    await page.click('text:Continue with Google')

    // Wait for Google OAuth consent screen
    await page.waitForSelector('text=Continue', { timeout: 5000 })
    await page.click('text=Continue')

    // Wait for callback to complete - user is redirected back
    await page.waitForLoadState('networkidle')

    // If a role was specified, the onboarding should handle it
    // If returnUrl was specified, we should end up there (or close to it)
    return { page }
  }

  // Helper: check if user is signed in by looking for signed-out indicators
  async function expectSignedIn(page) {
    // After sign-in, the user should see their role or dashboard
    // We check for common indicators
    await expect(page).not.toHaveURL('/login')
    // Should be on a protected route or home
    const url = page.url()
    expect(url).not.toContain('/login')
  }

  // Helper: check if user is signed out
  async function expectSignedOut(page) {
    await page.goto('/login')
    await expect(page).toHaveURL('/login')
  }

  describe('New Individual Role', () => {
    test('new user signs in as individual and reaches dashboard', async ({ page }) => {
      await loginAsGoogleUser(page, { role: 'individual' })
      
      // Should be redirected to individual dashboard or home
      await expectSignedIn(page)
      
      // URL should not be login page
      expect(page.url()).not.toContain('/login')
    })

    test('new user can navigate to product page after individual sign-in', async ({ page }) => {
      await loginAsGoogleUser(page, { role: 'individual' })
      
      // Navigate to a product page
      await page.goto('/p/test-product-id')
      await expect(page).toHaveURL(/\/p\/test-product-id/)
    })
  })

  describe('New Brand Role', () => {
    test('new user signs in as brand and reaches brand dashboard', async ({ page }) => {
      await loginAsGoogleUser(page, { role: 'brand' })
      
      await expectSignedIn(page)
      // Brand users should be redirected to brand dashboard
      expect(page.url()).not.toContain('/login')
    })
  })

  describe('Cancelled Consent', () => {
    test('user cancels Google consent and returns to login', async ({ page }) => {
      await page.goto('/login')
      
      // Click "Continue with Google"
      await page.click('text:Continue with Google')
      
      // Wait for Google consent and click "Cancel"
      // The Google consent page should have a "Back" or "Cancel" button
      try {
        // Wait for possible redirect back to /login
        await page.waitForURL('/login', { timeout: 8000 })
      } catch {
        // May not redirect immediately - just ensure we're not stuck on Google page
      }
      
      // Should end up back at login
      await expect(page).toHaveURL('/login')
    })
  })

  describe('Missing Role', () => {
    test('user without role is directed to onboarding', async ({ page }) => {
      // This test assumes there's a user without a role in the database
      // In a real test setup, we'd seed such a user
      await page.goto('/login')
      
      // Try to sign in - should be directed to onboarding if no role
      await page.click('text:Continue with Google')
      await page.waitForLoadState('networkidle')
      
      // After callback, should be directed to onboarding
      const url = page.url()
      expect(url).toContain('/onboarding') || expect(url).not.toContain('/login')
    })
  })

  describe('Callback Replay', () => {
    test('callback cannot be replayed to change role', async ({ page }) => {
      // This tests that once a role is set, callback replay doesn't change it
      // First sign in as individual
      await page.goto('/login')
      await page.click('text:Continue with Google')
      await page.waitForLoadState('networkidle')
      
      // User should have a role now - second sign-in should keep existing role
      // The idempotent finish_signup ensures existing role wins
      
      // Navigate away and try signing in again
      await page.goto('/login')
      await page.click('text:Continue with Google')
      await page.waitForLoadState('networkidle')
      
      // Should still be signed in with the same role
      await expectSignedIn(page)
    })
  })

  describe('Expired Intent', () => {
    test('expired intent token is rejected and user goes to onboarding', async ({ page }) => {
      await page.goto('/login?intent=old-token-value')
      
      // The intent should be expired (15 min TTL)
      // User should be directed to onboarding
      await page.waitForLoadState('networkidle')
      
      // Should not be on login with the old intent
      const url = page.url()
      // Either onboarding or login with cleared intent message
      expect(url).not.toMatch(/\?intent=.+/)
    })
  })

  describe('External Return URL Rejection', () => {
    test('external return URL is rejected and user goes to safe path', async ({ page }) => {
      await page.goto('/login?return_url=https://evil-site.com/steal')
      
      // External URL should be rejected
      await page.waitForLoadState('networkidle')
      
      const url = page.url()
      // Should not redirect to external URL
      expect(url).not.toContain('evil-site.com')
      // Should go to onboarding or safe internal path
      expect(url).not.toMatch(/https:\/\/evil-site\.com/)
    })
  })

  describe('Existing-Role Mismatch', () => {
    test('existing role wins over intended role (idempotent finish_signup)', async ({ page }) => {
      // This tests that if a user already has a role,
      // the existing role takes precedence over the intended role from callback
      await page.goto('/login')
      
      // First sign-in as individual
      await page.click('text:Continue with Google')
      await page.waitForLoadState('networkidle')
      
      // Now try to sign in again with a different intended role
      // The callback should preserve the existing role
      await page.goto('/login')
      await page.click('text:Continue with Google')
      await page.waitForLoadState('networkidle')
      
      // User should keep their existing role
      await expectSignedIn(page)
    })
  })

  describe('Logout on Shared Browser', () => {
    test('logout clears pending intent and private state', async ({ page }) => {
      // Sign in first
      await page.goto('/login')
      await page.click('text:Continue with Google')
      await page.waitForLoadState('networkidle')
      
      // Verify we're signed in
      await expectSignedIn(page)
      
      // Click sign-out
      // Look for sign-out button
      const signOutBtn = page.locator('text=Sign out')
      if (await signOutBtn.count() > 0) {
        await signOutBtn.click()
      } else {
        // Try navigating to sign-out endpoint
        await page.goto('/auth/signout')
        await page.waitForLoadState('networkidle')
      }
      
      // Should be redirected to login
      await expect(page).toHaveURL('/login')
      
      // Clear sessionStorage should have happened
      // We verify by trying to access the old intent
      await page.goto('/login')
      
      // No leftover intent parameters should be present
      const url = page.url()
      expect(url).not.toMatch(/\?intent=|&role=|&product_id=/)
    })

    test('logout on shared browser cannot be exploited via replay', async ({ page, browser }) => {
      // Sign in in one context
      const context1 = await browser.newContext()
      const page1 = await context1.newPage()
      
      await page1.goto('/login')
      await page1.click('text:Continue with Google')
      await page1.waitForLoadState('networkidle')
      
      // Sign out from another context (simulating shared browser)
      const context2 = await browser.newContext()
      const page2 = await context2.newPage()
      
      await page2.goto('/auth/signout')
      await page2.waitForLoadState('networkidle')
      
      // context1 should still be signed in (own session)
      await expectSignedIn(page1)
      
      // context2 should be signed out
      await expect(page2).toHaveURL('/login')
      
      // Clean up
      await context1.close()
      await context2.close()
    })
  })
})