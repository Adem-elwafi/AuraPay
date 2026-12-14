import { describe, expect, it, vi } from 'vitest';
import type { TransactionResponse } from '../../api/types';
import { buildStatementHtml, downloadStatementReport } from '../pdfStatement';

describe('pdfStatement', () => {
  const sampleTxs: TransactionResponse[] = [
    {
      id: 'tx-1',
      amount: 120.5,
      timestamp: '2026-12-10T10:00:00Z',
      type: 'DEBIT',
      category: 'FACTURES',
      description: '<script>alert("xss")</script> STEG & SONEDE',
      senderAccountNumber: 'SW-123',
      recipientAccountNumber: null,
    },
    {
      id: 'tx-2',
      amount: 3200,
      timestamp: '2026-12-01T09:00:00Z',
      type: 'CREDIT',
      category: 'REVENUS',
      description: 'Salaire "Décembre"',
      senderAccountNumber: null,
      recipientAccountNumber: 'SW-123',
    },
  ];

  it('escapes all HTML/XSS payloads and includes inline @media print with zero external links', () => {
    const html = buildStatementHtml({
      holderName: 'Adem <img src=x onerror=alert(1)>',
      accountNumber: 'SW-3 6395 5398 7',
      currency: 'TND',
      periodLabel: 'Décembre 2026',
      openingBalance: 1000,
      closingBalance: 4079.5,
      totalInflow: 3200,
      totalOutflow: 120.5,
      transactions: sampleTxs,
      locale: 'fr-TN',
    });

    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; STEG &amp; SONEDE');
    expect(html).toContain('Adem &lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('@media print');
    expect(html).not.toMatch(/https?:\/\//i);
  });

  it('handles Arabic RTL direction cleanly', () => {
    const html = buildStatementHtml({
      holderName: 'ياسمين',
      accountNumber: 'SW-8821904412',
      currency: 'TND',
      periodLabel: 'ديسمبر 2026',
      openingBalance: 500,
      closingBalance: 500,
      totalInflow: 0,
      totalOutflow: 0,
      transactions: [],
      locale: 'ar-TN',
    });

    expect(html).toContain('dir="rtl"');
  });

  it('triggers download cleanly without throwing in jsdom', () => {
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:statement');
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    expect(() =>
      downloadStatementReport({
        holderName: 'Adem',
        accountNumber: 'SW-3 6395 5398 7',
        currency: 'TND',
        periodLabel: '2026-12',
        openingBalance: 100,
        closingBalance: 100,
        totalInflow: 0,
        totalOutflow: 0,
        transactions: sampleTxs,
        locale: 'fr-TN',
      })
    ).not.toThrow();

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:statement');

    createObjectURL.mockRestore();
    revokeObjectURL.mockRestore();
    clickSpy.mockRestore();
  });
});
