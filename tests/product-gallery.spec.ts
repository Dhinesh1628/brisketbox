import { test, expect } from '@playwright/test';

test.describe('Product photo gallery', () => {
  test('Chicken Breast has the pack photo, then a serving idea you can swipe to', async ({ page }) => {
    await page.goto('/product/prod_5', { waitUntil: 'networkidle' });
    const gallery = page.getByTestId('product-gallery');
    await expect(gallery.getByTestId('gallery-slide')).toHaveCount(2);
    await expect(gallery.getByRole('img', { name: 'Chicken Breast', exact: true })).toBeVisible();
    await gallery.getByRole('button', { name: 'Show the serving idea' }).click();
    await expect(gallery.getByRole('button', { name: 'Show the serving idea' })).toHaveAttribute('aria-current', 'true', { timeout: 4000 });
    await expect(gallery.getByText('Serving idea', { exact: true })).toBeVisible();
    await gallery.getByRole('button', { name: 'Show the pack photo' }).click();
    await expect(gallery.getByRole('button', { name: 'Show the pack photo' })).toHaveAttribute('aria-current', 'true', { timeout: 4000 });
  });

  test('arrow keys move between the photos', async ({ page }) => {
    await page.goto('/product/prod_1', { waitUntil: 'networkidle' });
    const gallery = page.getByTestId('product-gallery');
    await gallery.getByRole('group').focus();
    await page.keyboard.press('ArrowRight');
    await expect(gallery.getByRole('button', { name: 'Show the serving idea' })).toHaveAttribute('aria-current', 'true', { timeout: 4000 });
  });

  test('Fish Tikka and the Feast Box show a single photo with no dots', async ({ page }) => {
    for (const id of ['prod_7', 'prod_8']) {
      await page.goto(`/product/${id}`, { waitUntil: 'networkidle' });
      await expect(page.getByTestId('product-gallery').getByTestId('gallery-slide')).toHaveCount(1);
      await expect(page.getByTestId('gallery-dots')).toHaveCount(0);
    }
  });

  test('no Cut / Serving toggle buttons on the page', async ({ page }) => {
    await page.goto('/product/prod_5', { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /^(The cut|Serving idea)$/ })).toHaveCount(0);
  });
});
