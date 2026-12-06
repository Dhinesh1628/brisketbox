import { test, expect } from '@playwright/test';

test.describe('Cooking guide on product page', () => {
  test('shows how to cook, tips and a done check for a fish product', async ({ page }) => {
    await page.goto('/product/prod_1', { waitUntil: 'networkidle' });
    const card = page.getByTestId('cooking-guide');
    await expect(card).toBeVisible();
    await expect(card.getByRole('heading', { name: 'How to cook it' })).toBeVisible();
    await expect(card).toContainText('Is it done?');
  });

  test('chicken guide says to check the thickest piece', async ({ page }) => {
    await page.goto('/product/prod_5', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('cooking-guide')).toContainText('Cut the thickest piece open');
  });

  test('mixed Feast Box shows no cooking card', async ({ page }) => {
    await page.goto('/product/prod_8', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('product-detail-page')).toBeVisible();
    await expect(page.getByTestId('cooking-guide')).toHaveCount(0);
  });
});
