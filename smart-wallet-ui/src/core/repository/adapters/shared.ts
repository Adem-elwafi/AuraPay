import type {
  Beneficiary,
  CardModel,
  CardStatus,
  CategorizationRule,
  CategoryBudget,
  CreateBeneficiaryRequest,
  CreateCardRequest,
  CreateCategorizationRuleRequest,
  CreateMoneyRequest,
  CreateRecurringBillRequest,
  CreateSavingsGoalRequest,
  CreateWalletRequest,
  InterWalletTransferRequest,
  MoneyRequest,
  RecipientLookupResult,
  RecurringBill,
  SavingsGoal,
  TransactionCategory,
  TransactionResponse,
  TransactionSplit,
  UpdateCardRequest,
  UpdateTransactionRequest,
  UpsertBudgetRequest,
  Wallet,
} from '../../../api/types';
import { extractQuickContacts } from '../../categories';
import {
  db,
  type LocalBeneficiary,
  type LocalBudget,
  type LocalCard,
  type LocalCategorizationRule,
  type LocalMoneyRequest,
  type LocalRecurringBill,
  type LocalSavingsGoal,
  type LocalTransaction,
  type LocalWallet,
} from '../../../lib/db';
import { DEMO_DIRECTORY_HANDLES } from '../../../lib/demoData';
import { convertMoney } from '../../../lib/fx';
import { addMoney, getCurrencyDecimals, hasValidPrecision, subMoney, toMinorUnits } from '../../../lib/money';
import { computeAnalyticsFromTransactions, type AnalyticsTransactionInput } from '../analyticsMath';
import type {
  IAnalyticsRepo,
  IBeneficiaryRepo,
  IBudgetRepo,
  ICardRepo,
  ICategorizationRuleRepo,
  IContactRepo,
  IMoneyRequestRepo,
  IRecurringBillRepo,
  ISavingsGoalRepo,
  IWalletRepo,
  TransactionPage,
  TransactionPageQuery,
  DashboardAnalyticsBundle,
} from '../types';

// Same localStorage keys and default as PreferencesContext
const BUDGET_KEY = 'sw_monthly_budget';
const CARD_FROZEN_KEY = 'sw_card_frozen';
const DEFAULT_MONTHLY_BUDGET = 2000;

export const getActiveCurrency = (): string => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('sw_currency') || 'TND';
  }
  return 'TND';
};

