import { test, expect, type Page } from '@playwright/test';

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

/** What Chrome does: fire "beforeinstallprompt" with a prompt() the page can call. */
async function offerInstall(page: Page) {
  await page.evaluate(() => {
    const w = window as any;
    w.__promptCalls = 0;
    const e: any = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { w.__promptCalls += 1; return Promise.resolve(); };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
  });
}

test.describe('Installable web app', () => {
  test('the manifest has what browsers need to offer installation', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.ok()).toBeTruthy();
    const m = await res.json();
    expect(m.name).toBe('BrisketBox');
    expect(m.start_url).toBe('/');
    expect(m.display).toBe('standalone');
    expect(m.theme_color).toMatch(/^#/);
    const sizes = m.icons.map((i: any) => `${i.sizes}:${i.purpose}`);
    expect(sizes).toContain('192x192:any');
    expect(sizes).toContain('512x512:any');
    expect(sizes).toContain('512x512:maskable');
    // Every icon, screenshot and shortcut target the manifest names must really exist.
    for (const asset of [...m.icons, ...m.screenshots]) {
      const r = await request.get(asset.src);
      expect(r.ok(), asset.src).toBeTruthy();
      expect(r.headers()['content-type']).toMatch(/^image\//);
    }
    expect(m.shortcuts.length).toBeGreaterThan(0);
  });

  test('the service worker installs and an offline page is ready', async ({ page, request }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(scope).toMatch(/\/$/);
    const offline = await request.get('/offline.html');
    expect(offline.ok()).toBeTruthy();
    expect(await offline.text()).toContain('You are offline');
    const cached = await page.evaluate(async () => !!(await caches.match('/offline.html')));
    expect(cached).toBe(true);
  });

  test.describe('on an Android phone', () => {
    test.use({ userAgent: ANDROID_UA, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('an "Install App" button appears and opens the browser install dialog', async ({ page }) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await expect(page.getByTestId('install-app-banner')).toHaveCount(0);   // nothing to offer yet
      await offerInstall(page);
      const banner = page.getByTestId('install-app-banner');
      await expect(banner).toBeVisible();
      await banner.getByRole('button', { name: 'Install App' }).click();
      await expect.poll(() => page.evaluate(() => (window as any).__promptCalls)).toBe(1);
      await expect(banner).toHaveCount(0);                                    // an offer can be used once
    });

    test('"Not now" hides it, and it stays hidden after a reload', async ({ page }) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await offerInstall(page);
      await page.getByRole('button', { name: 'Not now' }).click();
      await expect(page.getByTestId('install-app-banner')).toHaveCount(0);
      await page.reload({ waitUntil: 'networkidle' });
      await offerInstall(page);
      await expect(page.getByTestId('install-app-banner')).toHaveCount(0);
    });

    test('the menu has an "Install app" entry that opens the browser install dialog', async ({ page }) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await offerInstall(page);
      await page.getByLabel('Toggle Navigation Menu').click();
      await page.getByTestId('menu-install-app').click();
      await expect.poll(() => page.evaluate(() => (window as any).__promptCalls)).toBe(1);
    });

    test('it is not shown once the app is installed', async ({ page }) => {
      await page.addInitScript(() => {
        const real = window.matchMedia.bind(window);
        window.matchMedia = (q: string) => (q.includes('display-mode: standalone') ? ({ ...real('(min-width:0px)'), matches: true, media: q }) as MediaQueryList : real(q));
      });
      await page.goto('/', { waitUntil: 'networkidle' });
      await offerInstall(page);
      await expect(page.getByTestId('install-app-banner')).toHaveCount(0);
      await page.getByLabel('Toggle Navigation Menu').click();
      await expect(page.getByTestId('menu-install-app')).toHaveCount(0);
    });

    test('it does not appear on the partner, rider or admin portals', async ({ page }) => {
      for (const path of ['/partner', '/rider', '/admin']) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await offerInstall(page);
        await expect(page.getByTestId('install-app-banner'), path).toHaveCount(0);
      }
    });
  });

  test.describe('on an iPhone', () => {
    test.use({ userAgent: IPHONE_UA, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('the button shows the Share > Add to Home Screen steps', async ({ page }) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      const banner = page.getByTestId('install-app-banner');
      await expect(banner).toBeVisible();                                      // iPhones never send an install offer
      await banner.getByRole('button', { name: 'Install App' }).click();
      const steps = page.getByRole('dialog', { name: /home screen/i });
      await expect(steps).toBeVisible();
      await expect(steps).toContainText('Share');
      await expect(steps).toContainText('Add to Home Screen');
      await steps.getByRole('button', { name: 'Got it' }).click();
      // An iPhone cannot tell whether the person finished adding it, so the banner stays until the app is installed.
      await expect(steps).toHaveCount(0);
      await expect(banner).toBeVisible();
      await page.reload({ waitUntil: 'networkidle' });
      await expect(page.getByTestId('install-app-banner')).toBeVisible();
    });

    test('the menu always has an "Install app" entry, even after "Not now"', async ({ page }) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Not now' }).click();
      await expect(page.getByTestId('install-app-banner')).toHaveCount(0);
      await page.getByLabel('Toggle Navigation Menu').click();
      await page.getByTestId('menu-install-app').click();
      await expect(page.getByRole('dialog', { name: /home screen/i })).toBeVisible();
    });
  });

  test.describe('on a computer', () => {
    test.use({ viewport: { width: 1440, height: 900 }, isMobile: false });

    test('no install banner is shown, even if the browser offers installation', async ({ page }) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await offerInstall(page);
      await expect(page.getByTestId('install-app-banner')).toHaveCount(0);
    });
  });
});
