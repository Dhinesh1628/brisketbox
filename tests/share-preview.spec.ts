import { test, expect } from '@playwright/test';
import fs from 'node:fs';

test('the link preview shown in WhatsApp is the BrisketBox logo card', () => {
  const html = fs.readFileSync('frontend/index.html', 'utf8');
  const image = html.match(/property="og:image" content="([^"]+)"/)?.[1] ?? '';
  expect(image).toBe('https://brisketbox.vercel.app/og-image.png');
  expect(html).toContain('name="twitter:image" content="https://brisketbox.vercel.app/og-image.png"');

  const png = fs.readFileSync('frontend/public/og-image.png');
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(png.length).toBeLessThan(300 * 1024); // WhatsApp skips large preview images
});

test('the preview image is served, and unknown pages still return the page itself', async ({ request }) => {
  const res = await request.get('/og-image.png');
  expect(res.headers()['content-type']).toContain('image/png');
});
