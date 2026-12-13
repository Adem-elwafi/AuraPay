/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { syncEngine } from '../services/syncEngine';

export type SupportedCurrency = 'TND' | 'EUR' | 'USD';

export interface TunisianCategory {
  id: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  color: string;
  enabled: boolean;
}

export const DEFAULT_CATEGORIES: TunisianCategory[] = [
  {
    id: 'ALIMENTATION',
    nameFr: 'Alimentation & Courses',
    nameAr: 'التغذية والمشتريات',
    nameEn: 'Groceries & Dining',
    icon: 'UtensilsCrossed',
    color: '#10b981',
    enabled: true,
  },
  {
    id: 'CAFE',
    nameFr: 'Café & Salon de thé',
    nameAr: 'المقهى والاستراحة',
    nameEn: 'Café & Lounge',
    icon: 'Coffee',
    color: '#d97706',
    enabled: true,
  },
  {
    id: 'LOGEMENT',
    nameFr: 'Logement & Loyer',
    nameAr: 'السكن والكراء',
    nameEn: 'Housing & Rent',
    icon: 'Home',
    color: '#0284c7',
    enabled: true,
  },
  {
    id: 'FACTURES',
    nameFr: 'Factures (STEG / SONEDE / Fibre)',
    nameAr: 'الفواتير والماء والكهرباء',
    nameEn: 'Utilities & Bills',
    icon: 'Receipt',
    color: '#7c3aed',
    enabled: true,
  },
  {
    id: 'TRANSPORT',
    nameFr: 'Transport & Carburant',
    nameAr: 'النقل والوقود',
    nameEn: 'Transport & Fuel',
    icon: 'Car',
    color: '#0d9488',
    enabled: true,
  },
  {
    id: 'SANTE',
    nameFr: 'Santé & Pharmacie',
    nameAr: 'الصحة والصيدلية',
    nameEn: 'Health & Pharmacy',
    icon: 'HeartPulse',
    color: '#e11d48',
    enabled: true,
  },
  {
    id: 'SHOPPING',
    nameFr: 'Shopping & Mode',
    nameAr: 'التسوق والأزياء',
    nameEn: 'Shopping & Retail',
    icon: 'ShoppingBag',
    color: '#db2777',
    enabled: true,
  },
  {
    id: 'AUTRE',
    nameFr: 'Autre & Virements',
    nameAr: 'أخرى وتحويلات',
    nameEn: 'Other & Transfers',
    icon: 'Layers',
    color: '#64748b',
    enabled: true,
  },
];

const STORAGE_KEYS = {
  currency: 'sw_currency',
  monthlyBudget: 'sw_monthly_budget',
  alertThreshold: 'sw_alert_threshold',
  discreetMode: 'sw_discreet_mode',
  cardFrozen: 'sw_card_frozen',
  categories: 'sw_categories',
  simulateOffline: 'sw_simulate_offline',
} as const;

const DEFAULTS = {
  currency: 'TND' as SupportedCurrency,
  monthlyBudget: 2000,
  alertThreshold: 80,
  discreetMode: false,
  cardFrozen: false,
  simulateOffline: false,
};

const readCurrency = (): SupportedCurrency => {
  if (typeof window === 'undefined') return DEFAULTS.currency;
  const raw = localStorage.getItem(STORAGE_KEYS.currency)?.toUpperCase();
  if (raw === 'TND' || raw === 'EUR' || raw === 'USD') return raw;
  return DEFAULTS.currency;
};

const readNumber = (key: string, fallback: number, min: number, max: number): number => {
  if (typeof window === 'undefined') return fallback;
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
};

const readBoolean = (key: string, fallback: boolean): boolean => {
  if (typeof window === 'undefined') return fallback;
  const raw = localStorage.getItem(key);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return fallback;
};

const readCategories = (): TunisianCategory[] => {
  if (typeof window === 'undefined') return DEFAULT_CATEGORIES;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.categories);
    if (!raw) return DEFAULT_CATEGORIES;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CATEGORIES;
    return parsed.filter(
      (item): item is TunisianCategory =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as TunisianCategory).id === 'string' &&
        typeof (item as TunisianCategory).nameFr === 'string'
    );
  } catch {
    return DEFAULT_CATEGORIES;
  }
};

