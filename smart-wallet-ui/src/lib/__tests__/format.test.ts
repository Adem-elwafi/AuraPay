import { describe, expect, it } from 'vitest'
import { formatMoney, parseSafeDate } from '../format'

describe('formatMoney', () => {
  it('formats TND with 3 decimals and the locale symbol', () => {
    expect(formatMoney(1234.5, 'TND', 'fr-TN')).toBe('1 234,500 DT')
    expect(formatMoney(1234.5, 'TND', 'en-US')).toBe('1 234.500 DT')
    expect(formatMoney(0.8, 'TND', 'ar-TN')).toBe('0,800 د.ت')
  })

  it('handles sign options and non-finite values', () => {
    expect(formatMoney(-2, 'TND', 'fr-TN')).toBe('-2,000 DT')
    expect(formatMoney(2, 'TND', 'fr-TN', { signed: true })).toBe('+2,000 DT')
    expect(formatMoney(Number.NaN, 'TND', 'fr-TN')).toBe('0,000 DT')
  })

  it('uses the saved currency and language when none is passed', () => {
    localStorage.setItem('sw_currency', 'USD')
    localStorage.setItem('smartwallet_lang', 'en')
    expect(formatMoney(3)).toBe('$3.00')
  })
})

describe('parseSafeDate', () => {
  it('returns null for missing or invalid dates', () => {
    expect(parseSafeDate(undefined)).toBeNull()
    expect(parseSafeDate('not a date')).toBeNull()
    expect(parseSafeDate('2026-01-02T00:00:00Z')?.getUTCFullYear()).toBe(2026)
  })
})