export const makeClientUuid = () => `tx_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

export function assertValidAmount(amount: number, currency: string): void {
  if (!hasValidPrecision(amount, currency)) {
    throw new Error('Montant invalide : il doit être positif et respecter la précision de la devise.');
  }
}

/** A ledger row stored in Dexie, as the API shape. */
export const toTransactionResponse = (local: LocalTransaction): TransactionResponse => ({
  id: local.clientUuid || String(local.id ?? Date.now()),
  amount: Number(local.amount),
  timestamp: local.timestamp,
  type: local.type,
  category: (local.category as TransactionCategory) || null,
  description: local.description ?? null,
  senderAccountNumber: local.senderAccountNumber ?? null,
  recipientAccountNumber: local.recipientAccountNumber ?? null,
  ...(local.notes !== undefined ? { notes: local.notes } : {}),
  ...(local.tags !== undefined ? { tags: local.tags } : {}),
  ...(local.splits !== undefined ? { splits: local.splits } : {}),
  ...(local.receiptUrl !== undefined ? { receiptUrl: local.receiptUrl } : {}),
  ...(local.walletId !== undefined ? { walletId: local.walletId } : {}),
});

export function validateTransactionSplits(
  splits: TransactionSplit[] | undefined,
  maxAmount: number,
  currency = getActiveCurrency()
): void {
  if (!splits || splits.length === 0) return;
  const decimals = getCurrencyDecimals(currency);
  let total = 0;
  for (const split of splits) {
    if (!Number.isFinite(split.amount) || split.amount <= 0) {
      throw new Error('Chaque ventilation doit avoir un montant positif.');
    }
    total = addMoney(total, split.amount, decimals);
  }
  if (toMinorUnits(total, decimals) > toMinorUnits(maxAmount, decimals)) {
    throw new Error('La somme des ventilations dépasse le montant de la transaction.');
  }
}

export async function updateDexieTransaction(
  ownerId: string,
  id: string | number,
  patch: UpdateTransactionRequest,
  currency = getActiveCurrency()
): Promise<TransactionResponse> {
  const idStr = String(id ?? '').trim();
  if (!idStr) {
    throw new Error('Identifiant de transaction invalide.');
  }

  const rows = await db.transactions.where('ownerId').equals(ownerId).toArray();
  const tx = rows.find((t) => String(t.id) === idStr || t.clientUuid === idStr || String(t.remoteId) === idStr);
  if (!tx || tx.id === undefined) {
    throw new Error('Transaction introuvable.');
  }

  validateTransactionSplits(patch.splits, Number(tx.amount), currency);

  const updated: LocalTransaction = {
    ...tx,
    ...(patch.category !== undefined ? { category: patch.category } : {}),
    ...(patch.description !== undefined ? { description: patch.description } : {}),
    ...(patch.timestamp !== undefined ? { timestamp: patch.timestamp } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
    ...(patch.splits !== undefined ? { splits: patch.splits } : {}),
    ...(patch.receiptUrl !== undefined ? { receiptUrl: patch.receiptUrl } : {}),
  };

  await db.transactions.put(updated);
  return toTransactionResponse(updated);
}

export async function assertCardFreezeAndLimits(
  ownerId: string,
  amount: number,
  currency: string,
  nowIso: string,
  checkOverdraft: () => void
): Promise<void> {
  const cards = await db.cards.where('ownerId').equals(ownerId).toArray();
  const primaryCard = cards.find((c) => c.status !== 'CANCELLED') ?? cards[0];
  const isFrozenFlag = typeof window !== 'undefined' && localStorage.getItem(CARD_FROZEN_KEY) === 'true';

  if (isFrozenFlag || primaryCard?.status === 'FROZEN' || primaryCard?.status === 'CANCELLED') {
    throw new Error('Card is frozen');
  }

  checkOverdraft();

  if (!primaryCard) return;

  const decimals = getCurrencyDecimals(currency);
  const refDate = new Date(nowIso);
  const refDay = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, '0')}-${String(refDate.getDate()).padStart(2, '0')}`;
  const refMonth = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, '0')}`;

  const txs = await db.transactions.where('ownerId').equals(ownerId).toArray();
  let dailySpend = 0;
  let monthlySpend = 0;
  for (const tx of txs) {
    if (tx.type !== 'DEBIT' || tx.paymentMethod !== 'Carte') continue;
    const d = new Date(tx.timestamp);
    if (Number.isNaN(d.getTime())) continue;
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (month === refMonth) {
      monthlySpend = addMoney(monthlySpend, Number(tx.amount) || 0, decimals);
      if (day === refDay) {
        dailySpend = addMoney(dailySpend, Number(tx.amount) || 0, decimals);
      }
    }
  }

  if (toMinorUnits(addMoney(dailySpend, amount, decimals), decimals) > toMinorUnits(primaryCard.dailyLimit, decimals)) {
    throw new Error('Daily card limit exceeded');
  }
  if (toMinorUnits(addMoney(monthlySpend, amount, decimals), decimals) > toMinorUnits(primaryCard.monthlyLimit, decimals)) {
    throw new Error('Monthly card limit exceeded');
  }
}

const timeOf = (iso: string): number => new Date(iso).getTime() || 0;

const compareIds = (a: string | number, b: string | number): number => {
  const x = String(a);
  const y = String(b);
  // Numeric ids (Spring) must not sort "9" above "10"
  if (/^\d+$/.test(x) && /^\d+$/.test(y)) return Number(x) - Number(y);
  return x < y ? -1 : x > y ? 1 : 0;
};

/** Ledger order: timestamp DESC, then id DESC. */
export const compareTransactions = (a: TransactionResponse, b: TransactionResponse): number =>
  timeOf(b.timestamp) - timeOf(a.timestamp) || compareIds(b.id, a.id);

export const encodeCursor = (tx: TransactionResponse): string => `${tx.timestamp}|${tx.id}`;

export const decodeCursor = (cursor: string): { timestamp: string; id: string } => {
  const split = cursor.indexOf('|');
  return split < 0
    ? { timestamp: cursor, id: '' }
    : { timestamp: cursor.slice(0, split), id: cursor.slice(split + 1) };
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A bare `YYYY-MM-DD` covers the whole local day. */
export const dateBound = (value: string, edge: 'from' | 'to'): number => {
  if (!DATE_ONLY.test(value)) return new Date(value).getTime();
  return new Date(`${value}T${edge === 'from' ? '00:00:00.000' : '23:59:59.999'}`).getTime();
};

export function filterTransactions(rows: TransactionResponse[], query: TransactionPageQuery = {}): TransactionResponse[] {
  const { category, type, dateFrom, dateTo } = query;
  const needle = query.q?.trim().toLowerCase();
  const from = dateFrom ? dateBound(dateFrom, 'from') : NaN;
  const to = dateTo ? dateBound(dateTo, 'to') : NaN;

  return rows.filter((tx) => {
    if (category && tx.category !== category) return false;
    if (type && tx.type !== type) return false;
    if (!Number.isNaN(from) && timeOf(tx.timestamp) < from) return false;
    if (!Number.isNaN(to) && timeOf(tx.timestamp) > to) return false;
    if (!needle) return true;
    return [tx.description, tx.category, tx.senderAccountNumber, tx.recipientAccountNumber].some((field) =>
      field?.toLowerCase().includes(needle)
    );
  });
}

export function paginateTransactions(rows: TransactionResponse[], query: TransactionPageQuery = {}): TransactionPage {
  const matches = filterTransactions(rows, query).sort(compareTransactions);
  const { cursor, limit } = query;

  let remaining = matches;
  if (cursor) {
    // Compare positions rather than look the row up, so an undone cursor row does not restart the list
    const after = decodeCursor(cursor) as TransactionResponse;
    remaining = matches.filter((tx) => compareTransactions(after, tx) < 0);
  }

  const items = limit && limit > 0 ? remaining.slice(0, limit) : remaining;
  const hasMore = items.length < remaining.length;

  return {
    items,
    nextCursor: hasMore ? encodeCursor(items[items.length - 1]) : null,
    totalCount: matches.length,
    hasMore,
  };
}

/** Analytics computed on the client from a ledger. */
export function analyticsRepoFrom(getBundle: () => Promise<DashboardAnalyticsBundle>): IAnalyticsRepo {
  return {
    getDashboardStats: async () => (await getBundle()).stats,
    getDashboardChart: async () => (await getBundle()).chart,
    getDashboardBundle: getBundle,
  };
}

export const computeBundle = (
  rows: AnalyticsTransactionInput[],
  accountNumber?: string | null
): DashboardAnalyticsBundle => computeAnalyticsFromTransactions(rows, accountNumber);

export const getBudgetMonthlyLimit = (): number => {
  const parsed = Number(localStorage.getItem(BUDGET_KEY));
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 10_000_000 ? parsed : DEFAULT_MONTHLY_BUDGET;
};

export const setBudgetMonthlyLimit = (limit: number): void => {
  const safe = Number.isFinite(limit) && limit > 0 ? limit : DEFAULT_MONTHLY_BUDGET;
  localStorage.setItem(BUDGET_KEY, String(safe));
};

export const isCardFrozenStorage = (): boolean => localStorage.getItem(CARD_FROZEN_KEY) === 'true';

export const setCardFrozenStorage = (frozen: boolean): void => {
  localStorage.setItem(CARD_FROZEN_KEY, String(frozen));
};

export const syncPrimaryCardFrozenStorage = (status: CardStatus): void => {
  if (typeof window !== 'undefined') {
    localStorage.setItem(CARD_FROZEN_KEY, String(status === 'FROZEN'));
  }
};

export const toCategoryBudget = (b: LocalBudget): CategoryBudget => ({
  id: b.id,
  category: b.category,
  monthlyLimit: Number(b.monthlyLimit),
  monthYear: b.monthYear,
  rollover: Boolean(b.rollover),
});

export function createDexieBudgetRepo(
  getOwnerId: () => string,
  beforeAccess?: () => Promise<void>
): IBudgetRepo {
  return {
    getMonthlyLimit: getBudgetMonthlyLimit,
    setMonthlyLimit: setBudgetMonthlyLimit,
    list: async (monthYear?: string) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const rows = monthYear
        ? await db.budgets.where('[ownerId+monthYear]').equals([ownerId, monthYear]).toArray()
        : await db.budgets.where('ownerId').equals(ownerId).toArray();
      return rows.sort((a, b) => a.category.localeCompare(b.category)).map(toCategoryBudget);
    },
    upsert: async (req: UpsertBudgetRequest) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      assertValidAmount(req.monthlyLimit, getActiveCurrency());
      const category = req.category.trim().toUpperCase();
      const monthYear = req.monthYear.trim();
      if (!category) throw new Error('Catégorie requise.');
      if (!monthYear) throw new Error('Mois requis.');

      const existing = (await db.budgets.where('ownerId').equals(ownerId).toArray()).find(
        (b) => b.category === category && b.monthYear === monthYear
      );
      const id = existing?.id || `budget_${ownerId}_${monthYear}_${category}`;
      const row: LocalBudget = {
        id,
        ownerId,
        category,
        monthlyLimit: req.monthlyLimit,
        monthYear,
        rollover: Boolean(req.rollover),
        updatedAt: new Date().toISOString(),
      };
      await db.budgets.put(row);
      return toCategoryBudget(row);
    },
    remove: async (id: string) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const existing = await db.budgets.get(id);
      if (existing && existing.ownerId === ownerId) {
        await db.budgets.delete(id);
      }
    },
  };
}

export const toCardModel = (c: LocalCard): CardModel => ({
  id: c.id,
  walletId: c.walletId ?? null,
  label: c.label,
  maskedPan: c.maskedPan,
  last4: c.last4,
  expiry: c.expiry,
  status: c.status,
  dailyLimit: Number(c.dailyLimit),
  monthlyLimit: Number(c.monthlyLimit),
  onlineEnabled: Boolean(c.onlineEnabled),
  contactlessEnabled: Boolean(c.contactlessEnabled),
});

export function createDexieCardRepo(
  getOwnerId: () => string,
  getDefaultWalletId: () => string | null | undefined,
  beforeAccess?: () => Promise<void>
): ICardRepo {
  return {
    isFrozen: isCardFrozenStorage,
    setFrozen: (frozen: boolean) => {
      setCardFrozenStorage(frozen);
      const ownerId = getOwnerId();
      void db.cards
        .where('ownerId')
        .equals(ownerId)
        .toArray()
        .then((cards) => {
          const primary = cards.find((c) => c.status !== 'CANCELLED') ?? cards[0];
          if (primary) {
            return db.cards.update(primary.id, {
              status: frozen ? 'FROZEN' : 'ACTIVE',
              updatedAt: new Date().toISOString(),
            });
          }
          return undefined;
        })
        .catch(() => {});
    },
    list: async () => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const rows = await db.cards.where('ownerId').equals(ownerId).toArray();
      return rows.map(toCardModel);
    },
    create: async (req: CreateCardRequest) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const label = req.label.trim();
      if (label.length < 2) throw new Error('Le nom de la carte doit contenir au moins 2 caractères.');
      const dailyLimit = req.dailyLimit ?? 500;
      const monthlyLimit = req.monthlyLimit ?? 2000;
      assertValidAmount(dailyLimit, getActiveCurrency());
      assertValidAmount(monthlyLimit, getActiveCurrency());
      if (monthlyLimit < dailyLimit) {
        throw new Error('Le plafond mensuel doit être supérieur ou égal au plafond journalier.');
      }

      const last4 = String(Math.floor(1000 + Math.random() * 9000));
      const id = `card_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const row: LocalCard = {
        id,
        ownerId,
        walletId: req.walletId ?? getDefaultWalletId() ?? null,
        label,
        maskedPan: `4532 •••• •••• ${last4}`,
        last4,
        expiry: '05/29',
        status: 'ACTIVE',
        dailyLimit,
        monthlyLimit,
        onlineEnabled: req.onlineEnabled ?? true,
        contactlessEnabled: req.contactlessEnabled ?? true,
        updatedAt: new Date().toISOString(),
      };
      await db.cards.put(row);
      return toCardModel(row);
    },
    update: async (id: string, patch: UpdateCardRequest) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const cards = await db.cards.where('ownerId').equals(ownerId).toArray();
      const existing = cards.find((c) => c.id === id);
      if (!existing) throw new Error('Carte introuvable.');

      const nextDaily = patch.dailyLimit ?? existing.dailyLimit;
      const nextMonthly = patch.monthlyLimit ?? existing.monthlyLimit;
      assertValidAmount(nextDaily, getActiveCurrency());
      assertValidAmount(nextMonthly, getActiveCurrency());
      if (nextMonthly < nextDaily) {
        throw new Error('Le plafond mensuel doit être supérieur ou égal au plafond journalier.');
      }

      const updated: LocalCard = {
        ...existing,
        ...(patch.label !== undefined ? { label: patch.label.trim() } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.dailyLimit !== undefined ? { dailyLimit: patch.dailyLimit } : {}),
        ...(patch.monthlyLimit !== undefined ? { monthlyLimit: patch.monthlyLimit } : {}),
        ...(patch.onlineEnabled !== undefined ? { onlineEnabled: patch.onlineEnabled } : {}),
        ...(patch.contactlessEnabled !== undefined ? { contactlessEnabled: patch.contactlessEnabled } : {}),
        updatedAt: new Date().toISOString(),
      };
      await db.cards.put(updated);

      const primary = cards.find((c) => c.status !== 'CANCELLED') ?? cards[0];
      if (patch.status !== undefined && primary?.id === existing.id) {
        syncPrimaryCardFrozenStorage(updated.status);
      }
      return toCardModel(updated);
    },
  };
}

