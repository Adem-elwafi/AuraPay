import type { TransactionPageQuery } from '../repository';

export const queryKeys = {
  all: ['vaultis'] as const,
  transactions: {
    all: ['vaultis', 'transactions'] as const,
    history: (sessionKey: string) => ['vaultis', 'transactions', 'history', sessionKey] as const,
    page: (sessionKey: string, filters: Omit<TransactionPageQuery, 'cursor'>) =>
      ['vaultis', 'transactions', 'page', sessionKey, filters] as const,
  },
  analytics: {
    all: ['vaultis', 'analytics'] as const,
    bundle: (sessionKey: string) => ['vaultis', 'analytics', 'bundle', sessionKey] as const,
  },
  budgets: {
    all: ['vaultis', 'budgets'] as const,
    byMonth: (sessionKey: string, monthYear: string) =>
      ['vaultis', 'budgets', 'byMonth', sessionKey, monthYear] as const,
  },
  cards: {
    all: ['vaultis', 'cards'] as const,
    list: (sessionKey: string) => ['vaultis', 'cards', 'list', sessionKey] as const,
  },
  wallets: {
    all: ['vaultis', 'wallets'] as const,
    list: (sessionKey: string) => ['vaultis', 'wallets', 'list', sessionKey] as const,
  },
  beneficiaries: {
    all: ['vaultis', 'beneficiaries'] as const,
    list: (sessionKey: string) => ['vaultis', 'beneficiaries', 'list', sessionKey] as const,
    lookup: (sessionKey: string, identifier: string) =>
      ['vaultis', 'beneficiaries', 'lookup', sessionKey, identifier] as const,
  },
  moneyRequests: {
    all: ['vaultis', 'moneyRequests'] as const,
    list: (sessionKey: string) => ['vaultis', 'moneyRequests', 'list', sessionKey] as const,
  },
  savingsGoals: {
    all: ['vaultis', 'savingsGoals'] as const,
    list: (sessionKey: string) => ['vaultis', 'savingsGoals', 'list', sessionKey] as const,
  },
  recurringBills: {
    all: ['vaultis', 'recurringBills'] as const,
    list: (sessionKey: string) => ['vaultis', 'recurringBills', 'list', sessionKey] as const,
  },
  rules: {
    all: ['vaultis', 'rules'] as const,
    list: (sessionKey: string) => ['vaultis', 'rules', 'list', sessionKey] as const,
  },
};
