import type { ReactNode } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearLedgerCache,
  createQueryClient,
  getSessionCacheKey,
  queryKeys,
  useBeneficiariesQuery,
  useCardsQuery,
  useCategorizationRulesQuery,
  useCategoryBudgetsQuery,
  useCreateBeneficiaryMutation,
  useCreateCardMutation,
  useCreateCategorizationRuleMutation,
  useCreateDepositMutation,
  useCreateExpenseMutation,
  useCreateMoneyRequestMutation,
  useCreateRecurringBillMutation,
  useCreateSavingsGoalMutation,
  useCreateWalletMutation,
  useDashboardAnalyticsQuery,
  useDeleteBeneficiaryMutation,
  useDeleteBudgetMutation,
  useDeleteCategorizationRuleMutation,
  useDeleteRecurringBillMutation,
  useDeleteSavingsGoalMutation,
  useFundSavingsGoalMutation,
  useInitiateTransferMutation,
  useInterWalletTransferMutation,
  useMoneyRequestsQuery,
  useRecipientLookupQuery,
  useRecurringBillsQuery,
  useRespondMoneyRequestMutation,
  useSavingsGoalsQuery,
  useToggleBeneficiaryFavoriteMutation,
  useToggleCategorizationRuleMutation,
  useToggleRecurringBillMutation,
  useTransactionHistoryQuery,
  useTransactionsInfiniteQuery,
  useUndoTransactionMutation,
  useUpdateCardMutation,
  useUpdateTransactionMutation,
  useUpsertBudgetMutation,
  useWalletsQuery,
  useWithdrawSavingsGoalMutation,
} from '../index';

const repo = vi.hoisted(() => ({
  resolveSessionMode: vi.fn(),
  listAll: vi.fn(),
  listPage: vi.fn(),
  createExpense: vi.fn(),
  createDeposit: vi.fn(),
  initiateTransfer: vi.fn(),
  updateTx: vi.fn(),
  undo: vi.fn(),
  getDashboardBundle: vi.fn(),
  listBudgets: vi.fn(),
  upsertBudget: vi.fn(),
  removeBudget: vi.fn(),
  listCards: vi.fn(),
  createCard: vi.fn(),
  updateCard: vi.fn(),
  listWallets: vi.fn(),
  createWallet: vi.fn(),
  transferBetweenWallets: vi.fn(),
  listBeneficiaries: vi.fn(),
  createBeneficiary: vi.fn(),
  removeBeneficiary: vi.fn(),
  toggleBeneficiaryFavorite: vi.fn(),
  lookupRecipient: vi.fn(),
  listMoneyRequests: vi.fn(),
  createMoneyRequest: vi.fn(),
  respondMoneyRequest: vi.fn(),
  listSavingsGoals: vi.fn(),
  createSavingsGoal: vi.fn(),
  fundSavingsGoal: vi.fn(),
  withdrawSavingsGoal: vi.fn(),
  removeSavingsGoal: vi.fn(),
  listRecurringBills: vi.fn(),
  createRecurringBill: vi.fn(),
  toggleRecurringBill: vi.fn(),
  removeRecurringBill: vi.fn(),
  listRules: vi.fn(),
  createRule: vi.fn(),
  toggleRule: vi.fn(),
  removeRule: vi.fn(),
}));

vi.mock('../../repository', () => ({
  resolveSessionMode: repo.resolveSessionMode,
  getRepository: () => ({
    transactions: {
      listAll: repo.listAll,
      listPage: repo.listPage,
      createExpense: repo.createExpense,
      createDeposit: repo.createDeposit,
      initiateTransfer: repo.initiateTransfer,
      update: repo.updateTx,
      undo: repo.undo,
    },
    analytics: { getDashboardBundle: repo.getDashboardBundle },
    budgets: {
      list: repo.listBudgets,
      upsert: repo.upsertBudget,
      remove: repo.removeBudget,
    },
    cards: {
      list: repo.listCards,
      create: repo.createCard,
      update: repo.updateCard,
    },
    wallet: {
      listWallets: repo.listWallets,
      createWallet: repo.createWallet,
      transferBetweenWallets: repo.transferBetweenWallets,
    },
    beneficiaries: {
      list: repo.listBeneficiaries,
      create: repo.createBeneficiary,
      remove: repo.removeBeneficiary,
      toggleFavorite: repo.toggleBeneficiaryFavorite,
      lookupRecipient: repo.lookupRecipient,
    },
    moneyRequests: {
      list: repo.listMoneyRequests,
      create: repo.createMoneyRequest,
      respond: repo.respondMoneyRequest,
    },
    savingsGoals: {
      list: repo.listSavingsGoals,
      create: repo.createSavingsGoal,
      fund: repo.fundSavingsGoal,
      withdraw: repo.withdrawSavingsGoal,
      remove: repo.removeSavingsGoal,
    },
    recurringBills: {
      list: repo.listRecurringBills,
      create: repo.createRecurringBill,
      toggleActive: repo.toggleRecurringBill,
      remove: repo.removeRecurringBill,
    },
    rules: {
      list: repo.listRules,
      create: repo.createRule,
      toggleEnabled: repo.toggleRule,
      remove: repo.removeRule,
    },
  }),
}));