export const toWalletModel = (w: LocalWallet): Wallet => ({
  id: w.id,
  accountNumber: w.id,
  balance: Number(w.balance),
  currency: w.currency,
  active: true,
  label: w.label,
  walletType: w.walletType,
  isPrimary: w.isPrimary,
});

export function createDexieWalletRepo(
  getOwnerId: () => string,
  getCurrentAccountNumber: () => Promise<string | null>,
  beforeAccess?: () => Promise<void>
): IWalletRepo {
  return {
    getCurrentAccountNumber,
    listWallets: async () => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const rows = await db.wallet.where('ownerId').equals(ownerId).toArray();
      return rows
        .sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0))
        .map(toWalletModel);
    },
    createWallet: async (req: CreateWalletRequest) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const label = req.label.trim();
      if (label.length < 2) throw new Error('Le libellé du portefeuille doit contenir au moins 2 caractères.');
      const currency = (req.currency || 'TND').trim().toUpperCase();
      const initialBalance = req.initialBalance ?? 0;
      if (!Number.isFinite(initialBalance) || initialBalance < 0) {
        throw new Error('Solde initial invalide.');
      }
      if (initialBalance > 0) {
        assertValidAmount(initialBalance, currency);
      }

      const id = `SW-${req.walletType.slice(0, 3)}-${Math.floor(1000 + Math.random() * 9000)}`;
      const row: LocalWallet = {
        id,
        ownerId,
        balance: initialBalance,
        currency,
        label,
        walletType: req.walletType,
        isPrimary: false,
        updatedAt: new Date().toISOString(),
      };
      await db.wallet.put(row);
      return toWalletModel(row);
    },
    transferBetweenWallets: async (req: InterWalletTransferRequest) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const fromId = String(req.fromWalletId);
      const toId = String(req.toWalletId);
      if (fromId === toId) {
        throw new Error('Les portefeuilles source et destination doivent être différents.');
      }

      const nowIso = new Date().toISOString();
      const clientUuid = makeClientUuid();
      let createdTx!: LocalTransaction;

      await db.transaction('rw', db.wallet, db.transactions, async () => {
        const fromWallet = await db.wallet.get(fromId);
        const toWallet = await db.wallet.get(toId);
        if (!fromWallet || fromWallet.ownerId !== ownerId || !toWallet || toWallet.ownerId !== ownerId) {
          throw new Error('Portefeuille introuvable.');
        }

        assertValidAmount(req.amount, fromWallet.currency);
        if (fromWallet.balance < req.amount) {
          throw new Error('Solde insuffisant pour effectuer ce transfert.');
        }

        const fromDecimals = getCurrencyDecimals(fromWallet.currency);
        const toDecimals = getCurrencyDecimals(toWallet.currency);
        const creditAmount = convertMoney(req.amount, fromWallet.currency, toWallet.currency);
        const newFromBalance = subMoney(fromWallet.balance, req.amount, fromDecimals);
        const newToBalance = addMoney(toWallet.balance, creditAmount, toDecimals);

        await db.wallet.put({ ...fromWallet, balance: newFromBalance, updatedAt: nowIso });
        await db.wallet.put({ ...toWallet, balance: newToBalance, updatedAt: nowIso });

        if (ownerId === 'demo' && typeof window !== 'undefined') {
          if (fromWallet.isPrimary) localStorage.setItem('sw_demo_balance', newFromBalance.toFixed(fromDecimals));
          if (toWallet.isPrimary) localStorage.setItem('sw_demo_balance', newToBalance.toFixed(toDecimals));
        }

        const fxSuffix =
          fromWallet.currency !== toWallet.currency ? ` (${creditAmount} ${toWallet.currency})` : '';
        createdTx = {
          ownerId,
          clientUuid,
          remoteId: clientUuid,
          amount: req.amount,
          type: 'DEBIT',
          category: 'AUTRE',
          description:
            req.description?.trim() ||
            `Transfert ${fromWallet.label || fromWallet.id} → ${toWallet.label || toWallet.id}${fxSuffix}`,
          timestamp: nowIso,
          localCreatedAt: nowIso,
          paymentMethod: 'Virement',
          senderAccountNumber: fromWallet.id,
          recipientAccountNumber: toWallet.id,
          walletId: fromWallet.id,
          syncStatus: 'synced',
        };
        const insertedId = await db.transactions.add(createdTx);
        createdTx.id = insertedId;
      });

      return toTransactionResponse(createdTx);
    },
  };
}

