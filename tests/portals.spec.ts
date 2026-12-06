import { test, expect, type Page } from '@playwright/test';

/** Signs in as a fake user and answers every API call with small fixed data, so the butcher and rider apps can be tested without a server. */
async function openPortal(page: Page, role: 'partner' | 'rider', path: string) {
  const user = { id: 'u1', name: 'Test Person', email: `${role}@example.test`, role, shopName: 'Test Shop', approvalStatus: 'approved', address: '12 Test Road, Bengaluru' };
  const order = {
    id: 'ord-1', orderNumber: 'BB1001', customerName: 'Asha', total: 450, deliveryType: 'express',
    lifecycleStatus: 'CONFIRMED', orderStatus: 'CONFIRMED', status: 'Confirmed', paymentStatus: 'paid',
    items: [{ name: 'Chicken Curry Cut', quantity: 1, netWeight: '500g' }], createdAt: new Date().toISOString()
  };
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (p === '/api/auth/me') return json(user);
    if (p === '/api/partner/orders') return json([order]);
    if (p === '/api/partner/products') return json([{ id: 'p1', name: 'Chicken Curry Cut', category: 'Chicken', price: 250, stock: 4, inStock: true, image: '', unit: '500g' }]);
    if (p === '/api/partner/stats') return json({ gross: 0, orderCount: 0, percentChange: 0, avgOrderValue: 0, dailyBreakdown: [] });
    if (p === '/api/partner/me') return json({ acceptingOrders: true });
    if (p === '/api/rider/me') return json({ isOnline: false });
    if (p === '/api/rider/orders') return json([]);
    return json(p.endsWith('s') ? [] : {});
  });
  await page.addInitScript(() => { sessionStorage.setItem('brisketbox_splash_seen', 'true'); localStorage.setItem('brisketbox_token', 'test-token'); });
  await page.goto(path);
}

const bottomNav = (page: Page) => page.locator('nav').last();

test.describe('Butcher app', () => {
  test('shows the greeting, a tips card that stays closed, and the five bottom buttons', async ({ page }) => {
    await openPortal(page, 'partner', '/partner');
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening), Test/ })).toBeVisible();
    await expect(page.getByText('How your shop app works')).toBeVisible();
    await page.getByRole('button', { name: 'Got it' }).click();
    await expect(page.getByText('How your shop app works')).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening), Test/ })).toBeVisible();
    await expect(page.getByText('How your shop app works')).toHaveCount(0);
    for (const label of ['Home', 'Inventory', 'Orders', 'Earnings', 'Profile']) {
      await expect(bottomNav(page).getByRole('button', { name: new RegExp(label) })).toBeVisible();
    }
  });

  test('every bottom button opens its screen', async ({ page }) => {
    await openPortal(page, 'partner', '/partner');
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible();
    const go = async (label: string, title: string) => {
      await bottomNav(page).getByRole('button', { name: new RegExp(label) }).click();
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    };
    await go('Inventory', 'Cut inventory');
    await expect(page.getByText('Chicken Curry Cut').first()).toBeVisible();
    await go('Orders', 'Orders');
    await go('Earnings', 'Earnings & payouts');
    await go('Profile', 'Profile');
    await expect(page.getByText('Take new orders')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });

  test('a new order shows a count on the Orders button and an Accept button', async ({ page }) => {
    await openPortal(page, 'partner', '/partner');
    await expect(bottomNav(page).getByRole('button', { name: 'Orders' }).getByText('1', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Accept & Start Prep/ }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Decline' }).first()).toBeVisible();
  });
});

test.describe('Rider app', () => {
  test('shows the greeting, the online card, and a tips card that can be closed', async ({ page }) => {
    await openPortal(page, 'rider', '/rider');
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening), Test/ })).toBeVisible();
    await expect(page.getByText(/^You're (online|offline)$/)).toBeVisible();
    await expect(page.getByText('How your delivery app works')).toBeVisible();
    await page.getByRole('button', { name: 'Close tips' }).click();
    await expect(page.getByText('How your delivery app works')).toHaveCount(0);
  });

  test('every bottom button opens its screen', async ({ page }) => {
    await openPortal(page, 'rider', '/rider');
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible();
    for (const label of ['Orders', 'Earnings', 'Profile', 'Home']) {
      await bottomNav(page).getByRole('button', { name: new RegExp(label) }).click();
      await expect(bottomNav(page).getByRole('button', { name: new RegExp(label) })).toHaveAttribute('aria-current', 'page');
    }
  });
});
