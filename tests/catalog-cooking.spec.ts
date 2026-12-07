import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type P = { id: string; name: string };
const products = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'catalog.json'), 'utf8')) as P[];
const SC = products.filter(p => p.id.startsWith('sc_'));

// The sc_ products only exist in the live catalog, so serve a saved copy of it to the page.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/products/*', async route => {
    const id = decodeURIComponent(route.request().url().split('/api/products/')[1].split('?')[0]);
    const p = products.find(x => x.id === id);
    await route.fulfill({ status: p ? 200 : 404, contentType: 'application/json', body: JSON.stringify(p ?? { error: 'not found' }) });
  });
  await page.route(/\/api\/products(\?.*)?$/, async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(products) });
  });
});

test.describe('Cooking help for the whole catalog', () => {
  test('the saved catalog has the 35 sc_ products', () => {
    expect(SC.length).toBe(35);
  });

  for (const p of SC) {
    test(`${p.id}: has a cooking card and a working Cook Mode`, async ({ page }) => {
      await page.goto(`/product/${p.id}`, { waitUntil: 'networkidle' });
      await expect(page.getByTestId('product-detail-page')).toBeVisible();
      const card = page.getByTestId('cooking-guide');
      await expect(card, `${p.name} needs a How to cook it card`).toBeVisible();
      await expect(card).toContainText('Is it done?');

      await page.getByRole('button', { name: /Start cooking, step by step/ }).click();
      const dialog = page.getByTestId('cook-mode');
      await expect(dialog).toBeVisible();
      const count = (await dialog.getByTestId('cook-step-count').innerText()).match(/of (\d+)/);
      expect(Number(count?.[1])).toBeGreaterThanOrEqual(4);
      await expect(dialog.getByTestId('cook-backdrop')).toBeAttached();
      await expect(dialog).not.toContainText('undefined');
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    });
  }
});