export const budgetRepo: IBudgetRepo = createDexieBudgetRepo(() => 'anon');

export const cardRepo: ICardRepo = createDexieCardRepo(() => 'anon', () => null);

export const createContactRepo = (getAccountNumber: () => string | undefined): IContactRepo => ({
  listRecentFromHistory: (history) => extractQuickContacts(history, getAccountNumber()),
});

/* ---------------------------------------------------------- Stage 3B Dexie */

const normalizeAcc = (v?: string | null) => (v ?? '').replace(/\s+/g, '').toUpperCase();
const normalizeHandle = (v?: string | null) => (v ?? '').trim().toLowerCase().replace(/^@/, '');

async function resolvePrimaryLocalWallet(ownerId: string, accountHint?: string | null): Promise<LocalWallet | undefined> {
  if (accountHint) {
    const direct = await db.wallet.get(accountHint);
    if (direct && direct.ownerId === ownerId) return direct;
  }
  const rows = await db.wallet.where('ownerId').equals(ownerId).toArray();
  return rows.find((w) => w.isPrimary) ?? rows[0];
}

export const toBeneficiaryModel = (b: LocalBeneficiary): Beneficiary => ({
  id: b.id,
  name: b.name,
  accountNumber: b.accountNumber,
  handle: b.handle ?? null,
  phone: b.phone ?? null,
  email: b.email ?? null,
  bankLabel: b.bankLabel ?? null,
  favorite: Boolean(b.favorite),
  createdAt: b.createdAt,
});

