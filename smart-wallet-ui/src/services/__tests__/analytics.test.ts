import { describe, expect, it } from 'vitest'
import {
  computeAnalyticsFromTransactions,
  isTransactionInflow,
  type AnalyticsTransactionInput,
} from '../analytics.service'

const ME = 'SW-1111111111'
const OTHER = 'SW-2222222222'
const TODAY = new Date(2026, 5, 15, 12) // 15 June 2026, local time

/** Noon local time, so day bucketing does not depend on the machine's time zone. */
const tx = (
  month: number,
  day: number,
  type: 'CREDIT' | 'DEBIT',
  amount: number,
  accounts: Pick<AnalyticsTransactionInput, 'senderAccountNumber' | 'recipientAccountNumber'> = {},
): AnalyticsTransactionInput => ({
  timestamp: new Date(2026, month - 1, day, 12).toISOString(),
  type,
  amount,
  ...accounts,
})

const incomingP2P = { senderAccountNumber: OTHER, recipientAccountNumber: ME }

describe('isTransactionInflow', () => {
  it('treats a DEBIT sent by someone else to the current account as an inflow', () => {
    expect(isTransactionInflow({ type: 'DEBIT', ...incomingP2P }, ME)).toBe(true)
    expect(isTransactionInflow({ type: 'DEBIT', ...incomingP2P }, 'sw-11111 11111')).toBe(true)
  })

  it('keeps outgoing, self-addressed and account-less debits as outflows', () => {
    const outgoing = { type: 'DEBIT', senderAccountNumber: ME, recipientAccountNumber: OTHER }
    const toSelf = { type: 'DEBIT', senderAccountNumber: ME, recipientAccountNumber: ME }

    expect(isTransactionInflow(outgoing, ME)).toBe(false)
    expect(isTransactionInflow(toSelf, ME)).toBe(false)
    expect(isTransactionInflow({ type: 'DEBIT', ...incomingP2P }, null)).toBe(false)
  })

  it('treats a CREDIT as an inflow', () => {
    expect(isTransactionInflow({ type: 'CREDIT' }, ME)).toBe(true)
  })
})

describe('computeAnalyticsFromTransactions', () => {
  const ledger = [
    // before the 30-day window (starts 17 May): opening balance 1000.500 - 0.250 - 200.500
    tx(4, 1, 'CREDIT', 1000.5),
    tx(4, 2, 'DEBIT', 0.25),
    tx(5, 5, 'DEBIT', 200.5),
    // previous month, inside the window
    tx(5, 20, 'CREDIT', 320),
    // current month
    tx(6, 10, 'DEBIT', 300, incomingP2P),
    tx(6, 12, 'CREDIT', 100),
    tx(6, 12, 'DEBIT', 100.25),
  ]
  const { stats, chart } = computeAnalyticsFromTransactions(ledger, ME, TODAY)
  const day = (date: string) => chart.find((point) => point.date === date)

  it('counts incoming P2P as revenue, not spending', () => {
    expect(stats).toMatchObject({ totalRevenues: 400, totalExpenses: 100.25, totalSavings: 299.75 })
    expect(day('2026-06-10')).toMatchObject({ dailyInflow: 300, dailyOutflow: 0, dailyNet: 300 })
  })

  it('computes month-over-month trends', () => {
    // revenues 320 -> 400, expenses 200.5 -> 100.25, savings 119.5 -> 299.75
    expect(stats).toMatchObject({ revenuesTrend: 25, expensesTrend: -50, savingsTrend: 150.8 })
  })

  it('builds a 30-day cumulative series on top of the opening balance', () => {
    expect(chart).toHaveLength(30)
    expect(chart[0]).toMatchObject({ date: '2026-05-17', label: '17/05', amount: 799.75, dailyNet: 0 })
    expect(chart[29]).toMatchObject({ date: '2026-06-15', amount: 1419.5 })
    expect(day('2026-05-20')).toMatchObject({ amount: 1119.75, dailyInflow: 320 })
    expect(day('2026-06-12')).toMatchObject({ amount: 1419.5, dailyInflow: 100, dailyOutflow: 100.25, dailyNet: -0.25 })
  })

  it('reports +100% when the previous month was empty, and 0% when nothing changed from zero', () => {
    const result = computeAnalyticsFromTransactions([tx(6, 1, 'CREDIT', 50)], ME, TODAY)

    expect(result.stats).toMatchObject({ revenuesTrend: 100, expensesTrend: 0, savingsTrend: 100 })
  })

  it('reports 0% everywhere when both months are empty', () => {
    const result = computeAnalyticsFromTransactions([tx(1, 1, 'CREDIT', 50)], ME, TODAY)

    expect(result.stats).toMatchObject({
      totalRevenues: 0,
      totalExpenses: 0,
      revenuesTrend: 0,
      expensesTrend: 0,
      savingsTrend: 0,
    })
  })

  it('returns zero stats and no chart for an empty ledger', () => {
    expect(computeAnalyticsFromTransactions([], ME, TODAY)).toEqual({
      stats: {
        totalRevenues: 0,
        totalExpenses: 0,
        totalSavings: 0,
        revenuesTrend: 0,
        expensesTrend: 0,
        savingsTrend: 0,
      },
      chart: [],
    })
  })
})
