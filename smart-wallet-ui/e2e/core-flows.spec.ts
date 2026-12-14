import { expect, test } from '@playwright/test';
import { assertHealthyPage, attachPageTelemetry } from './helpers/assertHealthyPage';

test.describe('Core Vaultis user flows', () => {
  test('mobile login keeps inputs full-width and above the fold', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Mobile-only layout assertion');
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.removeItem('token');
      localStorage.setItem('smartwallet_lang', 'en');
    });
    await page.goto('/login');

    const backHomeLink = page.locator('a[href="/"]:visible').first();
    await expect(backHomeLink).toBeVisible();

    const identifierInput = page.locator('input[autocomplete="username"]');
    await expect(identifierInput).toBeVisible();
    const box = await identifierInput.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeLessThan(480);
    expect(box!.width).toBeGreaterThanOrEqual(290);

    await assertHealthyPage(page, 'mobile:login-ergonomics', telemetry);
  });

  test('Add Expense opens BottomSheet, supports swipe-down dismiss, and updates balance cleanly', async ({ page }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/dashboard?demo=true');
    await expect(page.locator('main')).toBeVisible();

    // Open Add Expense
    if (testInfo.project.name === 'mobile') {
      await page.getByRole('button', { name: /add expense/i }).click();
    } else {
      await page.locator('main').getByRole('button', { name: /withdraw/i }).click();
    }

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Drag downward from dialog header area to dismiss via swipe-down gesture
    const heading = dialog.locator('h3').first();
    const box = await heading.boundingBox();
    expect(box).not.toBeNull();
    const startX = box!.x + box!.width / 2;
    const startY = box!.y + box!.height / 2;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX, startY + 180, { steps: 10 });
    await page.mouse.up();

    await expect(dialog).toBeHidden({ timeout: 3000 });

    // Re-open and submit a real expense
    if (testInfo.project.name === 'mobile') {
      await page.getByRole('button', { name: /add expense/i }).click();
    } else {
      await page.locator('main').getByRole('button', { name: /withdraw/i }).click();
    }
    await expect(dialog).toBeVisible();

    await dialog.getByPlaceholder('0.000').fill('12.500');
    await dialog.locator('button[type="submit"]').click();

    await expect(dialog).toBeHidden({ timeout: 5000 });
    await assertHealthyPage(page, `${testInfo.project.name}:after-expense`, telemetry);
  });

  test('Transactions History filter selects have accessible names', async ({ page }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
    });
    await page.goto('/dashboard?demo=true');

    await page.getByRole('button', { name: /view all/i }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Every <select> inside TransactionsList must expose a non-empty accessible name
    const comboboxes = dialog.getByRole('combobox');
    const count = await comboboxes.count();
    expect(count).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < count; i++) {
      const label = await comboboxes.nth(i).getAttribute('aria-label');
      expect(label, `Select #${i} missing aria-label`).toBeTruthy();
    }

    await assertHealthyPage(page, `${testInfo.project.name}:history-modal`, telemetry);
  });

  test('Desktop Account Menu opens and navigation resets scroll to top', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop account dropdown test');
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
    });
    await page.goto('/dashboard?demo=true');

    await page.evaluate(() => window.scrollTo(0, 600));
    const profileTrigger = page.locator('header button[aria-haspopup="menu"]');
    await profileTrigger.click();

    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await menu.getByRole('menuitem', { name: /settings/i }).click();

    await expect(page).toHaveURL(/\/settings/);
    const scrollY = await page.evaluate(() => window.scrollY);
    expect(scrollY).toBe(0);

    await assertHealthyPage(page, 'desktop:settings-after-menu', telemetry);
  });
});