export function createDexieBeneficiaryRepo(
  getOwnerId: () => string,
  beforeAccess?: () => Promise<void>
): IBeneficiaryRepo {
  return {
    list: async () => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const rows = await db.beneficiaries.where('ownerId').equals(ownerId).toArray();
      return rows
        .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || a.name.localeCompare(b.name))
        .map(toBeneficiaryModel);
    },
    create: async (req: CreateBeneficiaryRequest) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const name = req.name.trim();
      const accountNumber = req.accountNumber.trim();
      if (name.length < 2) throw new Error('Le nom du bénéficiaire doit contenir au moins 2 caractères.');
      if (accountNumber.length < 4) throw new Error('Le numéro de compte est invalide.');

      const nowIso = new Date().toISOString();
      const handleRaw = req.handle?.trim();
      const handle = handleRaw ? (handleRaw.startsWith('@') ? handleRaw : `@${handleRaw}`) : null;
      const row: LocalBeneficiary = {
        id: `ben_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        ownerId,
        name,
        accountNumber,
        handle,
        phone: req.phone?.trim() || null,
        email: req.email?.trim() || null,
        bankLabel: req.bankLabel?.trim() || null,
        favorite: Boolean(req.favorite),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.beneficiaries.put(row);
      return toBeneficiaryModel(row);
    },
    remove: async (id: string) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const existing = await db.beneficiaries.get(id);
      if (existing && existing.ownerId === ownerId) {
        await db.beneficiaries.delete(id);
      }
    },
    toggleFavorite: async (id: string) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const existing = await db.beneficiaries.get(id);
      if (!existing || existing.ownerId !== ownerId) {
        throw new Error('Bénéficiaire introuvable.');
      }
      const updated: LocalBeneficiary = {
        ...existing,
        favorite: !existing.favorite,
        updatedAt: new Date().toISOString(),
      };
      await db.beneficiaries.put(updated);
      return toBeneficiaryModel(updated);
    },
    lookupRecipient: async (identifier: string): Promise<RecipientLookupResult | null> => {
      await beforeAccess?.();
      const trimmed = identifier.trim();
      if (!trimmed) return null;

      const ownerId = getOwnerId();
      const normAcc = normalizeAcc(trimmed);
      const normHandle = normalizeHandle(trimmed);
      const lower = trimmed.toLowerCase();

      const saved = await db.beneficiaries.where('ownerId').equals(ownerId).toArray();
      const benMatch = saved.find(
        (b) =>
          normalizeAcc(b.accountNumber) === normAcc ||
          (normHandle && normalizeHandle(b.handle) === normHandle) ||
          (b.email && b.email.toLowerCase() === lower) ||
          (b.phone && b.phone.replace(/\s+/g, '') === trimmed.replace(/\s+/g, ''))
      );
      if (benMatch) {
        return {
          accountNumber: benMatch.accountNumber,
          displayName: benMatch.name,
          handle: benMatch.handle ?? null,
          email: benMatch.email ?? null,
          phone: benMatch.phone ?? null,
          source: 'beneficiary',
        };
      }

      const dirMatch = DEMO_DIRECTORY_HANDLES.find(
        (d) =>
          normalizeAcc(d.accountNumber) === normAcc ||
          normalizeHandle(d.handle) === normHandle ||
          d.email.toLowerCase() === lower ||
          d.phone.replace(/\s+/g, '') === trimmed.replace(/\s+/g, '')
      );
      if (dirMatch) {
        return {
          accountNumber: dirMatch.accountNumber,
          displayName: dirMatch.displayName,
          handle: dirMatch.handle,
          email: dirMatch.email,
          phone: dirMatch.phone,
          source: 'directory',
        };
      }

      const wallets = await db.wallet.toArray();
      const walletMatch = wallets.find((w) => normalizeAcc(w.id) === normAcc);
      if (walletMatch) {
        return {
          accountNumber: walletMatch.id,
          displayName: walletMatch.label || walletMatch.id,
          source: 'wallet',
        };
      }

      if (/^SW-[A-Z0-9][A-Z0-9\s-]{2,}$/i.test(trimmed)) {
        const formatted = trimmed.replace(/\s+/g, ' ').toUpperCase();
        return {
          accountNumber: formatted,
          displayName: formatted,
          source: 'manual',
        };
      }

      return null;
    },
  };
}

export const toMoneyRequestModel = (r: LocalMoneyRequest): MoneyRequest => ({
  id: r.id,
  direction: r.direction,
  counterpartyAccountNumber: r.counterpartyAccountNumber,
  counterpartyName: r.counterpartyName,
  amount: Number(r.amount),
  currency: r.currency,
  note: r.note ?? null,
  status: r.status,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

export function createDexieMoneyRequestRepo(
  getOwnerId: () => string,
  getAccountNumber: () => Promise<string | null>,
  beforeAccess?: () => Promise<void>
): IMoneyRequestRepo {
  return {
    list: async () => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const rows = await db.money_requests.where('ownerId').equals(ownerId).toArray();
      return rows
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map(toMoneyRequestModel);
    },
    create: async (req: CreateMoneyRequest) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const counterpartyAccountNumber = req.counterpartyAccountNumber.trim();
      if (counterpartyAccountNumber.length < 4) {
        throw new Error('Compte du destinataire invalide.');
      }
      const currency = (req.currency || getActiveCurrency()).toUpperCase();
      assertValidAmount(req.amount, currency);

      const nowIso = new Date().toISOString();
      const row: LocalMoneyRequest = {
        id: `mreq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        ownerId,
        direction: 'OUTGOING',
        counterpartyAccountNumber,
        counterpartyName: req.counterpartyName?.trim() || counterpartyAccountNumber,
        amount: req.amount,
        currency,
        note: req.note?.trim() || null,
        status: 'PENDING',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.money_requests.put(row);
      return toMoneyRequestModel(row);
    },
    respond: async (id: string, action: 'PAY' | 'DECLINE' | 'CANCEL') => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const accountHint = await getAccountNumber();
      const nowIso = new Date().toISOString();
      let updated!: LocalMoneyRequest;

      await db.transaction('rw', db.money_requests, db.wallet, db.transactions, async () => {
        const existing = await db.money_requests.get(id);
        if (!existing || existing.ownerId !== ownerId) {
          throw new Error("Demande d'argent introuvable.");
        }
        if (existing.status !== 'PENDING') {
          throw new Error('Cette demande a déjà été traitée.');
        }

        if (action === 'PAY') {
          const wallet = await resolvePrimaryLocalWallet(ownerId, accountHint);
          const isIncoming = existing.direction === 'INCOMING';
          if (wallet) {
            const decimals = getCurrencyDecimals(wallet.currency || existing.currency);
            if (isIncoming && wallet.balance < existing.amount) {
              throw new Error('Solde insuffisant pour payer cette demande.');
            }
            const nextBalance = isIncoming
              ? subMoney(wallet.balance, existing.amount, decimals)
              : addMoney(wallet.balance, existing.amount, decimals);

            await db.wallet.put({ ...wallet, balance: nextBalance, updatedAt: nowIso });
            if (ownerId === 'demo' && typeof window !== 'undefined' && wallet.isPrimary) {
              localStorage.setItem('sw_demo_balance', nextBalance.toFixed(decimals));
            }

            const clientUuid = makeClientUuid();
            await db.transactions.add({
              ownerId,
              clientUuid,
              remoteId: clientUuid,
              amount: existing.amount,
              type: isIncoming ? 'DEBIT' : 'CREDIT',
              category: isIncoming ? 'AUTRE' : 'REVENUS',
              description: isIncoming
                ? `Paiement demande à ${existing.counterpartyName}`
                : `Demande réglée par ${existing.counterpartyName}`,
              timestamp: nowIso,
              localCreatedAt: nowIso,
              paymentMethod: 'Virement',
              senderAccountNumber: isIncoming ? wallet.id : existing.counterpartyAccountNumber,
              recipientAccountNumber: isIncoming ? existing.counterpartyAccountNumber : wallet.id,
              walletId: wallet.id,
              syncStatus: 'synced',
            });
          }
          updated = { ...existing, status: 'PAID', updatedAt: nowIso };
        } else {
          updated = {
            ...existing,
            status: action === 'DECLINE' ? 'DECLINED' : 'CANCELLED',
            updatedAt: nowIso,
          };
        }

        await db.money_requests.put(updated);
      });

      return toMoneyRequestModel(updated);
    },
  };
}

