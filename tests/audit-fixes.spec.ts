import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

test.describe('Audit fixes', () => {
  test('the tracking page has exactly one main heading when signed out', async ({ page }) => {
    await page.goto('/tracking', { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toContainText('Sign in to track your orders');
  });

  test('the app manifest says where the installed app starts', async () => {
    const file = fileURLToPath(new URL('../frontend/public/manifest.webmanifest', import.meta.url));
    const manifest = JSON.parse(readFileSync(file, 'utf8'));
    expect(manifest.start_url).toBe('/');
    expect(manifest.id).toBe('/');
    expect(manifest.scope).toBe('/');
  });

  test('hashed files are cached for a year, pictures for an hour', async () => {
    const file = fileURLToPath(new URL('../vercel.json', import.meta.url));
    const config = JSON.parse(readFileSync(file, 'utf8'));
    const rule = (source: string) => config.headers.find((h: { source: string }) => h.source === source);
    expect(rule('/assets/(.*)').headers[0].value).toContain('max-age=31536000');
    expect(rule('/assets/(.*)').headers[0].value).toContain('immutable');
    expect(rule('/(images|icons)/(.*)').headers[0].value).toContain('max-age=3600');
    expect(rule('/(images|icons)/(.*)').headers[0].value).not.toContain('immutable');
  });
});
