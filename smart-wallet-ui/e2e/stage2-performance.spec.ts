import { expect, test } from '@playwright/test';
import { assertHealthyPage, attachPageTelemetry } from './helpers/assertHealthyPage';

test.describe('Stage 2 Performance, Virtualization & Cache Invalidation', () => {
  test('10,000-row virtualized ledger & cursor pagination on /transactions', async ({ page }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/dashboard?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    // Wait for initial demo seeding to complete before bulk-inserting synthetic rows
    await page.waitForFunction(
      () =>
        new Promise<boolean>((resolve) => {
          const req = indexedDB.open('SmartWalletDB');
          req.onerror = () => resolve(false);
          req.onsuccess = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('transactions') || !db.objectStoreNames.contains('wallet')) {
              db.close();
              resolve(false);
              return;
            }
            const tx = db.transaction(['transactions', 'wallet'], 'readonly');
            const txCountReq = tx.objectStore('transactions').count();
            const walletReq = tx.objectStore('wallet').get('SW-3 6395 5398 7');
            tx.oncomplete = () => {
              db.close();
              resolve(txCountReq.result > 0 && Boolean(walletReq.result));
            };
            tx.onerror = () => {
              db.close();
              resolve(false);
            };
          };
        }),
      undefined,
      { timeout: 15_000 }
    );

    // Bulk-insert 10,000 synthetic transactions into IndexedDB (SmartWalletDB)
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const req = indexedDB.open('SmartWalletDB');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('transactions', 'readwrite');
            const store = tx.objectStore('transactions');
            const categories = ['ALIMENTATION', 'TRANSPORT', 'FACTURES', 'REVENUS'] as const;
            const baseMs = Date.now() - 2 * 60_000;
            const demoAccount = 'SW-3 6395 5398 7';

            for (let i = 0; i < 10_000; i++) {
              const isNeedle = i === 4242;
              const category = isNeedle ? 'ALIMENTATION' : categories[i % categories.length];
              const type = category === 'REVENUS' ? 'CREDIT' : 'DEBIT';
              const timestamp = new Date(baseMs - i * 60_000).toISOString();
              const clientUuid = `stage2_bulk_${i}`;

              store.add({
                ownerId: 'demo',
                remoteId: clientUuid,
                clientUuid,
                amount: 10 + (i % 90),
                type,
                category,
                description: isNeedle ? 'STAGE2_NEEDLE_CARREFOUR' : `Stage2 Synthetic Tx #${i}`,
                timestamp,
                localCreatedAt: timestamp,
                paymentMethod: 'Carte',
                senderAccountNumber: type === 'DEBIT' ? demoAccount : null,
                recipientAccountNumber: type === 'CREDIT' ? demoAccount : null,
                syncStatus: 'synced',
              });
            }

            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => {
              db.close();
              reject(tx.error);
            };
          };
        })
    );

    await page.goto('/transactions?demo=true');
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });

    // Summary reports 10,000+ matching rows
    const statusBadge = page.locator('main [role="status"]').first();
    await expect(statusBadge).toContainText(/10[,\s\u00a0\u202f]?\d{3}/, { timeout: 15_000 });

    // DOM remains virtualized rather than mounting 10,000 nodes
    if (testInfo.project.name === 'mobile') {
      const renderedCards = await page.locator('main ul > li[data-index]').count();
      expect(renderedCards).toBeGreaterThan(0);
      expect(renderedCards).toBeLessThan(80);
    } else {
      const renderedRows = await page.locator('tbody tr[data-row]').count();
      expect(renderedRows).toBeGreaterThan(0);
      expect(renderedRows).toBeLessThan(80);
    }

    // Cursor pagination loads page 2 when clicking Load more
    const table = page.locator('table[aria-rowcount]');
    const initialRowCount = Number(await table.getAttribute('aria-rowcount'));
    const loadMoreBtn = page.getByRole('button', { name: /load more|charger plus|عرض المزيد/i });
    await expect(loadMoreBtn).toBeVisible({ timeout: 10_000 });
    await loadMoreBtn.click();

    await expect
      .poll(async () => Number(await table.getAttribute('aria-rowcount')), { timeout: 10_000 })
      .toBeGreaterThan(initialRowCount);

    // Search locates the deep synthetic needle row cleanly and matches 1 row
    const searchInput = page.locator('main input[type="search"]');
    await searchInput.fill('STAGE2_NEEDLE_CARREFOUR');
    await expect(page.locator('main')).toContainText('STAGE2_NEEDLE_CARREFOUR', { timeout: 10_000 });
    await expect(statusBadge).toContainText(/\b1\b/, { timeout: 10_000 });
    await expect(table).toHaveAttribute('aria-rowcount', '2');

    await assertHealthyPage(page, `${testInfo.project.name}:transactions-10k`, telemetry);
  });

  test('Zustand quick-action, RHF/Zod overdraft validation & TanStack Query cache invalidation', async ({ page }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(() => {
      localStorage.setItem('token', 'sw-demo-session');
      localStorage.setItem('smartwallet_lang', 'en');
      localStorage.setItem('sw-theme', 'emerald');
    });

    await page.goto('/dashboard?demo=true');
    const cardsSection = page.locator('#cards');
    await expect(cardsSection).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#transactions')).toBeVisible({ timeout: 15_000 });

    const initialCardsText = await cardsSection.innerText();

    // Trigger Quick Action modal
    if (testInfo.project.name === 'mobile') {
      await page.getByRole('button', { name: /add expense|saisir dépense/i }).click();
    } else {
      await page.locator('main').getByRole('button', { name: /withdraw|add expense/i }).click();
    }

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Attempt overdraft amount (99999999) and verify Zod validation feedback without crashing
    const amountInput = dialog.getByPlaceholder('0.000');
    await amountInput.fill('99999999');

    const submitButton = dialog.locator('button[type="submit"]');
    if (await submitButton.isEnabled()) {
      await submitButton.click();
    } else {
      await amountInput.press('Enter');
    }

    await expect(amountInput).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog).toContainText(/exceeds available balance|exceeds your available balance|supérieur au solde/i);
    await expect(dialog).toBeVisible();

    // Enter a valid expense and submit
    await amountInput.fill('12.500');
    await dialog.getByPlaceholder(/reason \/ description|motif \/ description/i).fill('Stage2 Espresso');
    await expect(submitButton).toBeEnabled();
    await submitButton.click();

    await expect(dialog).toBeHidden({ timeout: 8_000 });

    // Balance/stats and Recent Activity update automatically via TanStack Query invalidation (no page reload)
    await expect(page.locator('#transactions')).toContainText('Stage2 Espresso', { timeout: 10_000 });
    await expect
      .poll(async () => page.locator('#cards').innerText(), { timeout: 10_000 })
      .not.toBe(initialCardsText);

    await assertHealthyPage(page, `${testInfo.project.name}:quick-action-cache`, telemetry);
  });
});