export const toSavingsGoalModel = (g: LocalSavingsGoal): SavingsGoal => ({
  id: g.id,
  name: g.name,
  targetAmount: Number(g.targetAmount),
  currentAmount: Number(g.currentAmount),
  currency: g.currency,
  targetDate: g.targetDate ?? null,
  icon: g.icon ?? null,
  color: g.color ?? null,
  walletId: g.walletId ?? null,
  roundUpEnabled: Boolean(g.roundUpEnabled),
  createdAt: g.createdAt,
  updatedAt: g.updatedAt,
});

export function createDexieSavingsGoalRepo(
  getOwnerId: () => string,
  getAccountNumber: () => Promise<string | null>,
  beforeAccess?: () => Promise<void>
): ISavingsGoalRepo {
  return {
    list: async () => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const rows = await db.savings_goals.where('ownerId').equals(ownerId).toArray();
      return rows
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        .map(toSavingsGoalModel);
    },
    create: async (req: CreateSavingsGoalRequest) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const name = req.name.trim();
      if (name.length < 2) throw new Error("Le nom de l'objectif doit contenir au moins 2 caractères.");
      const currency = (req.currency || getActiveCurrency()).toUpperCase();
      assertValidAmount(req.targetAmount, currency);

      const initialAmount = req.initialAmount ?? 0;
      if (!Number.isFinite(initialAmount) || initialAmount < 0) {
        throw new Error('Montant initial invalide.');
      }
      if (initialAmount > 0) {
        assertValidAmount(initialAmount, currency);
      }

      const nowIso = new Date().toISOString();
      const accountHint = await getAccountNumber();
      const row: LocalSavingsGoal = {
        id: `goal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        ownerId,
        name,
        targetAmount: req.targetAmount,
        currentAmount: initialAmount,
        currency,
        targetDate: req.targetDate?.trim() || null,
        icon: req.icon?.trim() || null,
        color: req.color?.trim() || null,
        walletId: accountHint ?? null,
        roundUpEnabled: Boolean(req.roundUpEnabled),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.savings_goals.put(row);
      return toSavingsGoalModel(row);
    },
    fund: async (id: string, amount: number) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const accountHint = await getAccountNumber();
      const nowIso = new Date().toISOString();
      let updated!: LocalSavingsGoal;

      await db.transaction('rw', db.savings_goals, db.wallet, db.transactions, async () => {
        const goal = await db.savings_goals.get(id);
        if (!goal || goal.ownerId !== ownerId) {
          throw new Error("Objectif d'épargne introuvable.");
        }
        assertValidAmount(amount, goal.currency);

        const wallet = await resolvePrimaryLocalWallet(ownerId, accountHint);
        if (wallet) {
          const walletDecimals = getCurrencyDecimals(wallet.currency || goal.currency);
          if (wallet.balance < amount) {
            throw new Error('Solde insuffisant pour alimenter cet objectif.');
          }
          const nextWalletBalance = subMoney(wallet.balance, amount, walletDecimals);
          await db.wallet.put({ ...wallet, balance: nextWalletBalance, updatedAt: nowIso });
          if (ownerId === 'demo' && typeof window !== 'undefined' && wallet.isPrimary) {
            localStorage.setItem('sw_demo_balance', nextWalletBalance.toFixed(walletDecimals));
          }

          const clientUuid = makeClientUuid();
          await db.transactions.add({
            ownerId,
            clientUuid,
            remoteId: clientUuid,
            amount,
            type: 'DEBIT',
            category: 'AUTRE',
            description: `Épargne → ${goal.name}`,
            timestamp: nowIso,
            localCreatedAt: nowIso,
            paymentMethod: 'Virement',
            senderAccountNumber: wallet.id,
            recipientAccountNumber: goal.id,
            walletId: wallet.id,
            syncStatus: 'synced',
          });
        }

        const goalDecimals = getCurrencyDecimals(goal.currency);
        updated = {
          ...goal,
          currentAmount: addMoney(goal.currentAmount, amount, goalDecimals),
          updatedAt: nowIso,
        };
        await db.savings_goals.put(updated);
      });

      return toSavingsGoalModel(updated);
    },
    withdraw: async (id: string, amount: number) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const accountHint = await getAccountNumber();
      const nowIso = new Date().toISOString();
      let updated!: LocalSavingsGoal;

      await db.transaction('rw', db.savings_goals, db.wallet, db.transactions, async () => {
        const goal = await db.savings_goals.get(id);
        if (!goal || goal.ownerId !== ownerId) {
          throw new Error("Objectif d'épargne introuvable.");
        }
        assertValidAmount(amount, goal.currency);

        const goalDecimals = getCurrencyDecimals(goal.currency);
        if (toMinorUnits(goal.currentAmount, goalDecimals) < toMinorUnits(amount, goalDecimals)) {
          throw new Error("Solde de l'objectif insuffisant.");
        }

        const wallet = await resolvePrimaryLocalWallet(ownerId, accountHint);
        if (wallet) {
          const walletDecimals = getCurrencyDecimals(wallet.currency || goal.currency);
          const nextWalletBalance = addMoney(wallet.balance, amount, walletDecimals);
          await db.wallet.put({ ...wallet, balance: nextWalletBalance, updatedAt: nowIso });
          if (ownerId === 'demo' && typeof window !== 'undefined' && wallet.isPrimary) {
            localStorage.setItem('sw_demo_balance', nextWalletBalance.toFixed(walletDecimals));
          }

          const clientUuid = makeClientUuid();
          await db.transactions.add({
            ownerId,
            clientUuid,
            remoteId: clientUuid,
            amount,
            type: 'CREDIT',
            category: 'REVENUS',
            description: `Retrait épargne ← ${goal.name}`,
            timestamp: nowIso,
            localCreatedAt: nowIso,
            paymentMethod: 'Virement',
            senderAccountNumber: goal.id,
            recipientAccountNumber: wallet.id,
            walletId: wallet.id,
            syncStatus: 'synced',
          });
        }

        updated = {
          ...goal,
          currentAmount: subMoney(goal.currentAmount, amount, goalDecimals),
          updatedAt: nowIso,
        };
        await db.savings_goals.put(updated);
      });

      return toSavingsGoalModel(updated);
    },
    remove: async (id: string) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const existing = await db.savings_goals.get(id);
      if (existing && existing.ownerId === ownerId) {
        await db.savings_goals.delete(id);
      }
    },
  };
}

export const toRecurringBillModel = (b: LocalRecurringBill): RecurringBill => ({
  id: b.id,
  title: b.title,
  provider: b.provider ?? null,
  amount: Number(b.amount),
  currency: b.currency,
  category: b.category as TransactionCategory,
  type: b.type,
  cadence: b.cadence,
  nextDueDate: b.nextDueDate,
  autoPay: Boolean(b.autoPay),
  active: Boolean(b.active),
  createdAt: b.createdAt,
  updatedAt: b.updatedAt,
});

export function createDexieRecurringBillRepo(
  getOwnerId: () => string,
  beforeAccess?: () => Promise<void>
): IRecurringBillRepo {
  return {
    list: async () => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const rows = await db.recurring_bills.where('ownerId').equals(ownerId).toArray();
      return rows.sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate)).map(toRecurringBillModel);
    },
    create: async (req: CreateRecurringBillRequest) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const title = req.title.trim();
      if (title.length < 2) throw new Error('Le libellé de la facture doit contenir au moins 2 caractères.');
      const currency = (req.currency || getActiveCurrency()).toUpperCase();
      assertValidAmount(req.amount, currency);

      const nowIso = new Date().toISOString();
      const row: LocalRecurringBill = {
        id: `bill_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        ownerId,
        title,
        provider: req.provider?.trim() || null,
        amount: req.amount,
        currency,
        category: req.category.trim().toUpperCase() || 'FACTURES',
        type: req.type ?? 'DEBIT',
        cadence: req.cadence,
        nextDueDate: req.nextDueDate.trim(),
        autoPay: Boolean(req.autoPay),
        active: req.active ?? true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.recurring_bills.put(row);
      return toRecurringBillModel(row);
    },
    toggleActive: async (id: string, active: boolean) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const existing = await db.recurring_bills.get(id);
      if (!existing || existing.ownerId !== ownerId) {
        throw new Error('Échéance récurrente introuvable.');
      }
      const updated: LocalRecurringBill = {
        ...existing,
        active,
        updatedAt: new Date().toISOString(),
      };
      await db.recurring_bills.put(updated);
      return toRecurringBillModel(updated);
    },
    remove: async (id: string) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const existing = await db.recurring_bills.get(id);
      if (existing && existing.ownerId === ownerId) {
        await db.recurring_bills.delete(id);
      }
    },
  };
}

