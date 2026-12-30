import { test, expect } from '@playwright/test';

const item = (over: Record<string, unknown>) => ({
  id: String(over.key || over.title), type: 'section', key: '', title: '', summary: '', body: '', image: '', video: '',
  link: '', location: '', tag: '', rating: 0, order: 0, published: true, createdAt: '2026-01-01T00:00:00Z', ...over
});

test.describe('Website pages and admin-managed content', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('brisketbox_intro_seen', 'true');
      sessionStorage.setItem('brisketbox_splash_seen', 'true');
    });
  });

  test('the home page shows the vision and key points an admin published', async ({ page }) => {
    await page.route(/\/api\/site\?types=/, route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        item({ key: 'home-vision', title: 'Our vision', body: 'Fresh meat for every kitchen.' }),
        item({ key: 'home-usp-2', title: 'Cut to order', summary: 'Nothing sits on a shelf.', order: 2 }),
        item({ key: 'home-usp-1', title: 'Cold box delivery', summary: 'Chilled from shop to door.', order: 1 })
      ])
    }));
    await page.goto('/', { waitUntil: 'networkidle' });
    const points = page.getByTestId('home-points');
    await expect(points).toBeVisible();
    await expect(points.locator('h3').first()).toHaveText('Cold box delivery'); // ordered by position
    await expect(page.getByTestId('home-vision')).toContainText('Fresh meat for every kitchen.');
  });

  test('the home page shows nothing extra when no content is published', async ({ page }) => {
    await page.route(/\/api\/site\?types=/, route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('home-points')).toHaveCount(0);
    await expect(page.getByTestId('home-vision')).toHaveCount(0);
  });

  test('the Contact page has the enquiry form in the page, not in a pop-up', async ({ page }) => {
    await page.route(/\/api\/site\?types=/, route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.goto('/contact', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Contact us' })).toBeVisible();
    await expect(page.locator('main form')).toBeVisible();
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    // an empty submit is refused by the browser's required-field check, nothing is sent
    let sent = false;
    page.on('request', r => { if (r.method() === 'POST' && /contact|support|ticket/i.test(r.url())) sent = true; });
    await page.locator('main form button[type="submit"]').click();
    await expect(page.locator('main form :invalid').first()).toBeVisible();
    await expect(page.getByText(/Ticket #/)).toHaveCount(0);
    expect(sent).toBe(false);
  });

  test('every page in the company menu opens from the header (desktop)', async ({ page, isMobile }) => {
    test.skip(!!isMobile || (page.viewportSize()?.width ?? 0) < 1024, 'the company menu is shown on wide screens');
    await page.route(/\/api\/site\?types=/, route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.goto('/', { waitUntil: 'networkidle' });
    const nav = page.getByRole('navigation', { name: 'Company' });
    await expect(nav).toBeVisible();
    for (const [label, heading] of [['About', 'About BrisketBox'], ['Blog', 'Blog and insights'], ['Careers', 'Careers'], ['Partners', 'Clients and partners'], ['Reviews', 'Customer reviews'], ['FAQs', 'Frequently asked questions'], ['Contact', 'Contact us']]) {
      await nav.getByRole('link', { name: label }).click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    }
  });
});
