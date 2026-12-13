/**
 * Money engine: arithmetic is done on integer minor units (millimes for TND)
 * so that floating-point drift never reaches a balance.
 */

export function getCurrencyDecimals(currency: string): number {
  switch ((currency || 'TND').toUpperCase()) {
    case 'EUR':
    case 'USD':
      return 2;
    case 'TND':
    default:
      return 3;
  }
}

export function toMinorUnits(amount: number, decimals = 3): number {
  if (!Number.isFinite(amount)) return 0;
  const rounded = Math.round(amount * 10 ** decimals);
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function fromMinorUnits(minor: number, decimals = 3): number {
  if (!Number.isFinite(minor)) return 0;
  const val = minor / 10 ** decimals;
  return Object.is(val, -0) ? 0 : val;
}

export function addMoney(a: number, b: number, decimals = 3): number {
  return fromMinorUnits(toMinorUnits(a, decimals) + toMinorUnits(b, decimals), decimals);
}

export function subMoney(a: number, b: number, decimals = 3): number {
  return fromMinorUnits(toMinorUnits(a, decimals) - toMinorUnits(b, decimals), decimals);
}

/**
 * Parses localized monetary input such as:
 *   "1 234,500", "1.234,500", "1,234.50", "12.345", "12,345", "١٬٢٣٤٫٥٠٠"
 * Safely returns 0 for non-numeric or invalid inputs.
 */
export function parseLocalizedAmount(raw: string | number): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (typeof raw !== 'string') return 0;

  let s = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ',') // Arabic decimal separator
    .replace(/د\.ت\.?|TND|DT|EUR|USD|€|\$/gi, '')
    // whitespace (including NBSP / NNBSP), apostrophes, Arabic thousands separator, bidi marks
    .replace(/[\s\u00A0\u202F'’٬\u061C\u200E\u200F]/g, '')
    .replace(/−/g, '-');

  if (!s) return 0;

  let sign = 1;
  if (s.startsWith('-') || s.startsWith('+')) {
    sign = s.startsWith('-') ? -1 : 1;
    s = s.slice(1);
  }

  if (!s) return 0;

  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let decimalMark = '';
  if (lastDot !== -1 && lastComma !== -1) {
    decimalMark = lastDot > lastComma ? '.' : ',';
  } else if (lastDot !== -1 || lastComma !== -1) {
    const mark = lastDot !== -1 ? '.' : ',';
    if (s.split(mark).length === 2) {
      decimalMark = mark;
    }
  }

  const parts = decimalMark ? s.split(decimalMark) : [s];
  if (parts.length > 2) return 0;
  const [integerPart, fractionPart = ''] = parts;

  // Grouping, when present, must be uniform and in blocks of three.
  const grouped = /^\d{1,3}([.,])\d{3}(\1\d{3})*$/.test(integerPart);
  if (!/^\d*$/.test(integerPart) && !grouped) return 0;
  if (!/^\d*$/.test(fractionPart) || !/\d/.test(integerPart + fractionPart)) return 0;

  const parsed = Number(`${integerPart.replace(/[.,]/g, '') || '0'}.${fractionPart || '0'}`);
  if (!Number.isFinite(parsed)) return 0;
  const result = sign * parsed;
  return Object.is(result, -0) ? 0 : result;
}

/**
 * Ensures amount is finite, strictly positive, and has at most `getCurrencyDecimals(currency)` decimal places.
 */
export function hasValidPrecision(amount: number, currency: string): boolean {
  if (!Number.isFinite(amount) || amount <= 0) return false;
  const decimals = getCurrencyDecimals(currency);
  const factor = 10 ** decimals;
  const scaled = amount * factor;
  return Math.abs(Math.round(scaled) - scaled) < 1e-6;
}