export const toCategorizationRuleModel = (r: LocalCategorizationRule): CategorizationRule => ({
  id: r.id,
  pattern: r.pattern,
  category: r.category as TransactionCategory,
  priority: Number(r.priority),
  enabled: Boolean(r.enabled),
  createdAt: r.createdAt,
});

export function createDexieRuleRepo(
  getOwnerId: () => string,
  beforeAccess?: () => Promise<void>
): ICategorizationRuleRepo {
  return {
    list: async () => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const rows = await db.categorization_rules.where('ownerId').equals(ownerId).toArray();
      return rows.sort((a, b) => a.priority - b.priority).map(toCategorizationRuleModel);
    },
    create: async (req: CreateCategorizationRuleRequest) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const pattern = req.pattern.trim();
      const category = req.category.trim().toUpperCase();
      if (pattern.length < 2) throw new Error('Le motif doit contenir au moins 2 caractères.');
      if (!category) throw new Error('Catégorie requise.');

      const nowIso = new Date().toISOString();
      const row: LocalCategorizationRule = {
        id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        ownerId,
        pattern,
        category,
        priority: req.priority ?? 10,
        enabled: req.enabled ?? true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await db.categorization_rules.put(row);
      return toCategorizationRuleModel(row);
    },
    toggleEnabled: async (id: string, enabled: boolean) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const existing = await db.categorization_rules.get(id);
      if (!existing || existing.ownerId !== ownerId) {
        throw new Error('Règle introuvable.');
      }
      const updated: LocalCategorizationRule = {
        ...existing,
        enabled,
        updatedAt: new Date().toISOString(),
      };
      await db.categorization_rules.put(updated);
      return toCategorizationRuleModel(updated);
    },
    remove: async (id: string) => {
      await beforeAccess?.();
      const ownerId = getOwnerId();
      const existing = await db.categorization_rules.get(id);
      if (existing && existing.ownerId === ownerId) {
        await db.categorization_rules.delete(id);
      }
    },
  };
}
