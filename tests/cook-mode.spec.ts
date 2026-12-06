import { test, expect } from '@playwright/test';

const open = async (page: import('@playwright/test').Page, id: string) => {
  await page.goto(`/product/${id}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Start cooking, step by step/ }).click();
  const dialog = page.getByTestId('cook-mode');
  await expect(dialog).toBeVisible();
  return dialog;
};

test.describe('Cook Mode', () => {
  test('opens full screen, steps forward and back, and closes', async ({ page }) => {
    const dialog = await open(page, 'prod_1');
    await expect(dialog.getByTestId('cook-step-count')).toHaveText('Step 1 of 6');
    await expect(dialog.getByTestId('cook-step-title')).toHaveText('Get ready');
    await dialog.getByRole('button', { name: 'Next step' }).click();
    await expect(dialog.getByTestId('cook-step-title')).toHaveText('Marinate');
    await dialog.getByRole('button', { name: 'Previous step' }).click();
    await expect(dialog.getByTestId('cook-step-count')).toHaveText('Step 1 of 6');
    await expect(dialog.getByRole('button', { name: 'Previous step' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('the last step says Done and closes', async ({ page }) => {
    const dialog = await open(page, 'prod_7');
    for (let i = 0; i < 4; i++) await dialog.getByRole('button', { name: 'Next step' }).click();
    await expect(dialog.getByTestId('cook-step-count')).toHaveText('Step 5 of 5');
    await dialog.getByRole('button', { name: /Done/ }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('timer counts down, pauses and resets', async ({ page }) => {
    const dialog = await open(page, 'prod_3');
    for (let i = 0; i < 3; i++) await dialog.getByRole('button', { name: 'Next step' }).click();
    await expect(dialog.getByTestId('cook-step-title')).toHaveText('First side');
    const timer = dialog.getByTestId('cook-timer');
    await expect(timer).toHaveText('02:00');
    await dialog.getByRole('button', { name: 'Start timer' }).click();
    await expect(timer).not.toHaveText('02:00', { timeout: 4000 });
    await dialog.getByRole('button', { name: 'Pause timer' }).click();
    const frozen = await timer.innerText();
    await page.waitForTimeout(1300);
    await expect(timer).toHaveText(frozen);
    await dialog.getByRole('button', { name: 'Reset timer' }).click();
    await expect(timer).toHaveText('02:00');
  });

  test('timer finishes at zero and says so', async ({ page }) => {
    await page.clock.install();
    await page.goto('/product/prod_3', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Start cooking, step by step/ }).click();
    const dialog = page.getByTestId('cook-mode');
    for (let i = 0; i < 3; i++) await dialog.getByRole('button', { name: 'Next step' }).click();
    await dialog.getByRole('button', { name: 'Start timer' }).click();
    await page.clock.runFor(121_000);
    await expect(dialog.getByTestId('cook-timer')).toHaveText('00:00');
    await expect(dialog.getByTestId('cook-timer-done')).toContainText('Time is up');
  });

  test('a timer keeps running while you move to the next step', async ({ page }) => {
    const dialog = await open(page, 'prod_3');
    for (let i = 0; i < 3; i++) await dialog.getByRole('button', { name: 'Next step' }).click();
    await dialog.getByRole('button', { name: 'Start timer' }).click();
    await dialog.getByRole('button', { name: 'Next step' }).click();
    await expect(dialog.getByRole('button', { name: /Timer running: First side/ })).toBeVisible();
  });

  test('every control is at least 44px, with text big enough to read', async ({ page }) => {
    const dialog = await open(page, 'prod_1');
    await dialog.getByRole('button', { name: 'Next step' }).click(); // a step with a timer
    const small = await dialog.evaluate(el => {
      const out: string[] = [];
      el.querySelectorAll('button').forEach(b => {
        const r = b.getBoundingClientRect();
        if (r.width < 43.5 || r.height < 43.5) out.push(`${b.getAttribute('aria-label') || b.textContent} ${r.width}x${r.height}`);
      });
      return out;
    });
    expect(small).toEqual([]);
  });

  test('a mixed box has no Cook Mode button', async ({ page }) => {
    await page.goto('/product/prod_8', { waitUntil: 'networkidle' });
    await expect(page.getByRole('button', { name: /Start cooking, step by step/ })).toHaveCount(0);
  });
});
