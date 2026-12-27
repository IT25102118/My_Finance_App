import { test, expect, type Page } from '@playwright/test';

async function saveTxAndWait(page: Page) {
  const prevUrl = page.url();
  await page.getByRole('button', { name: /save transaction|update transaction/i }).click();
  await expect(page).not.toHaveURL(prevUrl, { timeout: 10000 });
  await page.waitForTimeout(150);
}

async function ensureLocalDashboard(page: Page) {
  await page.goto('/');
  const localBtn = page.getByRole('button', { name: /continue in local encrypted mode/i });
  const appeared = await localBtn.waitFor({ state: 'visible', timeout: 2500 }).then(() => true).catch(() => false);
  if (appeared) {
    await localBtn.click();
  }
  await expect(page.getByText('Net Worth')).toBeVisible({ timeout: 10000 });
}

test.describe('My Finance — Phase 08 Functional Verification', () => {
  test('full ledger scenario: zero -> income 100k -> expense 5k -> transfer 20k -> verify -> edit/delete', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await ensureLocalDashboard(page);

    // 1. Verify initial zero state
    await expect(page.locator('main').getByText('Rs. 0').first()).toBeVisible();

    // 2. Add income of LKR 100,000
    await page.goto('/transactions/new?type=income');
    await page.locator('#tx-amount').fill('100000');
    await page.locator('#tx-desc').fill('Synthetic Salary');
    await saveTxAndWait(page);

    // 3. Add cash expense of LKR 5,000
    await page.goto('/transactions/new?type=expense');
    await page.locator('#tx-amount').fill('5000');
    await page.locator('#tx-desc').fill('Synthetic Groceries');
    await saveTxAndWait(page);

    // 4. Transfer LKR 20,000 from Cash to Savings
    await page.goto('/wallets');
    await page.locator('#tr-amount').fill('20000');
    await page.getByRole('button', { name: /complete transfer/i }).click();
    await expect(page.getByText('Rs. 20,000').first()).toBeVisible({ timeout: 10000 });

    // 5, 6, 7, 8, 9. Verify Dashboard figures
    await page.goto('/');
    const mainText = await page.locator('main').innerText();
    expect(mainText).toContain('Rs. 75,000'); // Cash balance
    expect(mainText).toContain('Rs. 20,000'); // Savings balance
    expect(mainText).toContain('Rs. 95,000'); // Total liquid assets & net worth
    expect(mainText).toContain('Rs. 100,000'); // Monthly income
    expect(mainText).toContain('Rs. 5,000'); // Monthly expense

    // 10. Edit expense (5,000 -> 8,000) and verify recalculation
    await page.goto('/transactions');
    await page.getByText('Synthetic Groceries').click();
    await page.getByRole('dialog').getByRole('link', { name: 'Edit', exact: true }).click();
    await page.locator('#tx-amount').fill('8000');
    await saveTxAndWait(page);
    await page.goto('/');
    await expect(page.locator('main').getByText('Rs. 72,000').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('main').getByText('Rs. 8,000').first()).toBeVisible();

    // Delete edited expense and verify restoration to Cash=80,000, Liquid=100,000
    await page.goto('/transactions');
    await page.getByText('Synthetic Groceries').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await page.waitForTimeout(200);
    await page.goto('/');
    await expect(page.locator('main').getByText('Rs. 80,000').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('main').getByText('Rs. 100,000').first()).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('advanced modules: credit card, loan, budget, savings goal, reminder, PIN lock, offline & i18n', async ({ page, context }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

    // Seed Rs. 100,000 income
    await ensureLocalDashboard(page);
    await page.goto('/transactions/new?type=income');
    await page.locator('#tx-amount').fill('100000');
    await page.locator('#tx-desc').fill('Seed Income');
    await saveTxAndWait(page);

    // Transfer Rs. 30,000 to Savings so goal allocation succeeds
    await page.goto('/wallets');
    await page.locator('#tr-amount').fill('30000');
    await page.getByRole('button', { name: /complete transfer/i }).click();
    await expect(page.getByText('Rs. 30,000').first()).toBeVisible({ timeout: 10000 });

    // Credit Card: add card
    await page.goto('/credit-cards');
    await page.getByRole('button', { name: /add credit card/i }).first().click();
    await page.locator('#cc-nick').fill('Test Visa');
    await page.locator('#cc-last4').fill('4321');
    await page.locator('#cc-limit').fill('200000');
    await page.getByRole('dialog').getByRole('button', { name: /^save$/i }).click();
    await expect(page.getByText('Test Visa')).toBeVisible();

    // Record credit card purchase of Rs. 10,000
    await page.goto('/transactions/new?type=expense');
    await page.locator('#tx-amount').fill('10000');
    await page.locator('#tx-source').selectOption({ label: 'Test Visa •••• 4321' });
    await page.locator('#tx-desc').fill('Card Purchase');
    await saveTxAndWait(page);

    // Repay Rs. 4,000 principal (must NOT double count as expense)
    await page.goto('/credit-cards');
    await expect(page.getByText('Rs. 10,000').first()).toBeVisible();
    await page.getByRole('button', { name: /pay card/i }).click();
    await page.locator('#cp-amt').fill('4000');
    await page.getByRole('dialog').getByRole('button', { name: /pay card/i }).click();
    await expect(page.getByText('Rs. 6,000').first()).toBeVisible();

    // Verify Dashboard expense is STILL Rs. 10,000 (not 14,000)
    await page.goto('/');
    await expect(page.locator('main').getByText('Rs. 10,000').first()).toBeVisible();

    // Loans: add borrowed loan Rs. 15,000
    await page.goto('/loans');
    await page.getByRole('button', { name: /add loan/i }).first().click();
    await page.locator('#ln-title').fill('Bike Repair Loan');
    await page.locator('#ln-cp').fill('Friend A');
    await page.locator('#ln-p').fill('15000');
    await page.getByRole('dialog').getByRole('button', { name: /^save$/i }).click();
    await expect(page.getByText('Bike Repair Loan')).toBeVisible();

    // Budget: overall monthly budget Rs. 20,000
    await page.goto('/budgets');
    await page.getByRole('button', { name: /set budget/i }).first().click();
    await page.locator('#bg-lim').fill('20000');
    await page.getByRole('dialog').getByRole('button', { name: /^save$/i }).click();
    await expect(page.getByText('50%')).toBeVisible();

    // Savings Goal: create & allocate Rs. 15,000 (within Rs. 30,000 savings)
    await page.goto('/savings');
    await page.getByRole('button', { name: /new savings goal/i }).first().click();
    await page.locator('#sg-name').fill('Emergency Fund');
    await page.locator('#sg-target').fill('50000');
    await page.getByRole('dialog').getByRole('button', { name: /^save$/i }).click();
    await page.getByRole('button', { name: /allocate funds/i }).click();
    await page.locator('#sa-amt').fill('15000');
    await page.getByRole('dialog').getByRole('button', { name: /^save$/i }).click();
    await expect(page.getByText('30%')).toBeVisible();

    // Reminder
    await page.goto('/reminders');
    await page.getByRole('button', { name: /add reminder/i }).first().click();
    await page.locator('#rm-title').fill('Card Due Reminder');
    await page.locator('#rm-amt').fill('6000');
    await page.getByRole('dialog').getByRole('button', { name: /^save$/i }).click();
    await expect(page.getByText('Card Due Reminder')).toBeVisible();

    // Sinhala & Light Theme toggle
    await page.getByRole('button', { name: /toggle language/i }).click();
    await expect(page.getByText('ගෙවීම් සිහිකැඳවීම්').first()).toBeVisible();
    await page.getByRole('button', { name: /toggle language/i }).click();
    await page.getByRole('button', { name: /switch to light theme/i }).click();
    expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(false);
    await page.getByRole('button', { name: /switch to dark theme/i }).click();

    // Offline resilience: set offline & verify in-app navigation works with cached shell & IndexedDB
    await context.setOffline(true);
    await page.getByRole('link', { name: /reports/i }).first().click();
    await expect(page.getByText('Reports & Exports')).toBeVisible();
    await context.setOffline(false);

    // PIN setup & lock/unlock
    await page.goto('/pin-setup');
    await page.locator('#pin-1').fill('123456');
    await page.locator('#pin-2').fill('123456');
    await page.getByRole('button', { name: /^save$/i }).click();
    await expect(page.getByText('PIN Active')).toBeVisible({ timeout: 10000 });

    // Reload on /settings should prompt for PIN unlock and return to /settings after unlock
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Unlock My Finance' })).toBeVisible({ timeout: 10000 });
    await page.getByLabel('6-digit PIN').fill('123456');
    await expect(page.getByText('PIN Active')).toBeVisible({ timeout: 10000 });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
  });
});
