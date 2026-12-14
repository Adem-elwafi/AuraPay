import { describe, expect, it } from 'vitest';
import type { RecurringBill } from '../../api/types';
import { TUNISIAN_BILL_TEMPLATES, computeSafeToSpend } from '../safeToSpend';

const bill = (overrides: Partial<RecurringBill>): RecurringBill => ({
  id: 'b1',
  title: 'STEG',
  amount: 100,
  currency: 'TND',
  category: 'FACTURES',
  type: 'DEBIT',
  cadence: 'MONTHLY',
  nextDueDate: '2026-12-20',
  active: true,
  ...overrides,
});

describe('safeToSpend', () => {
  it('exposes all 6 Tunisian service templates', () => {
    const providers = TUNISIAN_BILL_TEMPLATES.map((t) => t.provider);
    expect(providers).toEqual(
      expect.arrayContaining(['STEG', 'SONEDE', 'Topnet', 'Ooredoo', 'Tunisie Telecom', 'Orange'])
    );
    expect(TUNISIAN_BILL_TEMPLATES.every((t) => t.category === 'FACTURES' && t.cadence === 'MONTHLY')).toBe(true);
  });

  it('reserves active DEBIT bills from today through end of month using minor-unit precision', () => {
    // Dec 22 -> Dec 31 inclusive = 10 remaining days
    const result = computeSafeToSpend({
      availableBalance: 500,
      referenceDate: '2026-12-22',
      currency: 'TND',
      bills: [
        bill({ id: 'b1', amount: 120.25, nextDueDate: '2026-12-22' }), // today -> included
        bill({ id: 'b2', amount: 79.75, nextDueDate: '2026-12-30' }), // end of month -> included
        bill({ id: 'b3', amount: 50, nextDueDate: '2026-12-21' }), // past -> excluded
        bill({ id: 'b4', amount: 90, nextDueDate: '2027-01-05' }), // next month -> excluded
        bill({ id: 'b5', amount: 40, nextDueDate: '2026-12-25', active: false }), // inactive -> excluded
        bill({ id: 'b6', amount: 300, nextDueDate: '2026-12-25', type: 'CREDIT' }), // credit -> excluded
      ],
    });

    expect(result).toEqual({
      availableBalance: 500,
      upcomingBillsTotal: 200,
      upcomingBillsCount: 2,
      freeBalance: 300,
      remainingDays: 10,
      dailyAllowance: 30,
    });
  });

  it('clamps freeBalance to 0 and keeps remainingDays >= 1 on the last day of the month', () => {
    const result = computeSafeToSpend({
      availableBalance: 100,
      referenceDate: '2026-12-31',
      currency: 'TND',
      bills: [bill({ amount: 180, nextDueDate: '2026-12-31' })],
    });

    expect(result).toEqual({
      availableBalance: 100,
      upcomingBillsTotal: 180,
      upcomingBillsCount: 1,
      freeBalance: 0,
      remainingDays: 1,
      dailyAllowance: 0,
    });
  });

  it('preserves TND millime precision without floating point drift', () => {
    const result = computeSafeToSpend({
      availableBalance: 100.333,
      referenceDate: '2026-12-29', // 3 days left (29, 30, 31)
      currency: 'TND',
      bills: [bill({ amount: 0.333, nextDueDate: '2026-12-30' })],
    });

    expect(result.freeBalance).toBe(100);
    expect(result.remainingDays).toBe(3);
    expect(result.dailyAllowance).toBe(33.333);
  });
});
