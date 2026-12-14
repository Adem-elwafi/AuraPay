import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateBeneficiaryRequest,
  CreateCardRequest,
  CreateCategorizationRuleRequest,
  CreateMoneyRequest,
  CreateRecurringBillRequest,
  CreateSavingsGoalRequest,
  CreateWalletRequest,
  DepositRequest,
  ExpenseRequest,
  InterWalletTransferRequest,
  TransferRequest,
  UpdateCardRequest,
  UpdateTransactionRequest,
  UpsertBudgetRequest,
} from '../../api/types';
import { getRepository, resolveSessionMode } from '../repository';
import type { TransactionPageQuery } from '../repository';
import { invalidateLedgerQueries } from './invalidation';
import { queryKeys } from './queryKeys';

// FNV-1a: separates sessions in the cache without putting the token itself in a query key.
function hashToken(token: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    hash = Math.imul(hash ^ token.charCodeAt(i), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function readToken(): string | null {
  try {
    return localStorage.getItem('token');
  } catch {
    return null;
  }
}

export function getSessionCacheKey(): string {
  const mode = resolveSessionMode();
  if (mode === 'demo') return 'demo';
  const token = readToken();
  return `${mode}:${token ? hashToken(token) : 'anon'}`;
}

/** Deliberately independent of AuthProvider, so it is safe to use anywhere. */
export function useSessionCacheKey(): string {
  return getSessionCacheKey();
}

export function useTransactionHistoryQuery(options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  return useQuery({
    queryKey: queryKeys.transactions.history(sessionKey),
    queryFn: () => getRepository().transactions.listAll(),
    enabled: options?.enabled,
  });
}

export function useTransactionsInfiniteQuery(
  filters: Omit<TransactionPageQuery, 'cursor'> & { enabled?: boolean } = {},
) {
  const { enabled, ...pageFilters } = filters;
  const sessionKey = useSessionCacheKey();
  return useInfiniteQuery({
    queryKey: queryKeys.transactions.page(sessionKey, pageFilters),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      getRepository().transactions.listPage({ ...pageFilters, cursor: pageParam }),
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    enabled,
  });
}

export function useDashboardAnalyticsQuery(options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  return useQuery({
    queryKey: queryKeys.analytics.bundle(sessionKey),
    queryFn: () => getRepository().analytics.getDashboardBundle(),
    enabled: options?.enabled,
  });
}

export function useCreateExpenseMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: ExpenseRequest) => getRepository().transactions.createExpense(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useCreateDepositMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: DepositRequest) => getRepository().transactions.createDeposit(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useInitiateTransferMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: TransferRequest) => getRepository().transactions.initiateTransfer(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useUndoTransactionMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string | number) => getRepository().transactions.undo(id),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useUpdateTransactionMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string | number; patch: UpdateTransactionRequest }) =>
      getRepository().transactions.update(id, patch),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useCategoryBudgetsQuery(monthYear?: string, options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  return useQuery({
    queryKey: queryKeys.budgets.byMonth(sessionKey, monthYear ?? 'all'),
    queryFn: () => getRepository().budgets.list(monthYear),
    enabled: options?.enabled,
  });
}

export function useUpsertBudgetMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: UpsertBudgetRequest) => getRepository().budgets.upsert(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useDeleteBudgetMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getRepository().budgets.remove(id),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useCardsQuery(options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  return useQuery({
    queryKey: queryKeys.cards.list(sessionKey),
    queryFn: () => getRepository().cards.list(),
    enabled: options?.enabled,
  });
}

export function useCreateCardMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateCardRequest) => getRepository().cards.create(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useUpdateCardMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateCardRequest }) =>
      getRepository().cards.update(id, patch),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useWalletsQuery(options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  return useQuery({
    queryKey: queryKeys.wallets.list(sessionKey),
    queryFn: () => getRepository().wallet.listWallets(),
    enabled: options?.enabled,
  });
}

export function useCreateWalletMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateWalletRequest) => getRepository().wallet.createWallet(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useInterWalletTransferMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: InterWalletTransferRequest) =>
      getRepository().wallet.transferBetweenWallets(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

/* ----------------------------------------------------- Stage 3B Query Hooks */

export function useBeneficiariesQuery(options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  return useQuery({
    queryKey: queryKeys.beneficiaries.list(sessionKey),
    queryFn: () => getRepository().beneficiaries.list(),
    enabled: options?.enabled,
  });
}

export function useRecipientLookupQuery(identifier: string, options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  const trimmed = identifier.trim();
  const enabled = (options?.enabled ?? true) && trimmed.length >= 2;
  return useQuery({
    queryKey: queryKeys.beneficiaries.lookup(sessionKey, trimmed),
    queryFn: () => getRepository().beneficiaries.lookupRecipient(trimmed),
    enabled,
  });
}

export function useCreateBeneficiaryMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateBeneficiaryRequest) => getRepository().beneficiaries.create(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useDeleteBeneficiaryMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getRepository().beneficiaries.remove(id),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useToggleBeneficiaryFavoriteMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getRepository().beneficiaries.toggleFavorite(id),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useMoneyRequestsQuery(options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  return useQuery({
    queryKey: queryKeys.moneyRequests.list(sessionKey),
    queryFn: () => getRepository().moneyRequests.list(),
    enabled: options?.enabled,
  });
}

export function useCreateMoneyRequestMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateMoneyRequest) => getRepository().moneyRequests.create(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useRespondMoneyRequestMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'PAY' | 'DECLINE' | 'CANCEL' }) =>
      getRepository().moneyRequests.respond(id, action),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useSavingsGoalsQuery(options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  return useQuery({
    queryKey: queryKeys.savingsGoals.list(sessionKey),
    queryFn: () => getRepository().savingsGoals.list(),
    enabled: options?.enabled,
  });
}

export function useCreateSavingsGoalMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateSavingsGoalRequest) => getRepository().savingsGoals.create(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useFundSavingsGoalMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      getRepository().savingsGoals.fund(id, amount),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useWithdrawSavingsGoalMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      getRepository().savingsGoals.withdraw(id, amount),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useDeleteSavingsGoalMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getRepository().savingsGoals.remove(id),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useRecurringBillsQuery(options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  return useQuery({
    queryKey: queryKeys.recurringBills.list(sessionKey),
    queryFn: () => getRepository().recurringBills.list(),
    enabled: options?.enabled,
  });
}

export function useCreateRecurringBillMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateRecurringBillRequest) => getRepository().recurringBills.create(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useToggleRecurringBillMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      getRepository().recurringBills.toggleActive(id, active),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useDeleteRecurringBillMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getRepository().recurringBills.remove(id),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useCategorizationRulesQuery(options?: { enabled?: boolean }) {
  const sessionKey = useSessionCacheKey();
  return useQuery({
    queryKey: queryKeys.rules.list(sessionKey),
    queryFn: () => getRepository().rules.list(),
    enabled: options?.enabled,
  });
}

export function useCreateCategorizationRuleMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateCategorizationRuleRequest) => getRepository().rules.create(req),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useToggleCategorizationRuleMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      getRepository().rules.toggleEnabled(id, enabled),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}

export function useDeleteCategorizationRuleMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getRepository().rules.remove(id),
    onSuccess: async () => {
      await invalidateLedgerQueries(client);
    },
  });
}
