export interface FormatMoneyOptions {
  signed?: boolean;
  currency?: string;
  locale?: string;
}

export interface FormatMoneyParts {
  sign: string;
  integer: string;
  decimal: string;
  decimalSeparator: string;
  currency: string;
  currencyBefore: boolean;
}

const getSavedLanguageCode = (): 'fr' | 'ar' | 'en' => {
  if (typeof window !== 'undefined') {
    const lang = localStorage.getItem('smartwallet_lang');
    if (lang === 'ar' || lang === 'en' || lang === 'fr') return lang;
  }
  return 'fr';
};

const getSavedLanguage = (): string => {
  const code = getSavedLanguageCode();
  if (code === 'ar') return 'ar-TN';
  if (code === 'en') return 'en-US';
  return 'fr-TN';
};

const getActiveCurrency = (currency?: string): string => {
  if (currency && currency.trim()) return currency.trim().toUpperCase();
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('sw_currency');
    if (saved && saved.trim()) return saved.trim().toUpperCase();
  }
  return 'TND';
};

/**
 * Universal money formatting engine.
 * Handles Tunisian Dinar (TND) with mandatory 3 decimals (e.g. 15,450 DT or 0,800 DT).
 * Uses "د.ت" in Arabic locale and "DT" in French/English.
 */
export function formatMoneyParts(
  value: number,
  currency?: string,
  locale?: string,
  options: { signed?: boolean } = {}
): FormatMoneyParts {
  const safeValue = Number.isFinite(value) ? value : 0;
  const resolvedCurrency = getActiveCurrency(currency);
  const currentLocale = locale || getSavedLanguage();
  const abs = Math.abs(safeValue);
  const isNegative = safeValue < 0;
  const sign = options.signed ? (safeValue >= 0 ? '+' : '-') : isNegative ? '-' : '';

  if (resolvedCurrency === 'TND') {
    const parts = abs.toFixed(3).split('.');
    const integer = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const decimal = parts[1];
    const isArabic = currentLocale.startsWith('ar');
    const decimalSeparator = isArabic ? ',' : currentLocale.startsWith('en') ? '.' : ',';
    const symbol = isArabic ? 'د.ت' : 'DT';
    return {
      sign,
      integer,
      decimal,
      decimalSeparator,
      currency: symbol,
      currencyBefore: false,
    };
  }

  const formatter = new Intl.NumberFormat(currentLocale, {
    style: 'currency',
    currency: resolvedCurrency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const numberFormatter = new Intl.NumberFormat(currentLocale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const formattedNumber = numberFormatter.format(abs);
  const decimalSeparator = (numberFormatter.formatToParts(1.1).find((part) => part.type === 'decimal')?.value) ?? '.';
  const [integer = formattedNumber, decimal = ''] = formattedNumber.split(decimalSeparator);
  const currencySymbol = formatter.formatToParts(1).find((part) => part.type === 'currency')?.value ?? resolvedCurrency;
  const parts = formatter.formatToParts(1);
  const currencyIndex = parts.findIndex((part) => part.type === 'currency');
  const numberIndex = parts.findIndex((part) => part.type === 'integer');
  const currencyBefore = currencyIndex !== -1 && numberIndex !== -1 ? currencyIndex < numberIndex : false;

  return {
    sign,
    integer,
    decimal,
    decimalSeparator,
    currency: currencySymbol,
    currencyBefore,
  };
}

export function formatMoney(
  value: number,
  currency?: string,
  locale?: string,
  options: { signed?: boolean } = {}
): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  const resolvedCurrency = getActiveCurrency(currency);
  const currentLocale = locale || getSavedLanguage();
  const abs = Math.abs(safeValue);
  const isNegative = safeValue < 0;

  if (resolvedCurrency === 'TND') {
    const parts = abs.toFixed(3).split('.');
    const integerPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const decimalPart = parts[1];
    const isArabic = currentLocale.startsWith('ar');
    const decimalSep = isArabic ? ',' : currentLocale.startsWith('en') ? '.' : ',';
    const symbol = isArabic ? 'د.ت' : 'DT';

    const formatted = `${integerPart}${decimalSep}${decimalPart} ${symbol}`;
    if (options.signed) {
      return `${safeValue >= 0 ? '+' : '-'}${formatted}`;
    }
    return isNegative ? `-${formatted}` : formatted;
  }

  // Other currencies (EUR, USD, ...)
  const formatter = new Intl.NumberFormat(currentLocale, {
    style: 'currency',
    currency: resolvedCurrency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const absFormatted = formatter.format(abs);
  if (options.signed) {
    return `${safeValue >= 0 ? '+' : '-'}${absFormatted}`;
  }
  return isNegative ? `-${absFormatted}` : absFormatted;
}

/** Backward-compatible helper for components — delegates to active currency */
export function formatEUR(value: number, options: { signed?: boolean } = {}): string {
  return formatMoney(value, undefined, undefined, options);
}

export interface FormatPctOptions {
  signed?: boolean;
}

/** "+12 %" style percentage */
export function formatPct(value: number, { signed = true }: FormatPctOptions = {}): string {
  const safe = Number.isFinite(value) ? value : 0;
  const n = Math.round(safe * 10) / 10;
  const s = new Intl.NumberFormat(getSavedLanguage(), { maximumFractionDigits: 1 }).format(Math.abs(n));
  return `${signed ? (n >= 0 ? '+' : '-') : ''}${s} %`;
}

export const parseSafeDate = (d: unknown): Date | null => {
  if (!d) return null;
  const parsed = d instanceof Date ? d : new Date(d as string | number);
  return isNaN(parsed.getTime()) ? null : parsed;
};

export const formatShortDate = (d: unknown): string => {
  const date = parseSafeDate(d);
  if (!date) return '';
  try {
    return new Intl.DateTimeFormat(getSavedLanguage(), { day: 'numeric', month: 'short' }).format(date);
  } catch {
    return '';
  }
};

const getRecentlyLabel = (): string => {
  const lang = getSavedLanguageCode();
  if (lang === 'ar') return 'مؤخراً';
  if (lang === 'en') return 'Recently';
  return 'Récemment';
};

export const formatDateTime = (d: unknown): string => {
  const date = parseSafeDate(d);
  if (!date) return getRecentlyLabel();
  try {
    return new Intl.DateTimeFormat(getSavedLanguage(), {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return getRecentlyLabel();
  }
};

export const formatLongDate = (d: unknown): string => {
  const date = parseSafeDate(d);
  if (!date) return '';
  try {
    return new Intl.DateTimeFormat(getSavedLanguage(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(date);
  } catch {
    return '';
  }
};
