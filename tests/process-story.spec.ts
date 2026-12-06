import { test, expect } from '@playwright/test';

test.describe('Cut to plate story on product page', () => {
  test('replaces the old cut/serving buttons with an animated story', async ({ page }) => {
    await page.goto('/product/prod_2', { waitUntil: 'networkidle' });
    const story = page.getByTestId('process-story');
    await expect(story).toBeVisible();
    await expect(page.getByRole('button', { name: 'Serving idea' })).toHaveCount(0);
    await expect(story).toContainText('STEP 1 OF 4');
    await expect(story).toContainText('Cleaned whole');
  });

  test('plays on its own through this product\'s steps and rests on the finished dish', async ({ page }) => {
    await page.goto('/product/prod_4', { waitUntil: 'networkidle' });
    const story = page.getByTestId('process-story');
    await story.scrollIntoViewIfNeeded();
    await expect(story).toContainText('Curry cut');
    await expect(story).toContainText('STEP 3 OF 4', { timeout: 12000 });
    await expect(story).toContainText('Slow simmer');
    await expect(story).toContainText('Kashmiri Mutton Rogan Josh', { timeout: 8000 });
    // After one pass it stops and offers play
    await expect(story.getByRole('button', { name: 'Play the story' })).toBeVisible({ timeout: 8000 });
  });

  test('pause works and arrow keys change step', async ({ page }) => {
    await page.goto('/product/prod_5', { waitUntil: 'networkidle' });
    const story = page.getByTestId('process-story');
    await story.scrollIntoViewIfNeeded();
    await story.getByRole('button', { name: 'Pause the story' }).click();
    await expect(story.getByRole('button', { name: 'Play the story' })).toBeVisible();
    await story.getByRole('group').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(story).toContainText('STEP 3 OF 4');
    await expect(story).toContainText('Sear on medium heat');
  });

  test('every product has its own steps and the Feast Box has three', async ({ page }) => {
    for (const id of ['prod_1', 'prod_3', 'prod_6', 'prod_7']) {
      await page.goto(`/product/${id}`, { waitUntil: 'networkidle' });
      await expect(page.getByTestId('process-story')).toContainText('OF 4');
    }
    await page.goto('/product/prod_8', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('process-story')).toContainText('OF 3');
  });
});
