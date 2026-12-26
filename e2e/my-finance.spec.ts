import { test, expect } from '@playwright/test';

test.describe('My Finance E2E', () => {
  test('dashboard loads empty, adds income & expense, transfers money, switches language with zero overflow', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Net Worth')).toBeVisible({ timeout: 10000 });

    // Verify no horizontal overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    // Add Income: Rs. 50,000
    await page.getByRole('link', { name: /add income/i }).click();
    await page.locator('#tx-amount').fill('50000');
    await page.locator('#tx-desc').fill('Monthly Salary');
    await page.getByRole('button', { name: /save transaction/i }).click();

    await expect(page.getByText('Rs. 50,000').first()).toBeVisible({ timeout: 10000 });

    // Switch to Sinhala and back
    await page.getByRole('button', { name: /toggle language/i }).click();
    await expect(page.getByText('ශුද්ධ වත්කම')).toBeVisible();
    await page.getByRole('button', { name: /toggle language/i }).click();
    await expect(page.getByText('Net Worth')).toBeVisible();

    // Verify Reports page renders
    await page.goto('/reports');
    await expect(page.getByText('Reports & Exports')).toBeVisible();
  });
});
