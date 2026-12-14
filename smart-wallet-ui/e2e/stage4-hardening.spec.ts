import { expect, test } from '@playwright/test';
import { assertHealthyPage, attachPageTelemetry } from './helpers/assertHealthyPage';

test.describe('Stage 4 Hardening & Compliance', () => {
  test('4.6 Legal Pages (/privacy & /terms) render cleanly and pass WCAG AA', async ({ page }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.removeItem('token');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/privacy');
    const privacyHeading = page.locator('h1');
    await expect(privacyHeading).toBeVisible({ timeout: 15_000 });
    await expect(privacyHeading).toContainText(/privacy/i);
    await expect(page.locator('main')).toContainText(/GDPR|INPDP/i);
    await assertHealthyPage(page, `${testInfo.project.name}:legal-privacy`, telemetry);

    await page.goto('/terms');
    const termsHeading = page.locator('h1');
    await expect(termsHeading).toBeVisible({ timeout: 15_000 });
    await expect(termsHeading).toContainText(/terms/i);
    await expect(page.locator('main')).toContainText(/terms|vaultis|service/i);
    await assertHealthyPage(page, `${testInfo.project.name}:legal-terms`, telemetry);
  });

  test('4.6 Developer/Self-Host Cloud Gate hides raw credentials until toggled ON', async ({ page }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/settings?demo=true&tab=cloud');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    const cloudTab = page.getByRole('tab', { name: /cloud/i });
    await expect(cloudTab).toBeVisible({ timeout: 10_000 });
    if ((await cloudTab.getAttribute('aria-selected')) !== 'true') {
      await cloudTab.click();
    }

    await expect(page.locator('#sb-url')).toBeHidden();
    await expect(page.locator('#sb-key')).toBeHidden();

    const devSwitch = page.getByTestId('cloud-dev-switch');
    await expect(devSwitch).toBeVisible({ timeout: 10_000 });
    await devSwitch.click();

    await expect(page.locator('#sb-url')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('#sb-key')).toBeVisible({ timeout: 5_000 });

    await assertHealthyPage(page, `${testInfo.project.name}:settings-cloud-gate`, telemetry);
  });

  test('4.6 Self-Service Account Deletion Guard enforces DELETE confirmation and protects demo session', async ({
    page,
  }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/profile?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    const openBtn = page.getByTestId('delete-account-open-btn');
    await expect(openBtn).toBeVisible({ timeout: 10_000 });
    await openBtn.click();

    const confirmInput = page.getByTestId('delete-account-confirm-input');
    const submitBtn = page.getByTestId('delete-account-submit-btn');
    await expect(confirmInput).toBeVisible({ timeout: 5_000 });
    await expect(submitBtn).toBeVisible({ timeout: 5_000 });
    await expect(submitBtn).toBeDisabled();

    await confirmInput.fill('DELETE');
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    await expect(page).toHaveURL(/\/profile/);
    const token = await page.evaluate(() => localStorage.getItem('token'));
    expect(token).toBe('sw-demo-session');
    await expect(page.locator('[role="status"], [role="alert"]').filter({ hasText: /demo/i }).first()).toBeVisible({
      timeout: 5_000,
    });

    await assertHealthyPage(page, `${testInfo.project.name}:profile-delete-guard`, telemetry);
  });

  test('4.1 High-Value Step-Up P2P Confirmation prompts before sending and preserves state on Cancel', async ({
    page,
  }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/transfers?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    const balanceBox = page.getByText(/available balance/i).locator('..');
    await expect(balanceBox).toBeVisible({ timeout: 10_000 });
    const initialBalanceText = (await balanceBox.innerText()).trim();

    const recipientInput = page.locator('input[name="recipient"]');
    const amountInput = page.locator('#qt-amount');
    await expect(recipientInput).toBeVisible({ timeout: 10_000 });
    await recipientInput.fill('SW-8821904412');
    await amountInput.fill('600');

    const submitBtn = page.getByRole('button', { name: /confirm transfer/i });
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    const confirmDialog = page.getByRole('alertdialog');
    await expect(confirmDialog).toBeVisible({ timeout: 5_000 });
    await expect(confirmDialog).toContainText('SW-8821904412');
    await expect(confirmDialog).toContainText(/600/);

    await confirmDialog.getByRole('button', { name: /cancel/i }).click();
    await expect(confirmDialog).toBeHidden({ timeout: 5_000 });

    await expect(submitBtn).toBeVisible();
    await expect(submitBtn).toBeEnabled();
    await expect(amountInput).toHaveValue('600');
    await expect(recipientInput).toHaveValue('SW-8821904412');
    expect((await balanceBox.innerText()).trim()).toBe(initialBalanceText);

    await assertHealthyPage(page, `${testInfo.project.name}:transfers-step-up`, telemetry);
  });
});
