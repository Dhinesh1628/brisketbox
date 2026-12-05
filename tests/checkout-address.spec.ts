import { test, expect } from '@playwright/test';

test('checkout takes city and state from the pincode, so the address cannot contradict it', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('brisketbox_splash_seen', 'true');
    localStorage.setItem('brisketbox_token', 'test_token');
  });
  await page.route('**/api/auth/me', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ id: 'cust_test', name: 'Test Customer', email: 'test@example.com', phone: '9876543210', city: 'Bengaluru', role: 'customer' })
  }));
  let sent: any = null;
  await page.route('**/api/payments/create-order', route => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'stop here' }) });
  });

  await page.goto('/catalog', { waitUntil: 'networkidle' });
  await page.locator('[data-testid^="catalog-card-"] button:has-text("Add")').first().click();
  await page.getByTestId('cart-confirmation').getByRole('button', { name: /View cart/ }).click();
  await page.getByRole('dialog', { name: 'Shopping Cart' }).getByRole('button', { name: /Continue/ }).first().click();

  await page.locator('input[placeholder*="Flat 101"]').fill('Flat 101');
  await page.locator('input[placeholder*="Sunrise Apartments"]').fill('Test Residency');
  await page.locator('input[placeholder*="Outer Ring Road"]').fill('Colaba Causeway');
  await page.locator('input[placeholder="560037"]').fill('400005');
  await expect(page.getByRole('textbox', { name: 'City', exact: true })).toHaveValue('Mumbai');
  await expect(page.getByRole('textbox', { name: 'State', exact: true })).toHaveValue('Maharashtra');

  await page.getByRole('button', { name: /Continue to Delivery Slot/ }).click();
  await page.getByRole('button', { name: /Continue to Payment/ }).click();
  await page.getByRole('button', { name: /Cash on Delivery/ }).first().click();
  await page.locator('button[type="submit"]:has-text("Place Order")').first().click();
  await expect.poll(() => sent?.city).toBe('Mumbai');
  expect(sent.deliveryAddress).toContain('Mumbai, Maharashtra - 400005');
  expect(sent.addressDetails.city).toBe('Mumbai');
});
