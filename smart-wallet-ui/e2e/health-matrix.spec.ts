import { test } from '@playwright/test';
import { assertHealthyPage, attachPageTelemetry } from './helpers/assertHealthyPage';

interface MatrixCase {
  name: string;
  path: string;
  theme: 'emerald' | 'dark';
  lang: 'fr' | 'ar';
  authenticated?: boolean;
}

const MATRIX_CASES: MatrixCase[] = [
  { name: 'landing-light-fr', path: '/', theme: 'emerald', lang: 'fr' },
  { name: 'login-light-fr', path: '/login', theme: 'emerald', lang: 'fr' },
  { name: 'login-dark-fr', path: '/login', theme: 'dark', lang: 'fr' },
  { name: 'register-dark-ar', path: '/register', theme: 'dark', lang: 'ar' },
  { name: 'dashboard-light-fr', path: '/dashboard?demo=true', theme: 'emerald', lang: 'fr', authenticated: true },
  { name: 'dashboard-dark-ar', path: '/dashboard?demo=true', theme: 'dark', lang: 'ar', authenticated: true },
  { name: 'transactions-light-fr', path: '/transactions', theme: 'emerald', lang: 'fr', authenticated: true },
  { name: 'transfers-dark-fr', path: '/transfers', theme: 'dark', lang: 'fr', authenticated: true },
  { name: 'cards-light-fr', path: '/cards', theme: 'emerald', lang: 'fr', authenticated: true },
  { name: 'budgets-dark-ar', path: '/budgets', theme: 'dark', lang: 'ar', authenticated: true },
  { name: 'analytics-light-fr', path: '/analytics', theme: 'emerald', lang: 'fr', authenticated: true },
  { name: 'settings-light-fr', path: '/settings', theme: 'emerald', lang: 'fr', authenticated: true },
  { name: 'profile-dark-fr', path: '/profile', theme: 'dark', lang: 'fr', authenticated: true },
];

for (const tc of MATRIX_CASES) {
  test(`UI health & WCAG AA: ${tc.name}`, async ({ page }, testInfo) => {
    const telemetry = attachPageTelemetry(page);

    await page.addInitScript(
      ({ theme, lang, authenticated }) => {
        localStorage.setItem('sw-theme', theme);
        localStorage.setItem('smartwallet_lang', lang);
        if (authenticated) {
          localStorage.setItem('token', 'sw-demo-session');
        } else {
          localStorage.removeItem('token');
        }
      },
      tc
    );

    await page.goto(tc.path);

    if (tc.authenticated) {
      await page.waitForSelector('main', { timeout: 15_000 });
    } else if (tc.path === '/') {
      await page.waitForSelector('h1', { timeout: 15_000 });
    } else {
      await page.waitForSelector('form', { timeout: 15_000 });
    }

    await assertHealthyPage(page, `${testInfo.project.name}:${tc.name}`, telemetry);
  });
}
