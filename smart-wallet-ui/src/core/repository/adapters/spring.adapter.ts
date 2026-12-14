import axios from 'axios';
import api from '../../../api/axiosConfig';
import type {
  Beneficiary,
  CardModel,
  CategorizationRule,
  CategoryBudget,
  ChartDataPoint,
  CreateBeneficiaryRequest,
  CreateCardRequest,
  CreateCategorizationRuleRequest,
  CreateMoneyRequest,
  CreateRecurringBillRequest,
  CreateSavingsGoalRequest,
  CreateWalletRequest,
  DashboardStatsResponse,
  InterWalletTransferRequest,
  MoneyRequest,
  RecipientLookupResult,
  RecurringBill,
  SavingsGoal,
  TransactionResponse,
  UpdateCardRequest,
  UpdateTransactionRequest,
  UpsertBudgetRequest,
  Wallet,
} from '../../../api/types';
import { EMPTY_STATS } from '../analyticsMath';
import type {
  IAnalyticsRepo,
  IBeneficiaryRepo,
  IBudgetRepo,
  ICardRepo,
  ICategorizationRuleRepo,
  IMoneyRequestRepo,
  IRecurringBillRepo,
  IRepositoryBundle,
  ISavingsGoalRepo,
  ITransactionRepo,
  IWalletRepo,
  TransactionPage,
} from '../types';
import {
  createContactRepo,
  getBudgetMonthlyLimit,
  isCardFrozenStorage,
  paginateTransactions,
  setBudgetMonthlyLimit,
  setCardFrozenStorage,
  syncPrimaryCardFrozenStorage,
  validateTransactionSplits,
} from './shared';

const generateIdempotencyKey = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

const listAll = async (): Promise<TransactionResponse[]> => {
  try {
    const response = await api.get<TransactionResponse[]>('/v1/transactions/history');
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    console.warn('Erreur appel getTransactionHistory API:', err);
    return [];
  }
};

export const springTransactions: ITransactionRepo = {
  listAll,

  listPage: async (query = {}) => {
    const { cursor, limit, category, type, q, dateFrom, dateTo } = query;
    // The endpoint has no date filter and would silently ignore one
    if (dateFrom || dateTo) return paginateTransactions(await listAll(), query);
    try {
      // baseURL already carries `/api`
      const { data } = await api.get<TransactionPage | TransactionResponse[]>('/v1/transactions', {
        params: { cursor, limit, category, type, q },
      });
      if (data && !Array.isArray(data) && Array.isArray(data.items)) return data;
    } catch (err) {
      // 405: an older server with POST-only siblings under the same path
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status !== 404 && status !== 405) throw err;
    }
    return paginateTransactions(await listAll(), query);
  },

  createExpense: async (req) =>
    (
      await api.post<TransactionResponse>('/v1/transactions/expense', req, {
        headers: { 'Idempotency-Key': generateIdempotencyKey() },
      })
    ).data,
  createDeposit: async (req) =>
    (
      await api.post<TransactionResponse>('/v1/transactions/deposit', req, {
        headers: { 'Idempotency-Key': generateIdempotencyKey() },
      })
    ).data,
  initiateTransfer: async (req) =>
    (
      await api.post<TransactionResponse>('/v1/transactions/transfer', req, {
        headers: { 'Idempotency-Key': generateIdempotencyKey() },
      })
    ).data,

  update: async (id: string | number, patch: UpdateTransactionRequest) => {
    const idStr = String(id ?? '').trim();
    if (!idStr) {
      throw new Error('Identifiant de transaction invalide.');
    }
    validateTransactionSplits(patch.splits, Number.MAX_SAFE_INTEGER);
    return (await api.patch<TransactionResponse>(`/v1/transactions/${encodeURIComponent(idStr)}`, patch)).data;
  },

  undo: async (transactionId) => {
    const idStr = String(transactionId ?? '').trim();
    if (!idStr) {
      throw new Error('Identifiant de transaction invalide.');
    }
    await api.delete(`/v1/transactions/${encodeURIComponent(idStr)}`);
  },
};

