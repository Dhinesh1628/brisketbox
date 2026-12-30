import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PAGES: Array<[string, string, string]> = [
  ['/privacy', 'Privacy Policy', 'privacy'],
  ['/terms', 'Terms and Conditions', 'tos'],
  ['/refund-policy', 'Refunds and Cancellation', 'refund'],
  ['/delivery', 'Delivery Information', 'delivery'],
  ['/about', 'About BrisketBox', 'about'],
  ['/contact', 'Contact us', 'contact'],
  ['/faq', 'Frequently asked questions', 'faq']
];

test.describe('Policy pages are real addresses', () => {
  for (const [path, title, kind] of PAGES) {
    test(`${path} shows "${title}" and sets the page title`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(page.getByTestId(`policy-page-${kind}`)).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(page.getByTestId('not-found-page')).toHaveCount(0);
      await expect(page).toHaveTitle(`${title} | BrisketBox`);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${path}$`));
    });
  }

  test('footer policy links go to the real pages', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Privacy policy' }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible();
    await page.getByRole('button', { name: 'Back to shop' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('the privacy page says customer chat questions go to a third-party AI service', async ({ page }) => {
    await page.goto('/privacy', { waitUntil: 'networkidle' });
    const privacy = page.getByTestId('policy-page-privacy');
    await expect(privacy).toContainText('Chat assistant');
    await expect(privacy).toContainText('third-party AI service');
    await expect(privacy).toContainText('never your phone number');
  });

  test('the public footer has no staff Operations link, but the admin address still works', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('contentinfo').getByRole('button', { name: 'Operations' })).toHaveCount(0);
    await page.goto('/admin', { waitUntil: 'networkidle' });
    await expect(page.getByText('Admin sign-in required')).toBeVisible();
  });

  test('the refund page carries the published policy text', async ({ page }) => {
    await page.goto('/refund-policy', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('policy-page-refund')).toContainText('Scheduled orders');
    await expect(page.getByTestId('policy-page-refund')).toContainText('Refunds');
  });

  test('FAQ answers come from the policies and name the delivery cities', async ({ page }) => {
    await page.goto('/faq', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('policy-page-faq')).toContainText('Bengaluru');
    await expect(page.getByTestId('policy-page-faq')).toContainText('How do refunds work?');
  });

  test('contact page shows the message form in the page', async ({ page }) => {
    await page.goto('/contact', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('policy-page-contact').locator('form')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('the confirmed company details are shown, and the old made-up company name is gone', async ({ page }) => {
    await page.goto('/about', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).not.toContainText('Technologies Private Limited');
    const details = page.getByTestId('business-details');
    await expect(details).toContainText('NEWEDGE STORE PRIVATE LIMITED');
    await expect(details).toContainText('19AAJCN0973B1ZH');
    await expect(details).toContainText('Picnic Garden Road, Kolkata, West Bengal 700039');
    await expect(page.getByTestId('policy-page-about')).toContainText('NEWEDGE STORE PRIVATE LIMITED, operating as BrisketBox.');
    await expect(page.getByRole('contentinfo')).toContainText('Operated by NEWEDGE STORE PRIVATE LIMITED.');
    await expect(page.getByRole('contentinfo')).toContainText('GSTIN: 19AAJCN0973B1ZH');
  });

  test('a licence number nobody has confirmed is still never shown', async ({ page }) => {
    await page.goto('/about', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).not.toContainText('FSSAI licence number');
  });

  test('the grievance officer is named on the About and Contact pages', async ({ page }) => {
    for (const path of ['/about', '/contact']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(page.getByTestId('business-details')).toContainText('Grievance officer: Rajesh Kumar, Director');
    }
  });

  test('the support phone is shown spaced for reading and linked in a form phones understand', async ({ page }) => {
    await page.goto('/contact', { waitUntil: 'networkidle' });
    const link = page.getByTestId('policy-page-contact').getByRole('link', { name: '+91 70111 12666' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', 'tel:+917011112666');
  });
});

test.describe('Every product sets its own page title', () => {
  const products = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'catalog.json'), 'utf8')) as Array<{ id: string; name: string; description?: string }>;

  test.beforeEach(async ({ page }) => {
    await page.route('**/api/products/*', async route => {
      const id = decodeURIComponent(route.request().url().split('/api/products/')[1].split('?')[0]);
      const p = products.find(x => x.id === id);
      await route.fulfill({ status: p ? 200 : 404, contentType: 'application/json', body: JSON.stringify(p ?? { error: 'not found' }) });
    });
  });

  for (const id of ['prod_1', 'sc_fish_hilsa', 'sc_mutton_paya', 'sc_eggs_duck_6']) {
    test(`${id} has its own title and description`, async ({ page }) => {
      const p = products.find(x => x.id === id)!;
      await page.goto(`/product/${id}`, { waitUntil: 'networkidle' });
      await expect(page).toHaveTitle(`${p.name} | BrisketBox`);
      if (p.description) await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', p.description);
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', `${p.name} | BrisketBox`);
    });
  }
});