export interface AddCategoryInput {
  id?: string;
  nameFr: string;
  nameAr?: string;
  nameEn?: string;
  icon?: string;
  color?: string;
  enabled?: boolean;
}

export interface PreferencesContextValue {
  currency: SupportedCurrency;
  monthlyBudget: number;
  alertThreshold: number;
  discreetMode: boolean;
  cardFrozen: boolean;
  categories: TunisianCategory[];
  simulateOffline: boolean;
  setCurrency: (currency: SupportedCurrency) => void;
  setMonthlyBudget: (amount: number) => void;
  setAlertThreshold: (threshold: number) => void;
  toggleDiscreetMode: () => void;
  setDiscreetMode: (enabled: boolean) => void;
  toggleCardFrozen: () => void;
  setCardFrozen: (frozen: boolean) => void;
  toggleCategory: (id: string) => void;
  addCategory: (input: AddCategoryInput) => TunisianCategory;
  deleteCategory: (id: string) => void;
  setSimulateOffline: (enabled: boolean) => void;
  resetPreferences: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(undefined);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<SupportedCurrency>(readCurrency);
  const [monthlyBudget, setMonthlyBudgetState] = useState<number>(() =>
    readNumber(STORAGE_KEYS.monthlyBudget, DEFAULTS.monthlyBudget, 1, 10_000_000)
  );
  const [alertThreshold, setAlertThresholdState] = useState<number>(() =>
    readNumber(STORAGE_KEYS.alertThreshold, DEFAULTS.alertThreshold, 10, 100)
  );
  const [discreetMode, setDiscreetModeState] = useState<boolean>(() =>
    readBoolean(STORAGE_KEYS.discreetMode, DEFAULTS.discreetMode)
  );
  const [cardFrozen, setCardFrozenState] = useState<boolean>(() =>
    readBoolean(STORAGE_KEYS.cardFrozen, DEFAULTS.cardFrozen)
  );
  const [categories, setCategoriesState] = useState<TunisianCategory[]>(readCategories);
  const [simulateOffline, setSimulateOfflineState] = useState<boolean>(() =>
    readBoolean(STORAGE_KEYS.simulateOffline, DEFAULTS.simulateOffline)
  );

  // Keep syncEngine aligned with persisted offline simulation flag
  useEffect(() => {
    syncEngine.setSimulatedOffline(simulateOffline);
  }, [simulateOffline]);

