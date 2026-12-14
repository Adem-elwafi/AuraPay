import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export interface PageTelemetry {
  consoleErrors: string[];
  pageErrors: string[];
  failedResponses: string[];
}

export function attachPageTelemetry(page: Page): PageTelemetry {
  const telemetry: PageTelemetry = {
    consoleErrors: [],
    pageErrors: [],
    failedResponses: [],
  };

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      telemetry.consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    telemetry.pageErrors.push(err.message);
  });

  page.on('response', (res) => {
    const url = res.url();
    if (url.startsWith('http://localhost:4175') && res.status() >= 400) {
      telemetry.failedResponses.push(`${res.status()} ${url}`);
    }
  });

  return telemetry;
}

export async function assertHealthyPage(
  page: Page,
  label: string,
  telemetry: PageTelemetry
): Promise<void> {
  // Let animations and async renders settle briefly
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.waitForTimeout(250);

  // 1. Zero console / runtime errors
  expect(telemetry.consoleErrors, `[${label}] Console errors`).toEqual([]);
  expect(telemetry.pageErrors, `[${label}] Uncaught page errors`).toEqual([]);
  expect(telemetry.failedResponses, `[${label}] Failed same-origin HTTP responses`).toEqual([]);

  // 2. Zero horizontal overflow & single visible H1 invariant
  const layoutStats = await page.evaluate(() => {
    const docWidth = document.documentElement.scrollWidth;
    const viewportWidth = window.innerWidth;

    const visibleH1s = Array.from(document.querySelectorAll('h1')).filter((el) => {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        parseFloat(style.opacity || '1') > 0 &&
        rect.width > 0 &&
        rect.height > 0
      );
    });

    const brokenImages = Array.from(document.querySelectorAll('img')).filter(
      (img) => !img.complete || img.naturalWidth === 0
    );

    return {
      docWidth,
      viewportWidth,
      overflowPx: docWidth - viewportWidth,
      visibleH1Count: visibleH1s.length,
      visibleH1Texts: visibleH1s.map((h) => h.textContent?.trim() || ''),
      brokenImageSrcs: brokenImages.map((img) => img.getAttribute('src') || ''),
    };
  });

  expect(
    layoutStats.docWidth,
    `[${label}] Horizontal overflow detected (${layoutStats.docWidth} > ${layoutStats.viewportWidth})`
  ).toBeLessThanOrEqual(layoutStats.viewportWidth + 1);

  expect(
    layoutStats.visibleH1Count,
    `[${label}] Expected <= 1 visible <h1>, found ${layoutStats.visibleH1Count}: ${JSON.stringify(layoutStats.visibleH1Texts)}`
  ).toBeLessThanOrEqual(1);

  expect(layoutStats.brokenImageSrcs, `[${label}] Broken images`).toEqual([]);

  // 3. Automated WCAG 2.1 A/AA audit via Axe-core (critical + serious)
  const axeResults = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();

  const severeViolations = axeResults.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious'
  );

  const formattedViolations = severeViolations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.slice(0, 3).map((n) => ({
      target: n.target.join(' '),
      summary: n.failureSummary,
    })),
  }));

  expect(
    formattedViolations,
    `[${label}] WCAG critical/serious Axe violations`
  ).toEqual([]);
}
