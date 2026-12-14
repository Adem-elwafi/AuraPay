import { describe, expect, it } from 'vitest';
import { computeNetWorth, convertMoney, FX_RATES_TO_TND, getFxRate } from '../fx';

describe('fx engine', () => {
  it('exposes baseline TND FX rates', () => {
    expect(FX_RATES_TO_TND).toEqual({ TND: 1, EUR: 3.35, USD: 3.1 });
  });

  it('computes identity and cross-currency FX rates', () => {
    expect(getFxRate('TND', 'TND')).toBe(1);
    expect(getFxRate('eur', 'tnd')).toBe(3.35);
    expect(getFxRate('USD', 'TND')).toBe(3.1);
    expect(getFxRate('TND', 'EUR')).toBeCloseTo(1 / 3.35, 8);
    expect(getFxRate('EUR', 'USD')).toBeCloseTo(3.35 / 3.1, 8);
  });

  it('converts amounts and rounds using target currency minor-unit precision', () => {
    expect(convertMoney(100, 'EUR', 'TND')).toBe(335);
    expect(convertMoney(100, 'TND', 'EUR')).toBe(29.85);
    expect(convertMoney(420, 'EUR', 'TND')).toBe(1407);
    expect(convertMoney(50, 'USD', 'EUR')).toBe(46.27);
    expect(convertMoney(12.345, 'TND', 'TND')).toBe(12.345);
    expect(convertMoney(Number.NaN, 'EUR', 'TND')).toBe(0);
  });

  it('computes net worth across multi-currency wallets without float drift', () => {
    const wallets = [
      { balance: 1000, currency: 'TND' },
      { balance: 420, currency: 'EUR' },
      { balance: 100, currency: 'USD' },
    ];
    // 1000 + (420 * 3.35 = 1407) + (100 * 3.1 = 310) = 2717
    expect(computeNetWorth(wallets, 'TND')).toBe(2717);
    expect(computeNetWorth([], 'TND')).toBe(0);

    // Converting into 2-decimal EUR
    const eurTotal = computeNetWorth(
      [
        { balance: 335, currency: 'TND' },
        { balance: 100, currency: 'EUR' },
      ],
      'EUR'
    );
    expect(eurTotal).toBe(200);
  });
});