  const setCurrency = useCallback((next: SupportedCurrency) => {
    setCurrencyState(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.currency, next);
    }
  }, []);

  const setMonthlyBudget = useCallback((amount: number) => {
    const safe = Number.isFinite(amount) && amount > 0 ? amount : DEFAULTS.monthlyBudget;
    setMonthlyBudgetState(safe);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.monthlyBudget, String(safe));
    }
  }, []);

  const setAlertThreshold = useCallback((threshold: number) => {
    const safe = Number.isFinite(threshold) ? Math.min(100, Math.max(10, Math.round(threshold))) : DEFAULTS.alertThreshold;
    setAlertThresholdState(safe);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.alertThreshold, String(safe));
    }
  }, []);

  const setDiscreetMode = useCallback((enabled: boolean) => {
    setDiscreetModeState(enabled);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.discreetMode, String(enabled));
    }
  }, []);

  const toggleDiscreetMode = useCallback(() => {
    setDiscreetModeState((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEYS.discreetMode, String(next));
      }
      return next;
    });
  }, []);

  const setCardFrozen = useCallback((frozen: boolean) => {
    setCardFrozenState(frozen);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.cardFrozen, String(frozen));
    }
  }, []);

  const toggleCardFrozen = useCallback(() => {
    setCardFrozenState((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEYS.cardFrozen, String(next));
      }
      return next;
    });
  }, []);

  const persistCategories = useCallback((next: TunisianCategory[]) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.categories, JSON.stringify(next));
    }
  }, []);

  const toggleCategory = useCallback(
    (id: string) => {
      setCategoriesState((prev) => {
        const next = prev.map((cat) => (cat.id === id ? { ...cat, enabled: !cat.enabled } : cat));
        persistCategories(next);
        return next;
      });
    },
    [persistCategories]
  );

  const addCategory = useCallback(
    (input: AddCategoryInput): TunisianCategory => {
      const baseSlug = (input.id || input.nameFr)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const uniqueId = baseSlug || `CUSTOM_${Date.now().toString(36).toUpperCase()}`;

      const created: TunisianCategory = {
        id: uniqueId,
        nameFr: input.nameFr.trim(),
        nameAr: (input.nameAr || input.nameFr).trim(),
        nameEn: (input.nameEn || input.nameFr).trim(),
        icon: input.icon || 'Tag',
        color: input.color || '#10b981',
        enabled: input.enabled ?? true,
      };

      setCategoriesState((prev) => {
        const exists = prev.some((c) => c.id === created.id);
        const finalItem = exists
          ? { ...created, id: `${created.id}_${Date.now().toString(36).slice(-4).toUpperCase()}` }
          : created;
        const next = [...prev, finalItem];
        persistCategories(next);
        return next;
      });

      return created;
    },
    [persistCategories]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      setCategoriesState((prev) => {
        // Keep at least AUTRE so expenses always have a valid fallback category
        if (id === 'AUTRE') return prev;
        const next = prev.filter((cat) => cat.id !== id);
        persistCategories(next);
        return next;
      });
    },
    [persistCategories]
  );

  const setSimulateOffline = useCallback((enabled: boolean) => {
    setSimulateOfflineState(enabled);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.simulateOffline, String(enabled));
    }
    syncEngine.setSimulatedOffline(enabled);
  }, []);

  const resetPreferences = useCallback(() => {
    setCurrencyState(DEFAULTS.currency);
    setMonthlyBudgetState(DEFAULTS.monthlyBudget);
    setAlertThresholdState(DEFAULTS.alertThreshold);
    setDiscreetModeState(DEFAULTS.discreetMode);
    setCardFrozenState(DEFAULTS.cardFrozen);
    setCategoriesState(DEFAULT_CATEGORIES);
    setSimulateOfflineState(DEFAULTS.simulateOffline);

    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.currency, DEFAULTS.currency);
      localStorage.setItem(STORAGE_KEYS.monthlyBudget, String(DEFAULTS.monthlyBudget));
      localStorage.setItem(STORAGE_KEYS.alertThreshold, String(DEFAULTS.alertThreshold));
      localStorage.setItem(STORAGE_KEYS.discreetMode, String(DEFAULTS.discreetMode));
      localStorage.setItem(STORAGE_KEYS.cardFrozen, String(DEFAULTS.cardFrozen));
      localStorage.setItem(STORAGE_KEYS.categories, JSON.stringify(DEFAULT_CATEGORIES));
      localStorage.setItem(STORAGE_KEYS.simulateOffline, String(DEFAULTS.simulateOffline));
    }
    syncEngine.setSimulatedOffline(false);
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      currency,
      monthlyBudget,
      alertThreshold,
      discreetMode,
      cardFrozen,
      categories,
      simulateOffline,
      setCurrency,
      setMonthlyBudget,
      setAlertThreshold,
      toggleDiscreetMode,
      setDiscreetMode,
      toggleCardFrozen,
      setCardFrozen,
      toggleCategory,
      addCategory,
      deleteCategory,
      setSimulateOffline,
      resetPreferences,
    }),
    [
      currency,
      monthlyBudget,
      alertThreshold,
      discreetMode,
      cardFrozen,
      categories,
      simulateOffline,
      setCurrency,
      setMonthlyBudget,
      setAlertThreshold,
      toggleDiscreetMode,
      setDiscreetMode,
      toggleCardFrozen,
      setCardFrozen,
      toggleCategory,
      addCategory,
      deleteCategory,
      setSimulateOffline,
      resetPreferences,
    ]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within a PreferencesProvider');
  }
  return ctx;
}