let client: QueryClient;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(() => {
  Object.values(repo).forEach((mock) => mock.mockReset());
  repo.resolveSessionMode.mockReturnValue('local');
  repo.listAll.mockResolvedValue([]);
  repo.getDashboardBundle.mockResolvedValue({ stats: {}, chart: [] });
  repo.listBudgets.mockResolvedValue([]);
  repo.listCards.mockResolvedValue([]);
  repo.listWallets.mockResolvedValue([]);
  repo.listBeneficiaries.mockResolvedValue([]);
  repo.lookupRecipient.mockResolvedValue(null);
  repo.listMoneyRequests.mockResolvedValue([]);
  repo.listSavingsGoals.mockResolvedValue([]);
  repo.listRecurringBills.mockResolvedValue([]);
  repo.listRules.mockResolvedValue([]);
  client = createQueryClient();
});

describe('query hooks', () => {
  it('deduplicates fetches across sibling components', async () => {
    function Consumer() {
      const analytics = useDashboardAnalyticsQuery();
      const history = useTransactionHistoryQuery();
      return <p>{analytics.isSuccess && history.isSuccess ? 'ready' : 'loading'}</p>;
    }

    render(
      <>
        <Consumer />
        <Consumer />
        <Consumer />
      </>,
      { wrapper },
    );

    await waitFor(() => expect(screen.getAllByText('ready')).toHaveLength(3));
    expect(repo.getDashboardBundle).toHaveBeenCalledTimes(1);
    expect(repo.listAll).toHaveBeenCalledTimes(1);
  });

  it('does not fetch while disabled', () => {
    renderHook(
      () => {
        useDashboardAnalyticsQuery({ enabled: false });
        useTransactionHistoryQuery({ enabled: false });
        useTransactionsInfiniteQuery({ enabled: false });
        useCategoryBudgetsQuery('2026-12', { enabled: false });
        useCardsQuery({ enabled: false });
        useWalletsQuery({ enabled: false });
      },
      { wrapper },
    );

    expect(repo.getDashboardBundle).not.toHaveBeenCalled();
    expect(repo.listAll).not.toHaveBeenCalled();
    expect(repo.listPage).not.toHaveBeenCalled();
    expect(repo.listBudgets).not.toHaveBeenCalled();
    expect(repo.listCards).not.toHaveBeenCalled();
    expect(repo.listWallets).not.toHaveBeenCalled();
  });

  it('fetches Stage 3A budgets, cards and wallets queries and invalidates on mutations', async () => {
    repo.upsertBudget.mockResolvedValue({ id: 'b1' });
    repo.removeBudget.mockResolvedValue(undefined);
    repo.createCard.mockResolvedValue({ id: 'c1' });
    repo.updateCard.mockResolvedValue({ id: 'c1' });
    repo.createWallet.mockResolvedValue({ id: 'w1' });
    repo.transferBetweenWallets.mockResolvedValue({ id: 'tx1' });
    repo.updateTx.mockResolvedValue({ id: 'tx1' });

    const { result } = renderHook(
      () => ({
        budgets: useCategoryBudgetsQuery('2026-12'),
        cards: useCardsQuery(),
        wallets: useWalletsQuery(),
        upsertBudget: useUpsertBudgetMutation(),
        deleteBudget: useDeleteBudgetMutation(),
        createCard: useCreateCardMutation(),
        updateCard: useUpdateCardMutation(),
        createWallet: useCreateWalletMutation(),
        transferWallets: useInterWalletTransferMutation(),
        updateTx: useUpdateTransactionMutation(),
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.budgets.isSuccess).toBe(true);
      expect(result.current.cards.isSuccess).toBe(true);
      expect(result.current.wallets.isSuccess).toBe(true);
    });
    expect(repo.listBudgets).toHaveBeenCalledWith('2026-12');

    await act(async () => {
      await result.current.upsertBudget.mutateAsync({ category: 'CAFE', monthlyLimit: 100, monthYear: '2026-12' });
      await result.current.deleteBudget.mutateAsync('b1');
      await result.current.createCard.mutateAsync({ label: 'Travel' });
      await result.current.updateCard.mutateAsync({ id: 'c1', patch: { status: 'FROZEN' } });
      await result.current.createWallet.mutateAsync({ label: 'EUR', currency: 'EUR', walletType: 'FX' });
      await result.current.transferWallets.mutateAsync({ fromWalletId: 'w1', toWalletId: 'w2', amount: 10 });
      await result.current.updateTx.mutateAsync({ id: 'tx1', patch: { notes: 'hi' } });
    });

    expect(repo.upsertBudget).toHaveBeenCalledTimes(1);
    expect(repo.removeBudget).toHaveBeenCalledWith('b1');
    expect(repo.createCard).toHaveBeenCalledTimes(1);
    expect(repo.updateCard).toHaveBeenCalledWith('c1', { status: 'FROZEN' });
    expect(repo.createWallet).toHaveBeenCalledTimes(1);
    expect(repo.transferBetweenWallets).toHaveBeenCalledTimes(1);
    expect(repo.updateTx).toHaveBeenCalledWith('tx1', { notes: 'hi' });
    expect(repo.listBudgets.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(repo.listCards.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(repo.listWallets.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('fetches Stage 3B queries and invalidates on mutations', async () => {
    repo.createBeneficiary.mockResolvedValue({ id: 'ben1' });
    repo.toggleBeneficiaryFavorite.mockResolvedValue({ id: 'ben1', favorite: true });
    repo.removeBeneficiary.mockResolvedValue(undefined);
    repo.createMoneyRequest.mockResolvedValue({ id: 'mr1' });
    repo.respondMoneyRequest.mockResolvedValue({ id: 'mr1', status: 'PAID' });
    repo.createSavingsGoal.mockResolvedValue({ id: 'g1' });
    repo.fundSavingsGoal.mockResolvedValue({ id: 'g1', currentAmount: 50 });
    repo.withdrawSavingsGoal.mockResolvedValue({ id: 'g1', currentAmount: 25 });
    repo.removeSavingsGoal.mockResolvedValue(undefined);
    repo.createRecurringBill.mockResolvedValue({ id: 'rb1' });
    repo.toggleRecurringBill.mockResolvedValue({ id: 'rb1', active: false });
    repo.removeRecurringBill.mockResolvedValue(undefined);
    repo.createRule.mockResolvedValue({ id: 'ru1' });
    repo.toggleRule.mockResolvedValue({ id: 'ru1', enabled: false });
    repo.removeRule.mockResolvedValue(undefined);

    const { result } = renderHook(
      () => ({
        beneficiaries: useBeneficiariesQuery(),
        lookup: useRecipientLookupQuery('@yasmine'),
        moneyRequests: useMoneyRequestsQuery(),
        goals: useSavingsGoalsQuery(),
        bills: useRecurringBillsQuery(),
        rules: useCategorizationRulesQuery(),
        createBen: useCreateBeneficiaryMutation(),
        favBen: useToggleBeneficiaryFavoriteMutation(),
        delBen: useDeleteBeneficiaryMutation(),
        createReq: useCreateMoneyRequestMutation(),
        respondReq: useRespondMoneyRequestMutation(),
        createGoal: useCreateSavingsGoalMutation(),
        fundGoal: useFundSavingsGoalMutation(),
        withdrawGoal: useWithdrawSavingsGoalMutation(),
        delGoal: useDeleteSavingsGoalMutation(),
        createBill: useCreateRecurringBillMutation(),
        toggleBill: useToggleRecurringBillMutation(),
        delBill: useDeleteRecurringBillMutation(),
        createRule: useCreateCategorizationRuleMutation(),
        toggleRule: useToggleCategorizationRuleMutation(),
        delRule: useDeleteCategorizationRuleMutation(),
      }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.beneficiaries.isSuccess).toBe(true);
      expect(result.current.lookup.isSuccess).toBe(true);
      expect(result.current.moneyRequests.isSuccess).toBe(true);
      expect(result.current.goals.isSuccess).toBe(true);
      expect(result.current.bills.isSuccess).toBe(true);
      expect(result.current.rules.isSuccess).toBe(true);
    });

    await act(async () => {
      await result.current.createBen.mutateAsync({ name: 'Yasmine', accountNumber: 'SW-1' });
      await result.current.favBen.mutateAsync('ben1');
      await result.current.delBen.mutateAsync('ben1');
      await result.current.createReq.mutateAsync({ counterpartyAccountNumber: 'SW-1', amount: 25 });
      await result.current.respondReq.mutateAsync({ id: 'mr1', action: 'PAY' });
      await result.current.createGoal.mutateAsync({ name: 'Voyage', targetAmount: 1000 });
      await result.current.fundGoal.mutateAsync({ id: 'g1', amount: 50 });
      await result.current.withdrawGoal.mutateAsync({ id: 'g1', amount: 25 });
      await result.current.delGoal.mutateAsync('g1');
      await result.current.createBill.mutateAsync({ title: 'STEG', amount: 120, category: 'FACTURES', cadence: 'MONTHLY', nextDueDate: '2026-12-20' });
      await result.current.toggleBill.mutateAsync({ id: 'rb1', active: false });
      await result.current.delBill.mutateAsync('rb1');
      await result.current.createRule.mutateAsync({ pattern: 'STEG', category: 'FACTURES' });
      await result.current.toggleRule.mutateAsync({ id: 'ru1', enabled: false });
      await result.current.delRule.mutateAsync('ru1');
    });

    expect(repo.lookupRecipient).toHaveBeenCalledWith('@yasmine');
    expect(repo.listBeneficiaries.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(repo.listMoneyRequests.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(repo.listSavingsGoals.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(repo.listRecurringBills.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(repo.listRules.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it.each([
    ['createExpense', useCreateExpenseMutation, { amount: 5, category: 'CAFE', description: 'x' }],
    ['createDeposit', useCreateDepositMutation, { amount: 5 }],
    [
      'initiateTransfer',
      useInitiateTransferMutation,
      { recipientAccountNumber: 'TN1', amount: 5, description: 'x' },
    ],
    ['undo', useUndoTransactionMutation, 'tx_1'],
  ] as const)('%s invalidates and refetches the ledger', async (method, useHook, input) => {
    repo[method].mockResolvedValue(undefined);
    const { result } = renderHook(
      () => ({
        analytics: useDashboardAnalyticsQuery(),
        history: useTransactionHistoryQuery(),
        mutation: useHook(),
      }),
      { wrapper },
    );
    await waitFor(() => {
      expect(result.current.analytics.isSuccess).toBe(true);
      expect(result.current.history.isSuccess).toBe(true);
    });

    await act(async () => {
      await (result.current.mutation.mutateAsync as (value: unknown) => Promise<unknown>)(input);
    });

    expect(repo[method]).toHaveBeenCalledWith(input);
    expect(repo.getDashboardBundle).toHaveBeenCalledTimes(2);
    expect(repo.listAll).toHaveBeenCalledTimes(2);
  });

  it('pages through transactions using nextCursor', async () => {
    repo.listPage
      .mockResolvedValueOnce({ items: [], nextCursor: 'c2', totalCount: 2, hasMore: true })
      .mockResolvedValueOnce({ items: [], nextCursor: null, totalCount: 2, hasMore: false });

    const { result } = renderHook(
      () => useTransactionsInfiniteQuery({ limit: 1, type: 'DEBIT', enabled: true }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    expect(repo.listPage).toHaveBeenNthCalledWith(1, { limit: 1, type: 'DEBIT', cursor: null });

    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(repo.listPage).toHaveBeenNthCalledWith(2, { limit: 1, type: 'DEBIT', cursor: 'c2' });
    expect(result.current.hasNextPage).toBe(false);
    // `enabled` must not leak into the cache key.
    expect(client.getQueryCache().getAll()[0].queryKey).toEqual(
      queryKeys.transactions.page('local:anon', { limit: 1, type: 'DEBIT' }),
    );
  });
});

describe('session cache key and cache clearing', () => {
  it('separates sessions without exposing the token', () => {
    expect(getSessionCacheKey()).toBe('local:anon');

    localStorage.setItem('token', 'secret-token-a');
    const first = getSessionCacheKey();
    expect(first).toMatch(/^local:[0-9a-z]+$/);
    expect(first).not.toContain('secret');
    expect(getSessionCacheKey()).toBe(first);

    localStorage.setItem('token', 'secret-token-b');
    expect(getSessionCacheKey()).not.toBe(first);

    repo.resolveSessionMode.mockReturnValue('demo');
    expect(getSessionCacheKey()).toBe('demo');
  });

  it('falls back to anon when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(getSessionCacheKey()).toBe('local:anon');
  });

  it('clearLedgerCache removes only ledger queries', () => {
    client.setQueryData(queryKeys.transactions.history('local:anon'), []);
    client.setQueryData(queryKeys.analytics.bundle('local:anon'), {});
    client.setQueryData(queryKeys.budgets.byMonth('local:anon', '2026-12'), []);
    client.setQueryData(queryKeys.cards.list('local:anon'), []);
    client.setQueryData(queryKeys.wallets.list('local:anon'), []);
    client.setQueryData(queryKeys.beneficiaries.list('local:anon'), []);
    client.setQueryData(queryKeys.moneyRequests.list('local:anon'), []);
    client.setQueryData(queryKeys.savingsGoals.list('local:anon'), []);
    client.setQueryData(queryKeys.recurringBills.list('local:anon'), []);
    client.setQueryData(queryKeys.rules.list('local:anon'), []);
    client.setQueryData(['unrelated'], 1);

    clearLedgerCache(client);

    expect(client.getQueryCache().getAll().map((query) => query.queryKey)).toEqual([['unrelated']]);
  });
});
