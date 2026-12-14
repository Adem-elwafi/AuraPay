import { expect, test } from '@playwright/test';
import { assertHealthyPage, attachPageTelemetry } from './helpers/assertHealthyPage';

test.describe('Stage 3A core features', () => {
  test('3.1 Category Budgets: seeded envelopes show threshold badges and creating SHOPPING envelope persists cleanly', async ({
    page,
  }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/budgets?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    // Seeded envelopes from demoData.ts
    const foodCard = page.getByTestId('envelope-card-ALIMENTATION');
    const billsCard = page.getByTestId('envelope-card-FACTURES');
    await expect(foodCard).toBeVisible({ timeout: 10_000 });
    await expect(billsCard).toBeVisible();
    await expect(billsCard.getByText(/80%\+ Alert/i)).toBeVisible();

    // Open New Envelope modal and create SHOPPING (300, rollover checked)
    await page.getByTestId('budget-new-btn').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.locator('#envelope-category-select').selectOption('SHOPPING');
    await dialog.locator('#envelope-monthly-limit').fill('300');
    const rolloverSwitch = dialog.locator('#envelope-rollover-switch');
    await rolloverSwitch.click();
    await expect(rolloverSwitch).toHaveAttribute('aria-checked', 'true');

    await dialog.getByTestId('envelope-save-btn').click();
    await expect(dialog).toBeHidden({ timeout: 5_000 });

    const shoppingCard = page.getByTestId('envelope-card-SHOPPING');
    await expect(shoppingCard).toBeVisible({ timeout: 5_000 });
    await expect(shoppingCard.getByText(/rollover/i)).toBeVisible();
    await expect(shoppingCard.getByText(/300/)).toBeVisible();

    await assertHealthyPage(page, `${testInfo.project.name}:stage3a-budgets`, telemetry);
  });

  test('3.2 Transaction Edit, Tags & Splits: updates notes, tags and splits in detail sheet', async ({
    page,
  }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/transactions?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    if (testInfo.project.name === 'mobile') {
      const firstCard = page.locator('main ul li button').first();
      await expect(firstCard).toBeVisible({ timeout: 10_000 });
      await firstCard.click();
    } else {
      const firstRow = page.locator('main table tbody tr[data-row]').first();
      await expect(firstRow).toBeVisible({ timeout: 10_000 });
      await firstRow.click();
    }

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByTestId('tx-edit-btn').click();

    await dialog.getByLabel('Notes').fill('Stage3A note');
    await dialog.getByLabel('Tags').fill('work, travel');

    await dialog.getByRole('button', { name: /add split/i }).click();
    await dialog.getByLabel(/amount 1/i).fill('10');

    await dialog.getByTestId('tx-save-btn').click();

    await expect(dialog.getByText('Stage3A note')).toBeVisible({ timeout: 5_000 });
    await expect(dialog.getByText('work', { exact: true })).toBeVisible();
    await expect(dialog.getByText('travel', { exact: true })).toBeVisible();
    await expect(dialog.getByText(/category splits/i)).toBeVisible();

    // Close detail sheet and verify healthy page state
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 5_000 });

    await assertHealthyPage(page, `${testInfo.project.name}:stage3a-transaction-edit`, telemetry);
  });

  test('3.3 Cards Controls & Multi-Wallet FX: masked PAN, freeze toggle, net worth & creating USD wallet', async ({
    page,
  }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/cards?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    // Masked PAN from seeded primary card
    await expect(page.getByText('4532 •••• •••• 8491')).toBeVisible({ timeout: 10_000 });

    // Freeze / unfreeze toggle
    const freezeBtn = page.getByTestId('card-freeze-btn');
    await expect(freezeBtn).toBeVisible();
    await freezeBtn.click();
    await expect(page.getByText(/card frozen/i)).toBeVisible();
    await expect(freezeBtn).toContainText(/unfreeze/i);

    await freezeBtn.click();
    await expect(page.getByText(/card active/i)).toBeVisible();
    await expect(freezeBtn).toContainText(/freeze/i);

    // Consolidated Net Worth & multiple wallets (TND & EUR)
    await expect(page.getByText(/consolidated net worth/i)).toBeVisible();
    await expect(page.getByText('Compte Principal')).toBeVisible();
    await expect(page.getByText('Épargne TND')).toBeVisible();
    await expect(page.getByText('Voyage EUR')).toBeVisible();

    // Open New Wallet modal and create USD wallet
    await page.getByTestId('wallet-new-btn').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel(/wallet label/i).fill('USD Travel Wallet');
    await dialog.getByLabel(/currency/i).selectOption('USD');
    await dialog.getByLabel(/initial balance/i).fill('150');

    await dialog.getByRole('button', { name: /create wallet/i }).click();
    await expect(dialog).toBeHidden({ timeout: 5_000 });

    await expect(page.getByText('USD Travel Wallet')).toBeVisible({ timeout: 5_000 });

    await assertHealthyPage(page, `${testInfo.project.name}:stage3a-cards-wallets`, telemetry);
  });

  test('3.7 Password Recovery: /login -> /forgot-password confirmation & /reset-password Zod mismatch validation', async ({
    page,
  }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.route('**/api/v1/auth/forgot-password', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      })
    );

    await page.addInitScript(() => {
      localStorage.removeItem('token');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/login');
    await expect(page.locator('form')).toBeVisible({ timeout: 15_000 });

    await page.getByRole('link', { name: /forgot password/i }).click();
    await expect(page).toHaveURL(/\/forgot-password/);
    await expect(page.getByRole('heading', { level: 1, name: /forgot password/i })).toBeVisible({ timeout: 10_000 });

    await page.getByLabel(/email address/i).fill('adem@smartwallet.com');
    await page.locator('button[type="submit"]').click();

    await expect(page.getByText(/if an account matches this email address/i)).toBeVisible({ timeout: 5_000 });
    await assertHealthyPage(page, `${testInfo.project.name}:stage3a-forgot-password`, telemetry);

    await page.goto('/reset-password');
    await expect(page.getByRole('heading', { level: 1, name: /reset password/i })).toBeVisible({ timeout: 15_000 });

    await page.getByLabel(/new password/i).fill('StrongPass123');
    await page.getByLabel(/confirm password/i).fill('MismatchPass456');
    await page.locator('button[type="submit"]').click();

    await expect(page.getByText(/the passwords do not match/i)).toBeVisible({ timeout: 5_000 });
    await assertHealthyPage(page, `${testInfo.project.name}:stage3a-reset-password`, telemetry);
  });
});
