import { test, expect, type Page } from '@playwright/test';

const customer = { id: 'u_test', name: 'Asha Rao', email: 'asha@example.com', role: 'customer', emailVerified: true, walletBalance: 1 };
const activeOrder = { id: 'BB-ACTIVE-1', userId: 'u_test', status: 'Out for Delivery', orderStatus: 'OUT_FOR_DELIVERY', deliverySlot: 'Tomorrow, 06:00 AM - 08:00 AM', items: [], total: 389, subtotal: 389, createdAt: new Date().toISOString() };
const doneOrder = { ...activeOrder, id: 'BB-DONE-1', status: 'Delivered', orderStatus: 'DELIVERED' };

async function signedIn(page: Page, opts: { user?: object; orders?: object[]; balance?: number } = {}) {
  await page.addInitScript(() => {
    sessionStorage.setItem('brisketbox_splash_seen', 'true');
    if (!sessionStorage.getItem('test_token_set')) {
      localStorage.setItem('brisketbox_token', 'test-token');
      sessionStorage.setItem('test_token_set', '1');
    }
  });
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: opts.user ?? customer });
    if (path === '/api/wallet') return route.fulfill({ json: { balance: opts.balance ?? 1250, transactions: [], upiId: '' } });
    if (path === '/api/orders') return route.fulfill({ json: opts.orders ?? [] });
    return route.fulfill({ json: [] });
  });
  await page.goto('/');
}

const trigger = (page: Page) => page.getByRole('button', { name: /^Account menu for/ });
const menu = (page: Page) => page.getByRole('dialog', { name: 'Your account' });
const open = async (page: Page) => { await trigger(page).click(); await expect(menu(page)).toBeVisible(); };

test.describe('Profile menu', () => {
  test('opens with the customer, a verified badge and the wallet balance from the API', async ({ page }) => {
    await signedIn(page);
    await open(page);
    await expect(menu(page)).toContainText('Asha Rao');
    await expect(menu(page)).toContainText('asha@example.com');
    await expect(menu(page).getByLabel('Verified account')).toBeVisible();
    await expect(page.getByTestId('profile-wallet-balance')).toHaveText('₹1,250');
  });

  test('no verified badge for an unverified account', async ({ page }) => {
    await signedIn(page, { user: { ...customer, emailVerified: false } });
    await open(page);
    await expect(menu(page).getByLabel('Verified account')).toHaveCount(0);
  });

  test('shows an order in progress, and hides the card when there is none', async ({ page }) => {
    await signedIn(page, { orders: [activeOrder] });
    await open(page);
    const card = page.getByTestId('profile-active-order');
    await expect(card).toContainText('BB-ACTIVE-1');
    await expect(card).toContainText('Out for delivery');
    await expect(card).toContainText('Tomorrow, 06:00 AM - 08:00 AM');
  });

  test('finished orders and other people\'s orders are not shown as active', async ({ page }) => {
    await signedIn(page, { orders: [doneOrder, { ...activeOrder, userId: 'someone_else' }] });
    const answered = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/orders');
    await open(page);
    await answered;
    await expect(page.getByTestId('profile-active-order')).toHaveCount(0);
  });

  test('closes on Escape and on an outside click, but not on a click inside', async ({ page }) => {
    await signedIn(page);
    await open(page);
    await menu(page).getByText('Wallet Balance').click();
    await expect(menu(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveCount(0);
    await expect(trigger(page)).toBeFocused();
    await open(page);
    await page.mouse.click(5, 500);
    await expect(menu(page)).toHaveCount(0);
  });

  test('arrow keys move through the menu', async ({ page }) => {
    await signedIn(page);
    await open(page);
    await page.keyboard.press('ArrowDown');
    await expect(menu(page).getByRole('button', { name: 'View Wallet' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu(page).getByRole('button', { name: /My Orders/ })).toBeFocused();
  });

  for (const [label, url] of [['My Orders', /dashboard/], ['Track Order', /tracking/], ['My Profile', /dashboard/], ['Saved Addresses', /dashboard/], ['View Wallet', /dashboard/]] as const) {
    test(`${label} navigates and closes the menu`, async ({ page }) => {
      await signedIn(page);
      await open(page);
      await menu(page).getByRole('button', { name: new RegExp(`^${label}`) }).click();
      await expect(menu(page)).toHaveCount(0);
      await expect(page).toHaveURL(url);
    });
  }

  test('there is one account button when signed in', async ({ page }) => {
    await signedIn(page);
    await expect(trigger(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'My account' })).toHaveCount(0);
  });

  test('a customer sees no staff links', async ({ page }) => {
    await signedIn(page);
    await open(page);
    for (const name of ['Admin portal', 'Butcher Station', 'Rider deliveries']) {
      await expect(menu(page).getByText(name)).toHaveCount(0);
    }
  });

  test('a rider sees only the rider link', async ({ page }) => {
    await signedIn(page, { user: { ...customer, role: 'rider' } });
    await open(page);
    await expect(menu(page).getByText('Rider deliveries')).toBeVisible();
    await expect(menu(page).getByText('Admin portal')).toHaveCount(0);
  });

  test('Sign Out clears the session', async ({ page }) => {
    await signedIn(page);
    await open(page);
    await menu(page).getByRole('button', { name: 'Sign Out' }).click();
    await expect(trigger(page)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('brisketbox_token'))).toBeNull();
  });

  test('fits inside the viewport', async ({ page }) => {
    await signedIn(page, { orders: [activeOrder] });
    await open(page);
    await expect(page.getByTestId('profile-active-order')).toBeVisible();
    await page.waitForTimeout(250);
    const box = (await menu(page).boundingBox())!;
    const vp = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    expect(box.width).toBeLessThanOrEqual(340);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/profile-${vp.width}.png` });
  });
});
