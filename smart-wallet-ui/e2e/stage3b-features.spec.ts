import { expect, test } from '@playwright/test';
import { assertHealthyPage, attachPageTelemetry } from './helpers/assertHealthyPage';

test.describe('Stage 3B P1 features', () => {
  test('3.4 Transfers: @handle lookup, Beneficiaries directory, QR Pay & Money Requests', async ({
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

    // 1. Lookup @yasmine -> finds Yasmine Ben Ali
    const lookupInput = page.getByTestId('recipient-lookup-input');
    await expect(lookupInput).toBeVisible({ timeout: 10_000 });
    await lookupInput.fill('@yasmine');
    await page.getByTestId('recipient-lookup-btn').click();
    await expect(page.getByTestId('recipient-lookup-result')).toContainText('Yasmine Ben Ali', {
      timeout: 10_000,
    });

    // 2. Open Beneficiaries tab & add a beneficiary
    await page.getByRole('tab', { name: /beneficiaries/i }).click();
    await page.getByTestId('beneficiary-add-btn').click();

    const benDialog = page.getByRole('dialog');
    await expect(benDialog).toBeVisible();
    await benDialog.getByLabel(/full name/i).fill('Salma Gharbi');
    await benDialog.getByLabel(/account number/i).fill('SW-9988776655');
    await benDialog.getByLabel(/handle/i).fill('@salma');
    await benDialog.getByRole('button', { name: /save/i }).click();
    await expect(benDialog).toBeHidden({ timeout: 5_000 });
    await expect(page.getByText('Salma Gharbi')).toBeVisible({ timeout: 5_000 });

    // 3. Open QR Pay tab -> SVG QR renders & decoding vaultis://pay?account=SW-9999&amount=45 shows parsed details
    await page.getByRole('tab', { name: /qr pay/i }).click();
    await expect(page.locator('main svg[role="img"]').first()).toBeVisible({ timeout: 10_000 });

    await page.getByTestId('qr-decode-input').fill('vaultis://pay?account=SW-9999&amount=45');
    await page.getByTestId('qr-decode-btn').click();
    const decodedCard = page.getByTestId('qr-decoded-card');
    await expect(decodedCard).toBeVisible({ timeout: 5_000 });
    await expect(decodedCard).toContainText('SW-9999');
    await expect(decodedCard).toContainText(/45/);

    // 4. Open Requests tab -> create a request
    await page.getByRole('tab', { name: /requests/i }).click();
    await page.getByTestId('money-request-new-btn').click();

    const reqDialog = page.getByRole('dialog');
    await expect(reqDialog).toBeVisible();
    await reqDialog.getByLabel(/recipient account/i).fill('SW-5519032210');
    await reqDialog.getByLabel(/amount/i).fill('35');
    await reqDialog.getByRole('button', { name: /send request/i }).click();
    await expect(reqDialog).toBeHidden({ timeout: 5_000 });
    await expect(page.getByText('SW-5519032210').first()).toBeVisible({ timeout: 5_000 });

    await assertHealthyPage(page, `${testInfo.project.name}:stage3b-transfers`, telemetry);
  });

  test('3.5 Goals & Bills: Safe-to-Spend daily allowance, Savings Pocket fund & STEG recurring bill Pay Now', async ({
    page,
  }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/goals?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    // 1. Safe-to-Spend daily allowance visible
    await expect(page.getByTestId('safe-to-spend-card')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('safe-daily-allowance')).toBeVisible();

    // 2. Add a new Savings Pocket & fund it
    await page.getByTestId('goal-new-btn').click();
    const goalDialog = page.getByRole('dialog');
    await expect(goalDialog).toBeVisible();
    await goalDialog.locator('#goal-name-input').fill('Summer Escape');
    await goalDialog.locator('#goal-target-amount-input').fill('1200');
    await goalDialog.getByTestId('goal-create-submit-btn').click();
    await expect(goalDialog).toBeHidden({ timeout: 5_000 });
    await expect(page.getByText('Summer Escape')).toBeVisible({ timeout: 5_000 });

    await page.getByTestId('goal-fund-btn').first().click();
    const fundDialog = page.getByRole('dialog');
    await expect(fundDialog).toBeVisible();
    await fundDialog.locator('#goal-transfer-amount-input').fill('50');
    await fundDialog.getByTestId('goal-transfer-submit-btn').click();
    await expect(fundDialog).toBeHidden({ timeout: 5_000 });

    // 3. Add a STEG recurring bill from Tunisian template & click Pay Now
    await page.getByTestId('bill-template-tpl_steg').click();
    const billDialog = page.getByRole('dialog');
    await expect(billDialog).toBeVisible();
    await billDialog.getByTestId('bill-create-submit-btn').click();
    await expect(billDialog).toBeHidden({ timeout: 5_000 });

    const payNowBtn = page.getByTestId('bill-pay-btn').first();
    await expect(payNowBtn).toBeVisible({ timeout: 5_000 });
    await payNowBtn.click();

    await assertHealthyPage(page, `${testInfo.project.name}:stage3b-goals-bills`, telemetry);
  });

  test('3.6 Reports, Import, Rules & Onboarding: range pills, SPOTIFY rule, CSV formula sanitization & 4-step wizard', async ({
    page,
  }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
      localStorage.removeItem('sw_onboarding_done');
    });

    // 1. Analytics: range pills (MTD -> YTD)
    await page.goto('/analytics?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    const mtdBtn = page.getByTestId('analytics-range-MTD');
    const ytdBtn = page.getByTestId('analytics-range-YTD');
    await expect(mtdBtn).toBeVisible({ timeout: 10_000 });
    await mtdBtn.click();
    await expect(mtdBtn).toHaveAttribute('aria-pressed', 'true');
    await ytdBtn.click();
    await expect(ytdBtn).toHaveAttribute('aria-pressed', 'true');

    // 2. Add rule SPOTIFY -> LOISIRS (or fallback if LOISIRS not present in custom category options)
    await page.getByTestId('rule-pattern-input').fill('SPOTIFY');
    const categorySelect = page.getByLabel(/target category/i);
    const hasLoisirs = (await categorySelect.locator('option[value="LOISIRS"]').count()) > 0;
    await categorySelect.selectOption(hasLoisirs ? 'LOISIRS' : 'SHOPPING');
    await page.getByTestId('rule-add-btn').click();
    await expect(page.getByText('SPOTIFY')).toBeVisible({ timeout: 5_000 });

    // 3. CSV/OFX Import modal: paste 2-row CSV including formula prefix =SUM(1,2) -> verify stripped in preview & import cleanly
    await page.getByTestId('analytics-import-btn').click();
    const importDialog = page.getByRole('dialog');
    await expect(importDialog).toBeVisible();

    await importDialog
      .getByTestId('import-text-input')
      .fill(['date;description;amount', '2026-06-10;=SUM(1,2);-25.500', '2026-06-11;Carrefour Market;-42.000'].join('\n'));
    await importDialog.getByTestId('import-parse-btn').click();

    const previewList = importDialog.locator('ul');
    await expect(previewList).toBeVisible({ timeout: 5_000 });
    await expect(previewList.getByText('SUM(1,2)')).toBeVisible();
    await expect(previewList.getByText('=SUM(1,2)')).toHaveCount(0);

    await importDialog.getByTestId('import-confirm-btn').click();
    await expect(importDialog).toBeHidden({ timeout: 10_000 });

    await assertHealthyPage(page, `${testInfo.project.name}:stage3b-analytics`, telemetry);

    // 4. Regular ?demo=true must NOT auto-open onboarding wizard
    await page.goto('/dashboard?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('onboarding-wizard')).toHaveCount(0);

    // 5. Settings replay setup wizard button -> /dashboard?onboarding=1 -> 4-step Onboarding Wizard
    await page.goto('/settings?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('replay-onboarding-btn').click();
    await expect(page).toHaveURL(/\/dashboard\?onboarding=1/);

    const wizard = page.getByTestId('onboarding-wizard');
    await expect(wizard).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('onboarding-step-indicator')).toHaveText('1 / 4');

    // Step 1 -> Step 2
    await page.getByTestId('onboarding-next-btn').click();
    await expect(page.getByTestId('onboarding-step-indicator')).toHaveText('2 / 4');

    // Step 2: optional opening balance -> Step 3
    await wizard.locator('#onboarding-opening-balance').fill('100');
    await page.getByTestId('onboarding-next-btn').click();
    await expect(page.getByTestId('onboarding-step-indicator')).toHaveText('3 / 4');

    // Step 3: toggle a category -> Step 4
    await wizard.locator('button[aria-pressed]').first().click();
    await page.getByTestId('onboarding-next-btn').click();
    await expect(page.getByTestId('onboarding-step-indicator')).toHaveText('4 / 4');

    // Step 4: set monthly budget -> Finish
    await wizard.locator('#onboarding-monthly-budget').fill('2500');
    await page.getByTestId('onboarding-finish-btn').click();
    await expect(wizard).toBeHidden({ timeout: 5_000 });

    const onboardingDone = await page.evaluate(() => localStorage.getItem('sw_onboarding_done'));
    expect(onboardingDone).toBe('true');

    await assertHealthyPage(page, `${testInfo.project.name}:stage3b-onboarding`, telemetry);
  });
});
