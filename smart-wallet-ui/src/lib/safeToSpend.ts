import type { RecurringBill, RecurringCadence, TransactionCategory } from '../api/types';
import { addMoney, fromMinorUnits, getCurrencyDecimals, subMoney, toMinorUnits } from './money';

export interface TunisianBillTemplate {
  id: string;
  title: string;
  provider: string;
  category: TransactionCategory;
  cadence: RecurringCadence;
  amount: number;
}

export const TUNISIAN_BILL_TEMPLATES: TunisianBillTemplate[] = [
  {
    id: 'tpl_steg',
    title: 'Facture STEG (Électricité & Gaz)',
    provider: 'STEG',
    category: 'FACTURES',
    cadence: 'MONTHLY',
    amount: 145,
  },
  {
    id: 'tpl_sonede',
    title: 'Facture SONEDE (Eau)',
    provider: 'SONEDE',
    category: 'FACTURES',
    cadence: 'MONTHLY',
    amount: 42,
  },
  {
    id: 'tpl_topnet',
    title: 'Abonnement Topnet Fibre',
    provider: 'Topnet',
    category: 'FACTURES',
    cadence: 'MONTHLY',
    amount: 59.9,
  },
  {
    id: 'tpl_ooredoo',
    title: 'Forfait Ooredoo Mobile',
    provider: 'Ooredoo',
    category: 'FACTURES',
    cadence: 'MONTHLY',
    amount: 35,
  },
  {
    id: 'tpl_tt',
    title: 'Forfait Tunisie Telecom',
    provider: 'Tunisie Telecom',
    category: 'FACTURES',
    cadence: 'MONTHLY',
    amount: 30,
  },
  {
    id: 'tpl_orange',
    title: 'Forfait Orange Tunisie',
    provider: 'Orange',
    category: 'FACTURES',
    cadence: 'MONTHLY',
    amount: 35,
  },
];

export interface SafeToSpendInput {
  availableBalance: number;
  bills: RecurringBill[];
  referenceDate?: Date | string;
  currency?: string;
}

export interface SafeToSpendResult {
  availableBalance: number;
  upcomingBillsTotal: number;
  upcomingBillsCount: number;
  freeBalance: number;
  remainingDays: number;
  dailyAllowance: number;
}

function extractYmd(value: Date | string): { year: number; month: number; day: number } | null {
  if (typeof value === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (match) {
      return {
        year: Number(match[1]),
        month: Number(match[2]) - 1,
        day: Number(match[3]),
      };
    }
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    year: date.getFullYear(),
    month: date.getMonth(),
    day: date.getDate(),
  };
}

/**
 * Computes Safe-to-Spend free balance & daily allowance from `referenceDate` through end of month,
 * reserving active `DEBIT` recurring bills due between today and month end in integer minor units.
 */
export function computeSafeToSpend({
  availableBalance,
  bills,
  referenceDate,
  currency = 'TND',
}: SafeToSpendInput): SafeToSpendResult {
  const decimals = getCurrencyDecimals(currency);
  const safeBalance = Number.isFinite(availableBalance) ? availableBalance : 0;
  const refYmd = extractYmd(referenceDate ?? new Date()) ?? extractYmd(new Date())!;

  const daysInMonth = new Date(refYmd.year, refYmd.month + 1, 0).getDate();
  const remainingDays = Math.max(1, daysInMonth - refYmd.day + 1);

  let upcomingBillsTotal = 0;
  let upcomingBillsCount = 0;

  for (const bill of bills) {
    if (!bill.active || bill.type !== 'DEBIT') continue;
    const dueYmd = extractYmd(bill.nextDueDate);
    if (!dueYmd) continue;

    if (dueYmd.year === refYmd.year && dueYmd.month === refYmd.month && dueYmd.day >= refYmd.day) {
      const amt = Number.isFinite(bill.amount) && bill.amount > 0 ? bill.amount : 0;
      if (amt > 0) {
        upcomingBillsTotal = addMoney(upcomingBillsTotal, amt, decimals);
        upcomingBillsCount += 1;
      }
    }
  }

  const rawFree = subMoney(safeBalance, upcomingBillsTotal, decimals);
  const freeBalance = rawFree > 0 ? rawFree : 0;
  const freeMinor = toMinorUnits(freeBalance, decimals);
  const dailyAllowance = fromMinorUnits(Math.floor(freeMinor / remainingDays), decimals);

  return {
    availableBalance: safeBalance,
    upcomingBillsTotal,
    upcomingBillsCount,
    freeBalance,
    remainingDays,
    dailyAllowance,
  };
}
