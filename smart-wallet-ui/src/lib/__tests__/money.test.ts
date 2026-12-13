import { describe, expect, it } from 'vitest'
import {
  addMoney,
  fromMinorUnits,
  getCurrencyDecimals,
  hasValidPrecision,
  parseLocalizedAmount,
  subMoney,
  toMinorUnits,
} from '../money'

describe('money arithmetic', () => {
  it('uses 3 decimals for TND and 2 for EUR/USD', () => {
    expect(getCurrencyDecimals('TND')).toBe(3)
    expect(getCurrencyDecimals('eur')).toBe(2)
    expect(getCurrencyDecimals('USD')).toBe(2)
    expect(getCurrencyDecimals('')).toBe(3)
  })

  it('does not accumulate floating-point drift', () => {
    expect(addMoney(0.1, 0.2)).toBe(0.3)
    expect(subMoney(100, 99.999)).toBe(0.001)
  })

  it('normalises non-finite values and negative zero', () => {
    expect(toMinorUnits(Number.NaN)).toBe(0)
    expect(fromMinorUnits(Number.POSITIVE_INFINITY)).toBe(0)
    expect(Object.is(toMinorUnits(-0.0001), 0)).toBe(true)
  })
})

describe('parseLocalizedAmount', () => {
  it.each([
    ['1 234,500', 1234.5],
    ['1.234,500', 1234.5],
    ['1,234.50', 1234.5],
    ['12.345', 12.345],
    ['12,345', 12.345],
    ['١٬٢٣٤٫٥٠٠', 1234.5],
    ['15,450 DT', 15.45],
    ['-5,5', -5.5],
  ])('parses %s', (input, expected) => {
    expect(parseLocalizedAmount(input)).toBe(expected)
  })

  it.each(['', 'abc', '12abc', '1,2,3', '.', '-'])('returns 0 for invalid input %j', (input) => {
    expect(parseLocalizedAmount(input)).toBe(0)
  })
})

describe('hasValidPrecision', () => {
  it('accepts millimes for TND but not for EUR', () => {
    expect(hasValidPrecision(1.005, 'TND')).toBe(true)
    expect(hasValidPrecision(1.005, 'EUR')).toBe(false)
  })

  it('rejects zero, negatives and excess decimals', () => {
    expect(hasValidPrecision(0, 'TND')).toBe(false)
    expect(hasValidPrecision(-1, 'TND')).toBe(false)
    expect(hasValidPrecision(1.0005, 'TND')).toBe(false)
  })
})
