import { addMoney, fromMinorUnits, getCurrencyDecimals, toMinorUnits } from './money';

export const FX_RATES_TO_TND: Record<string, number> = { TND: 1, EUR: 3.35, USD: 3.1 };

export function getFxRate(fromCurrency: string, toCurrency: string): number {
  const from = (fromCurrency || 'TND').toUpperCase();
  const to = (toCurrency || 'TND').toUpperCase();
  if (from === to) return 1;

  const fromRate = FX_RATES_TO_TND[from] ?? 1;
  const toRate = FX_RATES_TO_TND[to] ?? 1;
  return fromRate / toRate;
}

export function convertMoney(amount: number, fromCurrency: string, toCurrency: string): number {
  if (!Number.isFinite(amount)) return 0;
  const rate = getFxRate(fromCurrency, toCurrency);
  const decimals = getCurrencyDecimals(toCurrency);
  return fromMinorUnits(toMinorUnits(amount * rate, decimals), decimals);
}

export function computeNetWorth(
  wallets: Array<{ balance: number; currency: string }>,
  targetCurrency: string
): number {
  const decimals = getCurrencyDecimals(targetCurrency);
  let total = 0;
  for (const wallet of wallets) {
    const balance = Number(wallet.balance);
    if (!Number.isFinite(balance)) continue;
    const converted = convertMoney(balance, wallet.currency, targetCurrency);
    total = addMoney(total, converted, decimals);
  }
  return total;
}
