import { test, expect } from '@playwright/test';

test.describe('Opening Splash Intro & Reload Loading Animation', () => {
  test('front page: short branding that leaves by itself, with no second screen', async ({ page }) => {
    await page.goto('/');
    const splash = page.locator('[aria-label="BrisketBox opening intro"]');
    await expect(splash).toBeVisible();
    await expect(splash).not.toBeVisible({ timeout: 2000 });
    await expect(page.getByRole('dialog', { name: 'What would you like to cook today?' })).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem('brisketbox_splash_seen'))).toBe('true');
  });

  test('front page: a tap closes the branding', async ({ page }) => {
    await page.goto('/');
    const splash = page.locator('[aria-label="BrisketBox opening intro"]');
    await splash.click();
    await expect(splash).not.toBeVisible({ timeout: 1000 });
  });

  test('3D opening: shows a Skip Intro button straight away and skipping reveals the shop at once', async ({ page }) => {
    await page.goto('/?intro=cinematic');
    const intro = page.locator('[aria-label="BrisketBox opening intro"]');
    await expect(intro).toBeVisible();
    const skip = page.getByRole('button', { name: 'Skip Intro' });
    await expect(skip).toBeVisible();
    await skip.click();
    await expect(intro).toHaveCount(0, { timeout: 2000 });
    expect(await page.evaluate(() => localStorage.getItem('brisketbox_intro_seen'))).toBe('true');
    await expect(page.locator('header, nav').first()).toBeVisible();
  });

  test('3D opening does not play again for a returning visitor', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('brisketbox_intro_seen', 'true'));
    await page.goto('/?intro=cinematic');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('[aria-label="BrisketBox opening intro"]')).toHaveCount(0);
  });

  test('?intro=replay plays the 3D opening again even for a returning visitor', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('brisketbox_intro_seen', 'true');
      sessionStorage.setItem('brisketbox_splash_seen', 'true');
    });
    await page.goto('/?intro=replay');
    await expect(page.locator('[data-intro="cinematic"], [aria-label="BrisketBox opening intro"]').first()).toBeVisible();
    await page.getByRole('button', { name: 'Skip Intro' }).click();
    await expect(page.locator('[aria-label="BrisketBox opening intro"]')).toHaveCount(0, { timeout: 2000 });
  });

  test('does not reappear full opening splash on reload in the same session', async ({ page }) => {
    // Seed session storage
    await page.addInitScript(() => {
      sessionStorage.setItem('brisketbox_splash_seen', 'true');
    });

    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    const fullSplash = page.locator('[aria-label="BrisketBox opening intro"]');
    await expect(fullSplash).toHaveCount(0);
  });

  test('displays sleek progress line reload loader on refresh and quickly auto-dissolves', async ({ page }) => {
    // Seed session storage
    await page.addInitScript(() => {
      sessionStorage.setItem('brisketbox_splash_seen', 'true');
    });

    await page.goto('/');
    const reloadLoader = page.locator('[aria-label="BrisketBox loading"]');

    // Should be visible initially during reload
    await expect(reloadLoader).toBeVisible();

    // Progress bar should be present
    const progressBar = reloadLoader.locator('.animate-reload-progress');
    await expect(progressBar).toBeVisible();

    // Auto-dissolves quickly
    await expect(reloadLoader).not.toBeVisible({ timeout: 1500 });
  });

  test('bypasses immediately if prefers-reduced-motion is active', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    const splash = page.locator('[role="status"]');
    await expect(splash).toHaveCount(0);
  });
});