export const springBudgets: IBudgetRepo = {
  getMonthlyLimit: getBudgetMonthlyLimit,
  setMonthlyLimit: setBudgetMonthlyLimit,
  list: async (monthYear?: string) => {
    const { data } = await api.get<CategoryBudget[]>('/v1/budgets', {
      params: monthYear ? { monthYear } : undefined,
    });
    return Array.isArray(data) ? data : [];
  },
  upsert: async (req: UpsertBudgetRequest) => (await api.put<CategoryBudget>('/v1/budgets', req)).data,
  remove: async (id: string) => {
    await api.delete(`/v1/budgets/${encodeURIComponent(id)}`);
  },
};

export const springCards: ICardRepo = {
  isFrozen: isCardFrozenStorage,
  setFrozen: setCardFrozenStorage,
  list: async () => {
    const { data } = await api.get<CardModel[]>('/v1/cards');
    return Array.isArray(data) ? data : [];
  },
  create: async (req: CreateCardRequest) => (await api.post<CardModel>('/v1/cards', req)).data,
  update: async (id: string, patch: UpdateCardRequest) => {
    const { data } = await api.patch<CardModel>(`/v1/cards/${encodeURIComponent(id)}`, patch);
    if (patch.status !== undefined) {
      syncPrimaryCardFrozenStorage(patch.status);
    }
    return data;
  },
};

export const createSpringWalletRepo = (onAccountNumber: (account?: string) => void): IWalletRepo => ({
  getCurrentAccountNumber: async () => {
    try {
      const accountNumber = (await api.get<Wallet>('/v1/wallet/me')).data?.accountNumber;
      onAccountNumber(accountNumber);
      return accountNumber ?? null;
    } catch (err) {
      console.warn('Erreur appel wallet API:', err);
      return null;
    }
  },
  listWallets: async () => {
    try {
      const { data } = await api.get<Wallet[]>('/v1/wallets');
      if (Array.isArray(data)) return data;
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status !== 404 && status !== 405) throw err;
    }
    const primary = (await api.get<Wallet>('/v1/wallet/me')).data;
    return primary ? [primary] : [];
  },
  createWallet: async (req: CreateWalletRequest) => (await api.post<Wallet>('/v1/wallets', req)).data,
  transferBetweenWallets: async (req: InterWalletTransferRequest) =>
    (await api.post<TransactionResponse>('/v1/wallets/transfer', req)).data,
});

const getDashboardStats = async (): Promise<DashboardStatsResponse> => {
  try {
    const response = await api.get<DashboardStatsResponse>('/v1/analytics/stats');
    if (response.data && typeof response.data === 'object' && 'totalRevenues' in response.data) {
      return response.data;
    }
  } catch (err) {
    console.warn('Erreur appel stats API:', err);
  }
  return EMPTY_STATS;
};

const getDashboardChart = async (): Promise<ChartDataPoint[]> => {
  try {
    const response = await api.get<ChartDataPoint[]>('/v1/analytics/chart');
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    console.warn('Erreur appel chart API:', err);
    return [];
  }
};

export const springAnalytics: IAnalyticsRepo = {
  getDashboardStats,
  getDashboardChart,
  getDashboardBundle: async () => {
    const [stats, chart] = await Promise.all([getDashboardStats(), getDashboardChart()]);
    return { stats, chart };
  },
};

