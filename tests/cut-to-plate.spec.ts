import { test, expect } from '@playwright/test';

test.describe('Cut to plate on product page', () => {
  test('replaces the old cut/serving buttons with a slider and product steps', async ({ page }) => {
    await page.goto('/product/prod_2', { waitUntil: 'networkidle' });
    const box = page.getByTestId('cut-to-plate');
    await expect(box).toBeVisible();
    await expect(page.getByRole('button', { name: 'Serving idea' })).toHaveCount(0);
    await expect(box.getByRole('slider')).toHaveCount(1);
    // Pomfret's own process, not a generic one
    await expect(box).toContainText('Score and stuff');
    await expect(box).toContainText('Shallow fry');
  });

  test('tapping a step moves the photo and highlights that step', async ({ page }) => {
    await page.goto('/product/prod_4', { waitUntil: 'networkidle' });
    const box = page.getByTestId('cut-to-plate');
    const slider = box.getByRole('slider');
    await box.getByRole('button', { name: /Slow simmer/ }).click();
    await expect(box.getByRole('button', { name: /Slow simmer/ })).toHaveAttribute('aria-current', 'step');
    expect(Number(await slider.inputValue())).toBeGreaterThan(50);
    await box.getByRole('button', { name: /Curry cut/ }).click();
    await expect(box.getByRole('button', { name: /Curry cut/ })).toHaveAttribute('aria-current', 'step');
    expect(Number(await slider.inputValue())).toBeLessThan(30);
  });

  test('keyboard can slide it to fully cooked and shows the dish name', async ({ page }) => {
    await page.goto('/product/prod_5', { waitUntil: 'networkidle' });
    const box = page.getByTestId('cut-to-plate');
    const slider = box.getByRole('slider');
    await slider.focus();
    await slider.press('End');
    await expect(slider).toHaveValue('100');
    await expect(box.getByRole('button', { name: /Golden Herb Butter Chicken Breast/ })).toHaveAttribute('aria-current', 'step');
  });

  test('every product has its own steps and the Feast Box has three', async ({ page }) => {
    for (const id of ['prod_1', 'prod_3', 'prod_6', 'prod_7']) {
      await page.goto(`/product/${id}`, { waitUntil: 'networkidle' });
      expect(await page.getByTestId('cut-to-plate').getByRole('listitem').count()).toBe(4);
    }
    await page.goto('/product/prod_8', { waitUntil: 'networkidle' });
    expect(await page.getByTestId('cut-to-plate').getByRole('listitem').count()).toBe(3);
  });
});
