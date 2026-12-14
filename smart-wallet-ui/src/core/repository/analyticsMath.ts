import type { ChartDataPoint, DashboardStatsResponse } from '../../api/types';
import { addMoney, getCurrencyDecimals, subMoney } from '../../lib/money';

export const EMPTY_STATS: DashboardStatsResponse = {
  totalRevenues: 0,
  totalExpenses: 0,
  totalSavings: 0,
  revenuesTrend: 0,
  expensesTrend: 0,
  savingsTrend: 0,
};

export interface AnalyticsTransactionInput {
  amount: number;
  type: 'CREDIT' | 'DEBIT' | string;
  timestamp: string;
  senderAccountNumber?: string | null;
  recipientAccountNumber?: string | null;
}

const normalizeAccount = (value?: string | null): string =>
  value ? value.replace(/\s+/g, '').toUpperCase() : '';

export const isTransactionInflow = (
  tx: Pick<AnalyticsTransactionInput, 'type' | 'senderAccountNumber' | 'recipientAccountNumber'>,
  currentAccountNumber?: string | null
): boolean => {
  const currentAcc = normalizeAccount(currentAccountNumber);
  const recipientAcc = normalizeAccount(tx.recipientAccountNumber);
  const senderAcc = normalizeAccount(tx.senderAccountNumber);

  // Incoming Spring P2P transfer addressed to current account is always an inflow
  if (currentAcc && recipientAcc && recipientAcc === currentAcc && senderAcc !== currentAcc) {
    return true;
  }
  return tx.type === 'CREDIT';
};

const calcTrendPct = (current: number, previous: number): number => {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
};

const toLocalDayKey = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const toDayLabel = (d: Date): string =>
  `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

/**
 * Pure analytics calculator producing monthly stats (with real MoM trends)
 * and a 30-day cumulative balance series from a transaction ledger.
 */
export function computeAnalyticsFromTransactions(
  transactions: AnalyticsTransactionInput[],
  currentAccountNumber?: string | null,
  referenceDate: Date = new Date()
): { stats: DashboardStatsResponse; chart: ChartDataPoint[] } {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return { stats: { ...EMPTY_STATS }, chart: [] };
  }

  const currency = typeof window !== 'undefined' ? localStorage.getItem('sw_currency') || 'TND' : 'TND';
  const decimals = getCurrencyDecimals(currency);

  const currYear = referenceDate.getFullYear();
  const currMonth = referenceDate.getMonth();
  const prevMonthDate = new Date(currYear, currMonth - 1, 1);
  const prevYear = prevMonthDate.getFullYear();
  const prevMonth = prevMonthDate.getMonth();

  let currRevenues = 0;
  let currExpenses = 0;
  let prevRevenues = 0;
  let prevExpenses = 0;

  // Build 30-day window ending on referenceDate
  const endDay = new Date(currYear, currMonth, referenceDate.getDate(), 23, 59, 59, 999);
  const startDay = new Date(currYear, currMonth, referenceDate.getDate() - 29, 0, 0, 0, 0);
  const startMs = startDay.getTime();

  const dailyBuckets = new Map<string, { inflow: number; outflow: number }>();
  for (let offset = 29; offset >= 0; offset--) {
    const d = new Date(currYear, currMonth, referenceDate.getDate() - offset);
    dailyBuckets.set(toLocalDayKey(d), { inflow: 0, outflow: 0 });
  }

  let openingBalance = 0;

  for (const tx of transactions) {
    const d = new Date(tx.timestamp);
    if (isNaN(d.getTime())) continue;

    const amt = Math.abs(Number(tx.amount) || 0);
    if (amt === 0) continue;

    const inflow = isTransactionInflow(tx, currentAccountNumber);
    const y = d.getFullYear();
    const m = d.getMonth();

    if (y === currYear && m === currMonth) {
      if (inflow) currRevenues = addMoney(currRevenues, amt, decimals);
      else currExpenses = addMoney(currExpenses, amt, decimals);
    } else if (y === prevYear && m === prevMonth) {
      if (inflow) prevRevenues = addMoney(prevRevenues, amt, decimals);
      else prevExpenses = addMoney(prevExpenses, amt, decimals);
    }

    const txMs = d.getTime();
    if (txMs < startMs) {
      openingBalance = inflow
        ? addMoney(openingBalance, amt, decimals)
        : subMoney(openingBalance, amt, decimals);
    } else if (txMs <= endDay.getTime()) {
      const key = toLocalDayKey(d);
      const bucket = dailyBuckets.get(key);
      if (bucket) {
        if (inflow) bucket.inflow = addMoney(bucket.inflow, amt, decimals);
        else bucket.outflow = addMoney(bucket.outflow, amt, decimals);
      }
    }
  }

  const totalSavings = Math.max(0, subMoney(currRevenues, currExpenses, decimals));
  const prevSavings = Math.max(0, subMoney(prevRevenues, prevExpenses, decimals));

  const stats: DashboardStatsResponse = {
    totalRevenues: currRevenues,
    totalExpenses: currExpenses,
    totalSavings,
    revenuesTrend: calcTrendPct(currRevenues, prevRevenues),
    expensesTrend: calcTrendPct(currExpenses, prevExpenses),
    savingsTrend: calcTrendPct(totalSavings, prevSavings),
  };

  let runningBalance = openingBalance;
  const chart: ChartDataPoint[] = [];

  for (let offset = 29; offset >= 0; offset--) {
    const d = new Date(currYear, currMonth, referenceDate.getDate() - offset);
    const dateKey = toLocalDayKey(d);
    const bucket = dailyBuckets.get(dateKey) || { inflow: 0, outflow: 0 };
    const dailyNet = subMoney(bucket.inflow, bucket.outflow, decimals);
    runningBalance = addMoney(runningBalance, dailyNet, decimals);

    chart.push({
      label: toDayLabel(d),
      date: dateKey,
      amount: runningBalance,
      dailyInflow: bucket.inflow,
      dailyOutflow: bucket.outflow,
      dailyNet,
    });
  }

  return { stats, chart };
}