export const springBeneficiaries: IBeneficiaryRepo = {
  list: async () => {
    const { data } = await api.get<Beneficiary[]>('/v1/beneficiaries');
    return Array.isArray(data) ? data : [];
  },
  create: async (req: CreateBeneficiaryRequest) => (await api.post<Beneficiary>('/v1/beneficiaries', req)).data,
  remove: async (id: string) => {
    await api.delete(`/v1/beneficiaries/${encodeURIComponent(id)}`);
  },
  toggleFavorite: async (id: string) =>
    (await api.patch<Beneficiary>(`/v1/beneficiaries/${encodeURIComponent(id)}/favorite`)).data,
  lookupRecipient: async (identifier: string) => {
    const trimmed = identifier.trim();
    if (!trimmed) return null;
    try {
      const { data } = await api.get<RecipientLookupResult | null>('/v1/beneficiaries/lookup', {
        params: { identifier: trimmed },
      });
      return data ?? null;
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 404) return null;
      throw err;
    }
  },
};

export const springMoneyRequests: IMoneyRequestRepo = {
  list: async () => {
    const { data } = await api.get<MoneyRequest[]>('/v1/money-requests');
    return Array.isArray(data) ? data : [];
  },
  create: async (req: CreateMoneyRequest) => (await api.post<MoneyRequest>('/v1/money-requests', req)).data,
  respond: async (id: string, action: 'PAY' | 'DECLINE' | 'CANCEL') =>
    (await api.post<MoneyRequest>(`/v1/money-requests/${encodeURIComponent(id)}/respond`, { action })).data,
};

export const springSavingsGoals: ISavingsGoalRepo = {
  list: async () => {
    const { data } = await api.get<SavingsGoal[]>('/v1/goals');
    return Array.isArray(data) ? data : [];
  },
  create: async (req: CreateSavingsGoalRequest) => (await api.post<SavingsGoal>('/v1/goals', req)).data,
  fund: async (id: string, amount: number) =>
    (await api.post<SavingsGoal>(`/v1/goals/${encodeURIComponent(id)}/fund`, { amount })).data,
  withdraw: async (id: string, amount: number) =>
    (await api.post<SavingsGoal>(`/v1/goals/${encodeURIComponent(id)}/withdraw`, { amount })).data,
  remove: async (id: string) => {
    await api.delete(`/v1/goals/${encodeURIComponent(id)}`);
  },
};

export const springRecurringBills: IRecurringBillRepo = {
  list: async () => {
    const { data } = await api.get<RecurringBill[]>('/v1/recurring');
    return Array.isArray(data) ? data : [];
  },
  create: async (req: CreateRecurringBillRequest) => (await api.post<RecurringBill>('/v1/recurring', req)).data,
  toggleActive: async (id: string, active: boolean) =>
    (await api.patch<RecurringBill>(`/v1/recurring/${encodeURIComponent(id)}`, { active })).data,
  remove: async (id: string) => {
    await api.delete(`/v1/recurring/${encodeURIComponent(id)}`);
  },
};

export const springRules: ICategorizationRuleRepo = {
  list: async () => {
    const { data } = await api.get<CategorizationRule[]>('/v1/rules');
    return Array.isArray(data) ? data : [];
  },
  create: async (req: CreateCategorizationRuleRequest) => (await api.post<CategorizationRule>('/v1/rules', req)).data,
  toggleEnabled: async (id: string, enabled: boolean) =>
    (await api.patch<CategorizationRule>(`/v1/rules/${encodeURIComponent(id)}`, { enabled })).data,
  remove: async (id: string) => {
    await api.delete(`/v1/rules/${encodeURIComponent(id)}`);
  },
};

export const createSpringRepository = (): IRepositoryBundle => {
  let accountNumber: string | undefined;
  return {
    mode: 'spring',
    wallet: createSpringWalletRepo((acc) => {
      accountNumber = acc;
    }),
    transactions: springTransactions,
    analytics: springAnalytics,
    budgets: springBudgets,
    cards: springCards,
    // IContactRepo is synchronous: the account number is known once the wallet has been read
    contacts: createContactRepo(() => accountNumber),
    beneficiaries: springBeneficiaries,
    moneyRequests: springMoneyRequests,
    savingsGoals: springSavingsGoals,
    recurringBills: springRecurringBills,
    rules: springRules,
  };
};
