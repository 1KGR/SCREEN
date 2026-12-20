import { test, expect } from '@playwright/test';

test.describe('Dr.Screenplay Studio E2E', () => {
  test('Hub loads cleanly with no console errors and opens Studio', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByText('Production Hub')).toBeVisible();

    const loadSample = page.getByRole('button', { name: /Load Sample Feature/i });
    if (await loadSample.isVisible()) {
      await loadSample.click();
    }

    const openBtn = page.getByRole('button', { name: /Open Studio/i }).first();
    await openBtn.click();

    await expect(page.getByText(/DraftRoom/i).first()).toBeVisible();
    await expect(page.getByText(/24FPS/i)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('VaultBind 6-Part Bound Script modal opens with Nolan Red stock', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Open Studio/i }).first().click();

    await page.getByRole('button', { name: /Bound Script PDF/i }).click();
    await expect(page.getByText(/VaultBind · 6-Part Bound Script/i)).toBeVisible();
    await page.getByRole('button', { name: /Nolan Red \(Anti-Leak\)/i }).click();
  });
});
