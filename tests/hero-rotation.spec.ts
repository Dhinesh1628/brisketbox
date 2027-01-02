import { test, expect } from '@playwright/test';

test('the banner still moves to the next cut by itself, and stops once touched', async ({ page, isMobile }) => {
  test.skip(isMobile, 'On phones the cut only changes when the customer chooses it (thumbnail or swipe)');
  await page.addInitScript(() => sessionStorage.setItem('brisketbox_splash_seen', 'true'));
  await page.clock.install();
  await page.goto('/');
  const thumbs = page.getByRole('button', { name: /^Show / });
  await expect(thumbs.first()).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(0, 0);
  await page.clock.runFor(6000);
  await expect(thumbs.nth(1)).toHaveAttribute('aria-pressed', 'true');

  await thumbs.nth(2).click();
  await page.clock.runFor(12000);
  await expect(thumbs.nth(2)).toHaveAttribute('aria-pressed', 'true');
});

test('the chat window still opens, closes and reopens', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The floating chat button is for wider screens');
  await page.addInitScript(() => sessionStorage.setItem('brisketbox_splash_seen', 'true'));
  await page.goto('/');
  const close = page.getByTitle('Close Chat');
  await expect(close).toHaveCount(0);
  for (let i = 0; i < 2; i++) {
    await page.getByTestId('chat-support-button').click();
    await page.getByRole('button', { name: /Master Butcher Concierge/ }).click();
    await expect(close).toBeVisible();
    await close.click();
    await expect(close).toHaveCount(0);
  }
});

test('the hero shows the selection label, slogan, real price details and a working Add to Box', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('brisketbox_splash_seen', 'true'));
  await page.goto('/');
  await expect(page.getByText("THE BUTCHER'S SELECTION")).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Fresh Cuts.');
  await expect(page.getByText('Freshness Sealed with Flavour.').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Explore Fresh Cuts' })).toBeVisible();
  await page.getByRole('button', { name: /^Show / }).nth(1).click();
  await page.getByRole('button', { name: 'Add to Box' }).first().click();
  await expect(page.getByText('Added to box').first()).toBeVisible();
});
