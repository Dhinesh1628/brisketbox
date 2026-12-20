import { test, expect } from '@playwright/test';

const SINGLE = ['prod_1', 'prod_2', 'prod_3', 'prod_4', 'prod_5', 'prod_6', 'prod_7'];

test.describe('Product photo gallery', () => {
  test('Chicken Breast has the pack photo, then a serving idea you can swipe to', async ({ page }) => {
    await page.goto('/product/prod_5', { waitUntil: 'networkidle' });
    const gallery = page.getByTestId('product-gallery');
    await expect(gallery.getByTestId('gallery-slide')).toHaveCount(2);
    await expect(gallery.getByRole('img', { name: 'Chicken Breast Fillet', exact: true })).toBeVisible();
    await gallery.getByRole('button', { name: 'Show serving idea 1' }).click();
    await expect(gallery.getByRole('button', { name: 'Show serving idea 1' })).toHaveAttribute('aria-current', 'true', { timeout: 4000 });
    await expect(gallery.getByText(/Serving idea · Herb-Crusted Chicken Breast/)).toBeVisible();
    await gallery.getByRole('button', { name: 'Show the pack photo' }).click();
    await expect(gallery.getByRole('button', { name: 'Show the pack photo' })).toHaveAttribute('aria-current', 'true', { timeout: 4000 });
  });

  test('every single product has the pack photo plus one serving idea', async ({ page }) => {
    for (const id of SINGLE) {
      await page.goto(`/product/${id}`, { waitUntil: 'networkidle' });
      const gallery = page.getByTestId('product-gallery');
      await expect(gallery.getByTestId('gallery-slide'), id).toHaveCount(2);
      await expect(gallery.getByText(/Serving idea ·/), id).toHaveCount(1);
    }
  });

  test('the Feast Box shows the dish of each item inside it', async ({ page }) => {
    await page.goto('/product/prod_8', { waitUntil: 'networkidle' });
    const gallery = page.getByTestId('product-gallery');
    await expect(gallery.getByTestId('gallery-slide')).toHaveCount(4);
    await expect(gallery.getByText(/Mangalore Surmai Tawa Fry/)).toHaveCount(1);
    await expect(gallery.getByText(/Butter Garlic Jumbo Prawns/)).toHaveCount(1);
    await expect(gallery.getByText(/Kashmiri Mutton Rogan Josh/)).toHaveCount(1);
    await gallery.getByRole('button', { name: 'Show serving idea 3' }).click();
    await expect(gallery.getByRole('button', { name: 'Show serving idea 3' })).toHaveAttribute('aria-current', 'true', { timeout: 4000 });
  });

  test('arrow keys move between the photos', async ({ page }) => {
    await page.goto('/product/prod_1', { waitUntil: 'networkidle' });
    const gallery = page.getByTestId('product-gallery');
    await gallery.getByRole('group').focus();
    await page.keyboard.press('ArrowRight');
    await expect(gallery.getByRole('button', { name: 'Show serving idea 1' })).toHaveAttribute('aria-current', 'true', { timeout: 4000 });
  });

  test('no Cut / Serving toggle buttons on the page', async ({ page }) => {
    await page.goto('/product/prod_5', { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /^(The cut|Serving idea)$/ })).toHaveCount(0);
  });
});
