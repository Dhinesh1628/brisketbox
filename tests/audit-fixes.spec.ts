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

  test('the report-only content policy allows every outside service the site uses, and blocks plug-ins', async () => {
    const file = fileURLToPath(new URL('../vercel.json', import.meta.url));
    const config = JSON.parse(readFileSync(file, 'utf8'));
    const all = config.headers.find((h: { source: string }) => h.source === '/(.*)').headers as Array<{ key: string; value: string }>;
    const reportOnly = all.find(h => h.key === 'Content-Security-Policy-Report-Only')?.value ?? '';
    for (const host of ['accounts.google.com', 'checkout.razorpay.com', 'api.razorpay.com', 'lumberjack.razorpay.com', 'nominatim.openstreetmap.org', 'api.bigdatacloud.net', 'fonts.gstatic.com']) {
      expect(reportOnly, host).toContain(host);
    }
    expect(reportOnly).toContain("object-src 'none'");
    expect(reportOnly).toContain('report-uri /api/csp-report');
    expect(reportOnly).not.toContain('unsafe-eval');
    expect(reportOnly).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    // the enforced policy stays the safe subset until a real test payment has been made
    const enforced = all.find(h => h.key === 'Content-Security-Policy')?.value ?? '';
    expect(enforced).toContain("frame-ancestors 'none'");
    expect(enforced).not.toContain('script-src');
  });

  test('every outside address the app code talks to is in the policy', async () => {
    const root = fileURLToPath(new URL('../frontend/src/', import.meta.url));
    const { readdirSync, statSync } = await import('node:fs');
    const files: string[] = [];
    const walk = (dir: string) => { for (const name of readdirSync(dir)) { const full = dir + name; if (statSync(full).isDirectory()) walk(full + '/'); else if (/\.(ts|tsx)$/.test(name)) files.push(full); } };
    walk(root);
    const policy = JSON.parse(readFileSync(fileURLToPath(new URL('../vercel.json', import.meta.url)), 'utf8'))
      .headers.find((h: { source: string }) => h.source === '/(.*)').headers
      .find((h: { key: string }) => h.key === 'Content-Security-Policy-Report-Only').value as string;
    // fetch() and script calls only; plain links the visitor clicks are not resource loads
    const used = new Set<string>();
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/(?:fetch\(|\.src\s*=\s*|import\()\s*[`'"](https:\/\/[a-z0-9.-]+)/gi)) used.add(m[1]);
    }
    for (const origin of used) expect(policy, origin).toContain(origin);
  });

  test('hashed files are cached for a year, pictures for an hour', async () => {
    const file = fileURLToPath(new URL('../vercel.json', import.meta.url));
    const config = JSON.parse(readFileSync(file, 'utf8'));
    const rule = (source: string) => config.headers.find((h: { source: string }) => h.source === source);
    expect(rule('/assets/(.*)').headers[0].value).toContain('max-age=31536000');
    expect(rule('/assets/(.*)').headers[0].value).toContain('immutable');
    expect(rule('/(images|icons)/(.*)').headers[0].value).toContain('max-age=3600');
    expect(rule('/(images|icons)/(.*)').headers[0].value).not.toContain('immutable');
    // The service worker, offline page and manifest are always re-checked, so installed apps update at once.
    const live = rule(String.raw`/(sw\.js|offline\.html|manifest\.webmanifest)`).headers[0].value;
    expect(live).toContain('max-age=0');
    expect(live).toContain('must-revalidate');
  });
});
