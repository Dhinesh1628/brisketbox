import { test, expect } from '@playwright/test';
import fs from 'node:fs';

test('every product photo has its smaller copies', () => {
  const dir = 'frontend/public/images/products';
  const photos = fs.readdirSync(dir).filter(f => f.endsWith('.webp'));
  for (const width of [160, 400, 600]) {
    const missing = photos.filter(f => !fs.existsSync(`${dir}/w${width}/${f}`));
    expect(missing, `run: node scripts/make-image-sizes.js (w${width})`).toEqual([]);
  }
});

test('the home page uses small thumbnails and does not load Google sign-in', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('brisketbox_splash_seen', 'true'));
  const requested: string[] = [];
  page.on('request', r => requested.push(r.url()));
  await page.goto('/');
  const shortcuts = page.getByRole('navigation', { name: 'Shop by category' }).locator('img');
  await expect(shortcuts.first()).toHaveAttribute('src', /\/images\/products\/w160\//);
  await page.waitForTimeout(1500);
  expect(requested.filter(u => u.includes('accounts.google.com'))).toEqual([]);
});
