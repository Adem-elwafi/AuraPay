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
  DisplayTransaction,
  InterWalletTransferRequest,
  MoneyRequest,
  MoneyRequestDirection,
  MoneyRequestStatus,
  RecipientLookupResult,
  RecurringBill,
  RecurringCadence,
  SavingsGoal,
  TransactionCategory,
  TransactionResponse,
  TransactionSplit,
  TransactionType,
  UpdateCardRequest,
  UpdateTransactionRequest,
  UpsertBudgetRequest,
  Wallet,
  WalletType,
} from '../../../api/types';
import { db, type LocalTransaction, type SyncQueueItem } from '../../../lib/db';
import { addMoney, getCurrencyDecimals, subMoney } from '../../../lib/money';
import { supabase } from '../../../lib/supabase';
import { syncEngine } from '../../../services/syncEngine';
import type {
  DashboardAnalyticsBundle,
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
  TransactionPageQuery,
} from '../types';
import {
  analyticsRepoFrom,
  assertValidAmount,
  compareTransactions,
  computeBundle,
  createContactRepo,
  createDexieBeneficiaryRepo,
  createDexieBudgetRepo,
  createDexieCardRepo,
  createDexieMoneyRequestRepo,
  createDexieRecurringBillRepo,
  createDexieRuleRepo,
  createDexieSavingsGoalRepo,
  createDexieWalletRepo,
  dateBound,
  decodeCursor,
  encodeCursor,
  filterTransactions,
  getActiveCurrency,
  getBudgetMonthlyLimit,
  isCardFrozenStorage,
  makeClientUuid,
  setBudgetMonthlyLimit,
  setCardFrozenStorage,
  syncPrimaryCardFrozenStorage,
  toTransactionResponse,
  updateDexieTransaction,
  validateTransactionSplits,
} from './shared';
import {
  springAnalytics,
  springBeneficiaries,
  springBudgets,
  springCards,
  springMoneyRequests,
  springRecurringBills,
  springRules,
  springSavingsGoals,
  springTransactions,
  createSpringWalletRepo,
} from './spring.adapter';

type Row = Record<string, unknown>;

/** The signed-in Supabase user, or null: callers then fall back to the Spring API. */
const sessionUserId = async (): Promise<string | null> => {
  if (!supabase) return null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user?.id ?? null;
};

const ownerOf = (userId: string) => `cloud:${userId}`;
const isOffline = () => !syncEngine.getSnapshot().isOnline;

/** True when the request never got an answer, as opposed to the server refusing it. */
const isNetworkError = (error: { message?: string; code?: string } | null): boolean =>
  Boolean(error && !error.code && /fetch|network|load failed|timed? ?out|abort/i.test(error.message ?? ''));

const toResponse = (row: Row): TransactionResponse => {
  const notes = row.notes as string | null | undefined;
  const tags = Array.isArray(row.tags) ? (row.tags as string[]) : undefined;
  const splits = Array.isArray(row.splits) ? (row.splits as TransactionSplit[]) : undefined;
  const receiptUrl = (row.receipt_url ?? row.receiptUrl) as string | null | undefined;
  const walletId = (row.wallet_id ?? row.walletId) as string | number | null | undefined;

  return {
    id: row.id as string,
    amount: Number(row.amount),
    timestamp: (row.timestamp || row.created_at) as string,
    type: row.type as TransactionType,
    category: (row.category as TransactionCategory) || null,
    description: (row.description as string | null) ?? null,
    senderAccountNumber: (row.sender_account_number as string | null) ?? null,
    recipientAccountNumber: (row.recipient_account_number as string | null) ?? null,
    ...(notes !== undefined ? { notes } : {}),
    ...(tags !== undefined ? { tags } : {}),
    ...(splits !== undefined ? { splits } : {}),
    ...(receiptUrl !== undefined ? { receiptUrl } : {}),
    ...(walletId !== undefined ? { walletId } : {}),
  };
};

const pendingQueue = async (userId: string): Promise<SyncQueueItem[]> => {
  const items = await db.sync_queue
    .where('ownerId')
    .equals(ownerOf(userId))
    .toArray()
    .catch(() => [] as SyncQueueItem[]);
  return items.filter((item) => item.entity === 'transaction' && item.action === 'CREATE');
};

const pendingTransactions = async (userId: string): Promise<DisplayTransaction[]> =>
  (await pendingQueue(userId)).map((item) => ({
    ...toTransactionResponse(item.payload as unknown as LocalTransaction),
    pendingSync: true,
  }));

const walletMirror = (userId: string) =>
  db.wallet
    .where('ownerId')
    .equals(ownerOf(userId))
    .first()
    .catch(() => undefined);

/**
 * Reads the cloud wallet and mirrors it in Dexie, net of the entries still queued,
 * so that offline writes can be checked against a balance.
 */
async function refreshWalletMirror(userId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase!
      .from('wallets')
      .select('account_number, balance, currency')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data?.account_number) return (await walletMirror(userId))?.id ?? null;

    if (data.balance !== undefined && data.balance !== null) {
      const currency = data.currency || 'TND';
      const decimals = getCurrencyDecimals(currency);
      let balance = Number(data.balance);
      for (const tx of await pendingTransactions(userId)) {
        balance = tx.type === 'CREDIT' ? addMoney(balance, tx.amount, decimals) : subMoney(balance, tx.amount, decimals);
      }
      await db.wallet.put({
        id: data.account_number,
        ownerId: ownerOf(userId),
        balance,
        currency,
        updatedAt: new Date().toISOString(),
      });
    }
    return data.account_number;
  } catch (e) {
    console.warn('Erreur lecture portefeuille Supabase:', e);
    return (await walletMirror(userId))?.id ?? null;
  }
}

/** Offline fallback: outbox item, ledger mirror and wallet mirror, committed together. */
async function queueOffline(
  userId: string,
  entry: {
    clientUuid: string;
    type: TransactionType;
    amount: number;
    category: TransactionCategory;
    description: string;
    timestamp: string;
    overdraftMessage?: string;
  }
): Promise<DisplayTransaction> {
  const { overdraftMessage, ...fields } = entry;
  const ownerId = ownerOf(userId);
  const createdAt = new Date().toISOString();

  const localTx = await db.transaction('rw', db.wallet, db.transactions, db.sync_queue, async () => {
    const wallet = await walletMirror(userId);
    // Without a mirrored balance, the RPC still rejects an overdraft at sync time
    if (wallet) {
      if (fields.type === 'DEBIT' && wallet.balance < fields.amount) {
        throw new Error(overdraftMessage);
      }
      const decimals = getCurrencyDecimals(wallet.currency);
      const balance =
        fields.type === 'CREDIT'
          ? addMoney(wallet.balance, fields.amount, decimals)
          : subMoney(wallet.balance, fields.amount, decimals);
      await db.wallet.put({ ...wallet, balance, updatedAt: createdAt });
    }

    const row: LocalTransaction = {
      ...fields,
      ownerId,
      localCreatedAt: createdAt,
      paymentMethod: 'Carte',
      senderAccountNumber: null,
      recipientAccountNumber: null,
      syncStatus: 'pending',
    };
    const localId = await db.transactions.add({ ...row });
    // Same id as the attempted RPC: a replay of a request that did land is a no-op
    await db.sync_queue.add({
      ownerId,
      clientUuid: fields.clientUuid,
      action: 'CREATE',
      entity: 'transaction',
      payload: { ...row, localId },
      createdAt,
      attempts: 0,
    });
    return row;
  });

  await syncEngine.refreshPendingCount();
  if (!isOffline()) syncEngine.scheduleSync(300);
  return { ...toTransactionResponse(localTx), pendingSync: true };
}

/** Expense or deposit through record_transaction_rpc, queued when the network is unavailable. */
async function record(
  userId: string,
  entry: {
    type: TransactionType;
    amount: number;
    category: TransactionCategory;
    description: string;
    timestamp?: string;
    failureMessage: string;
    overdraftMessage?: string;
  }
): Promise<TransactionResponse> {
  const { failureMessage, overdraftMessage, timestamp, ...fields } = entry;
  const nowIso = timestamp || new Date().toISOString();
  const clientUuid = makeClientUuid();
  assertValidAmount(fields.amount, (await walletMirror(userId))?.currency || 'TND');
  const queue = () => queueOffline(userId, { ...fields, clientUuid, timestamp: nowIso, overdraftMessage });

  if (isOffline()) return queue();

  const { data, error } = await supabase!.rpc('record_transaction_rpc', {
    p_id: clientUuid,
    p_type: fields.type,
    p_amount: fields.amount,
    p_category: fields.category,
    p_description: fields.description,
    p_payment_method: 'Carte',
    p_timestamp: nowIso,
  });

  if (error) {
    if (isNetworkError(error)) return queue();
    throw new Error(error.message || failureMessage);
  }
  await refreshWalletMirror(userId);

  const row = (data && typeof data === 'object' ? data : {}) as Row;
  const isCredit = fields.type === 'CREDIT';
  return {
    id: (row.id as string | number) || clientUuid,
    amount: Number(row.amount ?? fields.amount),
    timestamp: String(row.timestamp || nowIso),
    type: fields.type,
    category: isCredit ? fields.category : (row.category as TransactionCategory) || fields.category,
    description: String(row.description || fields.description),
    senderAccountNumber: isCredit ? null : ((row.sender_account_number as string | null) ?? null),
    recipientAccountNumber: isCredit ? ((row.recipient_account_number as string | null) ?? null) : null,
  };
}

/** Removes a queued entry and reverses its effect on the wallet mirror. */
async function discardQueued(userId: string, item: SyncQueueItem): Promise<void> {
  const tx = item.payload as unknown as LocalTransaction;
  await db.transaction('rw', db.wallet, db.transactions, db.sync_queue, async () => {
    const wallet = await walletMirror(userId);
    if (wallet) {
      const decimals = getCurrencyDecimals(wallet.currency);
      const balance =
        tx.type === 'DEBIT'
          ? addMoney(wallet.balance, tx.amount, decimals)
          : subMoney(wallet.balance, tx.amount, decimals);
      await db.wallet.put({ ...wallet, balance, updatedAt: new Date().toISOString() });
    }
    await db.transactions.where('clientUuid').equals(item.clientUuid).delete();
    await db.sync_queue.where('clientUuid').equals(item.clientUuid).delete();
  });
  await syncEngine.refreshPendingCount();
}

const listAll = async (): Promise<TransactionResponse[]> => {
  const userId = await sessionUserId();
  if (!userId) return springTransactions.listAll();

  const { data, error } = await supabase!
    .from('transactions')
    .select('*')
    .eq('user_id', userId)
    .order('timestamp', { ascending: false });

  return !error && Array.isArray(data) ? data.map(toResponse) : [];
};

const quote = (value: string) => `"${value.replace(/[\\"]/g, '\\$&')}"`;

/** Ledger rows matching the filters of a page query (the cursor is applied separately). */
function filteredSelect(userId: string, query: TransactionPageQuery, options: { count: 'exact'; head?: boolean }) {
  let request = supabase!.from('transactions').select('*', options).eq('user_id', userId);
  if (query.category) request = request.eq('category', query.category);
  if (query.type) request = request.eq('type', query.type);
  const q = query.q?.trim();
  if (q) request = request.ilike('description', `%${q.replace(/[\\%_]/g, '\\$&')}%`);
  if (query.dateFrom) request = request.gte('timestamp', new Date(dateBound(query.dateFrom, 'from')).toISOString());
  if (query.dateTo) request = request.lte('timestamp', new Date(dateBound(query.dateTo, 'to')).toISOString());
  return request;
}

async function listPage(query: TransactionPageQuery = {}): Promise<TransactionPage> {
  const userId = await sessionUserId();
  if (!userId) return springTransactions.listPage(query);

  const { cursor, limit } = query;
  let request = filteredSelect(userId, query, { count: 'exact' })
    .order('timestamp', { ascending: false })
    .order('id', { ascending: false });
  if (cursor) {
    // Composite keyset, so rows sharing a timestamp are neither skipped nor repeated
    const { timestamp, id } = decodeCursor(cursor);
    request = request.or(
      `timestamp.lt.${quote(timestamp)},and(timestamp.eq.${quote(timestamp)},id.lt.${quote(id)})`
    );
  }
  if (limit && limit > 0) request = request.limit(limit + 1);

  const { data, error, count } = await request;
  // A failed first page shows what is known locally; a failed later page must not look like the end
  if (error && cursor) throw new Error(error.message);

  const rows: TransactionResponse[] = !error && Array.isArray(data) ? data.map(toResponse) : [];
  const page = limit && limit > 0 ? rows.slice(0, limit) : rows;
  // The count of a cursor request only covers what remains
  const total = cursor ? (await filteredSelect(userId, query, { count: 'exact', head: true })).count : count;
  const hasMore = page.length > 0 && (rows.length > page.length || (count ?? 0) > rows.length);

  const needle = query.q?.trim().toLowerCase();
  const pending = filterTransactions(await pendingTransactions(userId), { ...query, q: null }).filter(
    (tx) =>
      (!needle || tx.description?.toLowerCase().includes(needle)) &&
      !rows.some((row) => String(row.id) === String(tx.id))
  );

  return {
    items: cursor ? page : [...pending, ...page].sort(compareTransactions),
    nextCursor: hasMore ? encodeCursor(page[page.length - 1]) : null,
    totalCount: (total ?? rows.length) + pending.length,
    hasMore,
  };
}

const transactions: ITransactionRepo = {
  listAll,
  listPage,

  createExpense: async (req) => {
    const userId = await sessionUserId();
    if (!userId) return springTransactions.createExpense(req);
    return record(userId, {
      type: 'DEBIT',
      amount: req.amount,
      category: req.category,
      description: req.description || 'Dépense personnelle',
      timestamp: req.timestamp,
      failureMessage: 'Échec de la dépense.',
      overdraftMessage: 'Solde insuffisant pour cette dépense.',
    });
  },

  createDeposit: async (req) => {
    const userId = await sessionUserId();
    if (!userId) return springTransactions.createDeposit(req);
    return record(userId, {
      type: 'CREDIT',
      amount: req.amount,
      category: 'REVENUS',
      description: req.description || 'Dépôt de fonds',
      timestamp: req.timestamp,
      failureMessage: 'Échec du dépôt.',
    });
  },

  // Never queued: the outbox replays through record_transaction_rpc, which would debit without crediting anyone
  initiateTransfer: async (req) => {
    const userId = await sessionUserId();
    if (!userId) return springTransactions.initiateTransfer(req);

    const nowIso = req.timestamp || new Date().toISOString();
    const clientUuid = makeClientUuid();
    assertValidAmount(req.amount, (await walletMirror(userId))?.currency || 'TND');
    const offlineMessage = 'Connexion requise pour effectuer un virement.';
    if (isOffline()) throw new Error(offlineMessage);

    const { data, error } = await supabase!.rpc('transfer_funds_rpc', {
      p_id: clientUuid,
      p_recipient_account: req.recipientAccountNumber,
      p_amount: req.amount,
      p_description: req.description || 'Virement sortant',
      p_timestamp: nowIso,
    });
    if (error) {
      throw new Error(isNetworkError(error) ? offlineMessage : error.message || 'Échec du virement.');
    }
    await refreshWalletMirror(userId);

    const row = (data && typeof data === 'object' ? data : {}) as Row;
    return {
      id: (row.id as string | number) || clientUuid,
      amount: Number(row.amount ?? req.amount),
      timestamp: String(row.timestamp || nowIso),
      type: 'DEBIT',
      category: 'AUTRE',
      description: String(row.description || req.description || 'Virement sortant'),
      senderAccountNumber: (row.sender_account_number as string | null) ?? null,
      recipientAccountNumber: (row.recipient_account_number as string | null) ?? req.recipientAccountNumber,
    };
  },

  update: async (id: string | number, patch: UpdateTransactionRequest) => {
    const idStr = String(id ?? '').trim();
    if (!idStr) {
      throw new Error('Identifiant de transaction invalide.');
    }
    const userId = await sessionUserId();
    if (!userId) return springTransactions.update(idStr, patch);

    const ownerId = ownerOf(userId);
    const localRows = await db.transactions.where('ownerId').equals(ownerId).toArray().catch(() => [] as LocalTransaction[]);
    const localMatch = localRows.find(
      (t) => String(t.id) === idStr || t.clientUuid === idStr || String(t.remoteId) === idStr
    );
    const maxAmount = localMatch ? Number(localMatch.amount) : Number.MAX_SAFE_INTEGER;
    const currency = (await walletMirror(userId))?.currency || getActiveCurrency();
    validateTransactionSplits(patch.splits, maxAmount, currency);

    if (isOffline()) {
      return updateDexieTransaction(ownerId, idStr, patch, currency);
    }

    const { data, error } = await supabase!.rpc('update_transaction_rpc', {
      p_tx_id: idStr,
      p_category: patch.category ?? null,
      p_description: patch.description ?? null,
      p_timestamp: patch.timestamp ?? null,
      p_notes: patch.notes ?? null,
      p_tags: patch.tags ?? null,
      p_splits: patch.splits ?? null,
      p_receipt_url: patch.receiptUrl ?? null,
    });

    if (error) {
      if (isMissingRpc(error) || isNetworkError(error)) {
        if (localMatch) {
          return updateDexieTransaction(ownerId, idStr, patch, currency);
        }
        const updatePayload: Row = {
          ...(patch.category !== undefined ? { category: patch.category } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
          ...(patch.timestamp !== undefined ? { timestamp: patch.timestamp } : {}),
          ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
          ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
          ...(patch.splits !== undefined ? { splits: patch.splits } : {}),
          ...(patch.receiptUrl !== undefined ? { receipt_url: patch.receiptUrl } : {}),
        };
        const { data: updatedRow, error: tableErr } = await supabase!
          .from('transactions')
          .update(updatePayload)
          .eq('id', idStr)
          .eq('user_id', userId)
          .select()
          .maybeSingle();
        if (!tableErr && updatedRow) {
          return toResponse(updatedRow as Row);
        }
        return updateDexieTransaction(ownerId, idStr, patch, currency);
      }
      throw new Error(error.message || 'Impossible de modifier cette transaction.');
    }

    if (localMatch) {
      await updateDexieTransaction(ownerId, idStr, patch, currency).catch(() => {});
    }
    return data && typeof data === 'object'
      ? toResponse(data as Row)
      : {
          id: idStr,
          amount: localMatch ? Number(localMatch.amount) : 0,
          timestamp: patch.timestamp || localMatch?.timestamp || new Date().toISOString(),
          type: localMatch?.type || 'DEBIT',
          category: patch.category ?? ((localMatch?.category as TransactionCategory) || null),
          description: patch.description ?? localMatch?.description ?? null,
          senderAccountNumber: localMatch?.senderAccountNumber ?? null,
          recipientAccountNumber: localMatch?.recipientAccountNumber ?? null,
          ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
          ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
          ...(patch.splits !== undefined ? { splits: patch.splits } : {}),
          ...(patch.receiptUrl !== undefined ? { receiptUrl: patch.receiptUrl } : {}),
        };
  },

  undo: async (transactionId) => {
    const idStr = String(transactionId ?? '').trim();
    if (!idStr) {
      throw new Error('Identifiant de transaction invalide.');
    }
    const userId = await sessionUserId();
    if (!userId) return springTransactions.undo(idStr);

    const queued = (await pendingQueue(userId)).find((item) => item.clientUuid === idStr);
    // A queued entry may still have reached the server, so ask it too when reachable
    if (!queued || !isOffline()) {
      const { error } = await supabase!.rpc('undo_transaction_rpc', { p_tx_id: idStr });
      if (error && !(queued && isNetworkError(error))) {
        throw new Error(error.message || "Impossible d'annuler cette transaction.");
      }
    }
    if (queued) await discardQueued(userId, queued);
    await refreshWalletMirror(userId);
  },
};

const isMissingRpc = (error: { code?: string; message?: string }) =>
  error.code === 'PGRST202' ||
  error.code === '42883' ||
  Boolean(error.message?.includes('get_dashboard_analytics_rpc')) ||
  Boolean(error.message?.includes('update_transaction_rpc')) ||
  Boolean(error.message?.includes('transfer_between_wallets_rpc')) ||
  Boolean(/could not find the function|does not exist/i.test(error.message ?? ''));

const isMissingTableOrColumn = (error: { code?: string; message?: string } | null) =>
  Boolean(
    error &&
      (error.code === '42P01' ||
        error.code === 'PGRST205' ||
        error.code === 'PGRST204' ||
        error.code === '42703' ||
        /does not exist|schema cache|column/i.test(error.message ?? ''))
  );

const isBundle = (data: unknown): data is DashboardAnalyticsBundle => {
  const bundle = data as Partial<DashboardAnalyticsBundle> | null;
  return Boolean(bundle && typeof bundle.stats?.totalRevenues === 'number' && Array.isArray(bundle.chart));
};

async function getDashboardBundle(): Promise<DashboardAnalyticsBundle> {
  try {
    const userId = await sessionUserId();
    if (userId) {
      const { data, error } = await supabase!.rpc('get_dashboard_analytics_rpc', { p_days: 30 });
      if (!error && isBundle(data)) return { stats: data.stats, chart: data.chart };
      if (error && !isMissingRpc(error)) console.warn('Erreur RPC analytics Supabase:', error.message);

      const [rows, accountNumber] = await Promise.all([listAll(), refreshWalletMirror(userId)]);
      return computeBundle(rows, accountNumber);
    }
  } catch (e) {
    console.warn('Erreur chargement analytics Supabase:', e);
  }
  return springAnalytics.getDashboardBundle();
}

const toBudgetModel = (row: Row): CategoryBudget => ({
  id: String(row.id),
  category: String(row.category),
  monthlyLimit: Number(row.monthly_limit ?? row.monthlyLimit ?? 0),
  monthYear: String(row.month_year ?? row.monthYear ?? ''),
  rollover: Boolean(row.rollover ?? false),
});

const toCardFromRow = (row: Row): CardModel => ({
  id: String(row.id),
  walletId: (row.wallet_id ?? row.walletId ?? null) as string | number | null,
  label: String(row.label ?? 'Carte'),
  maskedPan: String(row.masked_pan ?? row.maskedPan ?? '4532 •••• •••• 0000'),
  last4: String(row.last4 ?? '0000'),
  expiry: String(row.expiry ?? '05/29'),
  status: (row.status as CardStatus) || 'ACTIVE',
  dailyLimit: Number(row.daily_limit ?? row.dailyLimit ?? 500),
  monthlyLimit: Number(row.monthly_limit ?? row.monthlyLimit ?? 2000),
  onlineEnabled: Boolean(row.online_enabled ?? row.onlineEnabled ?? true),
  contactlessEnabled: Boolean(row.contactless_enabled ?? row.contactlessEnabled ?? true),
});

const toWalletFromRow = (row: Row): Wallet => ({
  id: String(row.account_number ?? row.id),
  accountNumber: String(row.account_number ?? row.id),
  balance: Number(row.balance ?? 0),
  currency: String(row.currency ?? 'TND'),
  active: row.active !== undefined ? Boolean(row.active) : true,
  ...(row.label !== undefined ? { label: String(row.label) } : {}),
  ...((row.wallet_type ?? row.walletType) !== undefined
    ? { walletType: (row.wallet_type ?? row.walletType) as WalletType }
    : {}),
  ...((row.is_primary ?? row.isPrimary) !== undefined
    ? { isPrimary: Boolean(row.is_primary ?? row.isPrimary) }
    : {}),
});

const toBeneficiaryFromRow = (row: Row): Beneficiary => ({
  id: String(row.id),
  name: String(row.name ?? ''),
  accountNumber: String(row.account_number ?? row.accountNumber ?? ''),
  handle: (row.handle as string | null) ?? null,
  phone: (row.phone as string | null) ?? null,
  email: (row.email as string | null) ?? null,
  bankLabel: (row.bank_label ?? row.bankLabel ?? null) as string | null,
  favorite: Boolean(row.favorite ?? false),
  createdAt: (row.created_at ?? row.createdAt) as string | undefined,
});

const toMoneyRequestFromRow = (row: Row): MoneyRequest => ({
  id: String(row.id),
  direction: (row.direction as MoneyRequestDirection) || 'OUTGOING',
  counterpartyAccountNumber: String(row.counterparty_account_number ?? row.counterpartyAccountNumber ?? ''),
  counterpartyName: String(row.counterparty_name ?? row.counterpartyName ?? ''),
  amount: Number(row.amount ?? 0),
  currency: String(row.currency ?? 'TND'),
  note: (row.note as string | null) ?? null,
  status: (row.status as MoneyRequestStatus) || 'PENDING',
  createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
  updatedAt: (row.updated_at ?? row.updatedAt) as string | undefined,
});

const toSavingsGoalFromRow = (row: Row): SavingsGoal => ({
  id: String(row.id),
  name: String(row.name ?? ''),
  targetAmount: Number(row.target_amount ?? row.targetAmount ?? 0),
  currentAmount: Number(row.current_amount ?? row.currentAmount ?? 0),
  currency: String(row.currency ?? 'TND'),
  targetDate: (row.target_date ?? row.targetDate ?? null) as string | null,
  icon: (row.icon as string | null) ?? null,
  color: (row.color as string | null) ?? null,
  walletId: (row.wallet_id ?? row.walletId ?? null) as string | number | null,
  roundUpEnabled: Boolean(row.round_up_enabled ?? row.roundUpEnabled ?? false),
  createdAt: (row.created_at ?? row.createdAt) as string | undefined,
  updatedAt: (row.updated_at ?? row.updatedAt) as string | undefined,
});

const toRecurringBillFromRow = (row: Row): RecurringBill => ({
  id: String(row.id),
  title: String(row.title ?? ''),
  provider: (row.provider as string | null) ?? null,
  amount: Number(row.amount ?? 0),
  currency: String(row.currency ?? 'TND'),
  category: String(row.category ?? 'FACTURES') as TransactionCategory,
  type: (row.type as TransactionType) || 'DEBIT',
  cadence: (row.cadence as RecurringCadence) || 'MONTHLY',
  nextDueDate: String(row.next_due_date ?? row.nextDueDate ?? ''),
  autoPay: Boolean(row.auto_pay ?? row.autoPay ?? false),
  active: row.active !== undefined ? Boolean(row.active) : true,
  createdAt: (row.created_at ?? row.createdAt) as string | undefined,
  updatedAt: (row.updated_at ?? row.updatedAt) as string | undefined,
});

const toRuleFromRow = (row: Row): CategorizationRule => ({
  id: String(row.id),
  pattern: String(row.pattern ?? ''),
  category: String(row.category ?? 'AUTRE') as TransactionCategory,
  priority: Number(row.priority ?? 10),
  enabled: row.enabled !== undefined ? Boolean(row.enabled) : true,
  createdAt: (row.created_at ?? row.createdAt) as string | undefined,
});

export const createSupabaseRepository = (): IRepositoryBundle => {
  let accountNumber: string | undefined;
  const fallbackSpringWallets = createSpringWalletRepo((acc) => {
    accountNumber = acc;
  });

  const budgets: IBudgetRepo = {
    getMonthlyLimit: getBudgetMonthlyLimit,
    setMonthlyLimit: setBudgetMonthlyLimit,
    list: async (monthYear?: string) => {
      const userId = await sessionUserId();
      if (!userId) return springBudgets.list(monthYear);
      const dexie = createDexieBudgetRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.list(monthYear);

      let req = supabase!.from('budgets').select('*').eq('user_id', userId);
      if (monthYear) req = req.eq('month_year', monthYear);
      const { data, error } = await req;
      if (error || !Array.isArray(data)) {
        return dexie.list(monthYear);
      }
      return data.map((r) => toBudgetModel(r as Row)).sort((a, b) => a.category.localeCompare(b.category));
    },
    upsert: async (req: UpsertBudgetRequest) => {
      const userId = await sessionUserId();
      if (!userId) return springBudgets.upsert(req);
      assertValidAmount(req.monthlyLimit, getActiveCurrency());
      const dexie = createDexieBudgetRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.upsert(req);

      const category = req.category.trim().toUpperCase();
      const monthYear = req.monthYear.trim();
      const basePayload: Row = {
        user_id: userId,
        category,
        monthly_limit: req.monthlyLimit,
        month_year: monthYear,
      };
      let res = await supabase!
        .from('budgets')
        .upsert({ ...basePayload, rollover: Boolean(req.rollover) }, { onConflict: 'user_id,category,month_year' })
        .select()
        .maybeSingle();

      // Safe fallback if `rollover` column is not yet migrated in Supabase
      if (res.error && /rollover/i.test(res.error.message ?? '')) {
        res = await supabase!
          .from('budgets')
          .upsert(basePayload, { onConflict: 'user_id,category,month_year' })
          .select()
          .maybeSingle();
      }

      if (res.error) {
        if (isMissingTableOrColumn(res.error) || isNetworkError(res.error)) {
          return dexie.upsert(req);
        }
        throw new Error(res.error.message || 'Impossible de enregistrer le budget.');
      }

      const saved = res.data
        ? toBudgetModel(res.data as Row)
        : { id: `budget_${ownerOf(userId)}_${monthYear}_${category}`, category, monthlyLimit: req.monthlyLimit, monthYear, rollover: Boolean(req.rollover) };
      await db.budgets
        .put({ ...saved, ownerId: ownerOf(userId), updatedAt: new Date().toISOString() })
        .catch(() => {});
      return saved;
    },
    remove: async (id: string) => {
      const userId = await sessionUserId();
      if (!userId) return springBudgets.remove(id);
      await createDexieBudgetRepo(() => ownerOf(userId)).remove(id);
      if (isOffline()) return;

      const { error } = await supabase!.from('budgets').delete().eq('id', id).eq('user_id', userId);
      if (error && !isMissingTableOrColumn(error) && !isNetworkError(error)) {
        throw new Error(error.message || 'Impossible de supprimer ce budget.');
      }
    },
  };

  const cards: ICardRepo = {
    isFrozen: isCardFrozenStorage,
    setFrozen: setCardFrozenStorage,
    list: async () => {
      const userId = await sessionUserId();
      if (!userId) return springCards.list();
      const dexie = createDexieCardRepo(() => ownerOf(userId), () => accountNumber);
      if (isOffline()) return dexie.list();

      const { data, error } = await supabase!.from('cards').select('*').eq('user_id', userId);
      if (error || !Array.isArray(data)) {
        return dexie.list();
      }
      return data.map((r) => toCardFromRow(r as Row));
    },
    create: async (req: CreateCardRequest) => {
      const userId = await sessionUserId();
      if (!userId) return springCards.create(req);
      const dexie = createDexieCardRepo(() => ownerOf(userId), () => accountNumber);
      if (isOffline()) return dexie.create(req);

      const last4 = String(Math.floor(1000 + Math.random() * 9000));
      const { data, error } = await supabase!
        .from('cards')
        .insert({
          user_id: userId,
          wallet_id: req.walletId ?? accountNumber ?? null,
          label: req.label.trim(),
          masked_pan: `4532 •••• •••• ${last4}`,
          last4,
          expiry: '05/29',
          status: 'ACTIVE',
          daily_limit: req.dailyLimit ?? 500,
          monthly_limit: req.monthlyLimit ?? 2000,
          online_enabled: req.onlineEnabled ?? true,
          contactless_enabled: req.contactlessEnabled ?? true,
        })
        .select()
        .maybeSingle();

      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) {
          return dexie.create(req);
        }
        throw new Error(error.message || 'Impossible de créer la carte.');
      }
      if (!data) return dexie.create(req);
      const created = toCardFromRow(data as Row);
      await db.cards.put({ ...created, ownerId: ownerOf(userId), updatedAt: new Date().toISOString() }).catch(() => {});
      return created;
    },
    update: async (id: string, patch: UpdateCardRequest) => {
      const userId = await sessionUserId();
      if (!userId) return springCards.update(id, patch);
      const dexie = createDexieCardRepo(() => ownerOf(userId), () => accountNumber);
      if (isOffline()) return dexie.update(id, patch);

      const payload: Row = {
        ...(patch.label !== undefined ? { label: patch.label.trim() } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.dailyLimit !== undefined ? { daily_limit: patch.dailyLimit } : {}),
        ...(patch.monthlyLimit !== undefined ? { monthly_limit: patch.monthlyLimit } : {}),
        ...(patch.onlineEnabled !== undefined ? { online_enabled: patch.onlineEnabled } : {}),
        ...(patch.contactlessEnabled !== undefined ? { contactless_enabled: patch.contactlessEnabled } : {}),
      };
      const { data, error } = await supabase!
        .from('cards')
        .update(payload)
        .eq('id', id)
        .eq('user_id', userId)
        .select()
        .maybeSingle();

      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) {
          return dexie.update(id, patch);
        }
        throw new Error(error.message || 'Impossible de mettre à jour la carte.');
      }
      if (!data) return dexie.update(id, patch);
      const updated = toCardFromRow(data as Row);
      if (patch.status !== undefined) syncPrimaryCardFrozenStorage(updated.status);
      await db.cards.put({ ...updated, ownerId: ownerOf(userId), updatedAt: new Date().toISOString() }).catch(() => {});
      return updated;
    },
  };

  const wallet: IWalletRepo = {
    getCurrentAccountNumber: async () => {
      const userId = await sessionUserId();
      if (!userId) return fallbackSpringWallets.getCurrentAccountNumber();
      accountNumber = (await refreshWalletMirror(userId)) || undefined;
      return accountNumber ?? null;
    },
    listWallets: async () => {
      const userId = await sessionUserId();
      if (!userId) return fallbackSpringWallets.listWallets();
      const dexie = createDexieWalletRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber);
      if (isOffline()) return dexie.listWallets();

      const { data, error } = await supabase!.from('wallets').select('*').eq('user_id', userId);
      if (error || !Array.isArray(data) || data.length === 0) {
        return dexie.listWallets();
      }
      const mapped = data.map((r) => toWalletFromRow(r as Row));
      for (const w of mapped) {
        await db.wallet
          .put({
            id: w.accountNumber,
            ownerId: ownerOf(userId),
            balance: w.balance,
            currency: w.currency,
            label: w.label,
            walletType: w.walletType,
            isPrimary: w.isPrimary,
            updatedAt: new Date().toISOString(),
          })
          .catch(() => {});
      }
      return mapped;
    },
    createWallet: async (req: CreateWalletRequest) => {
      const userId = await sessionUserId();
      if (!userId) return fallbackSpringWallets.createWallet(req);
      const dexie = createDexieWalletRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber);
      if (isOffline()) return dexie.createWallet(req);

      const acc = `SW-${req.walletType.slice(0, 3)}-${Math.floor(1000 + Math.random() * 9000)}`;
      const { data, error } = await supabase!
        .from('wallets')
        .insert({
          user_id: userId,
          account_number: acc,
          balance: req.initialBalance ?? 0,
          currency: req.currency.toUpperCase(),
          label: req.label.trim(),
          wallet_type: req.walletType,
          is_primary: false,
        })
        .select()
        .maybeSingle();

      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) {
          return dexie.createWallet(req);
        }
        throw new Error(error.message || 'Impossible de créer le portefeuille.');
      }
      if (!data) return dexie.createWallet(req);
      const created = toWalletFromRow(data as Row);
      await db.wallet
        .put({
          id: created.accountNumber,
          ownerId: ownerOf(userId),
          balance: created.balance,
          currency: created.currency,
          label: created.label,
          walletType: created.walletType,
          isPrimary: created.isPrimary,
          updatedAt: new Date().toISOString(),
        })
        .catch(() => {});
      return created;
    },
    transferBetweenWallets: async (req: InterWalletTransferRequest) => {
      const userId = await sessionUserId();
      if (!userId) return fallbackSpringWallets.transferBetweenWallets(req);
      const dexie = createDexieWalletRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber);
      if (isOffline()) return dexie.transferBetweenWallets(req);

      const { data, error } = await supabase!.rpc('transfer_between_wallets_rpc', {
        p_from_wallet_id: String(req.fromWalletId),
        p_to_wallet_id: String(req.toWalletId),
        p_amount: req.amount,
        p_description: req.description ?? null,
      });

      if (error) {
        if (isMissingRpc(error) || isNetworkError(error)) {
          return dexie.transferBetweenWallets(req);
        }
        throw new Error(error.message || 'Échec du transfert inter-portefeuilles.');
      }

      await refreshWalletMirror(userId);
      const row = (data && typeof data === 'object' ? data : {}) as Row;
      return {
        id: (row.id as string | number) || makeClientUuid(),
        amount: Number(row.amount ?? req.amount),
        timestamp: String(row.timestamp || new Date().toISOString()),
        type: 'DEBIT',
        category: 'AUTRE',
        description: String(row.description || req.description || 'Transfert inter-portefeuilles'),
        senderAccountNumber: String(req.fromWalletId),
        recipientAccountNumber: String(req.toWalletId),
        walletId: req.fromWalletId,
      };
    },
  };

  const beneficiaries: IBeneficiaryRepo = {
    list: async () => {
      const userId = await sessionUserId();
      if (!userId) return springBeneficiaries.list();
      const dexie = createDexieBeneficiaryRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.list();

      const { data, error } = await supabase!.from('beneficiaries').select('*').eq('user_id', userId);
      if (error || !Array.isArray(data)) return dexie.list();
      return data
        .map((r) => toBeneficiaryFromRow(r as Row))
        .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || a.name.localeCompare(b.name));
    },
    create: async (req: CreateBeneficiaryRequest) => {
      const userId = await sessionUserId();
      if (!userId) return springBeneficiaries.create(req);
      const dexie = createDexieBeneficiaryRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.create(req);

      const handleRaw = req.handle?.trim();
      const handle = handleRaw ? (handleRaw.startsWith('@') ? handleRaw : `@${handleRaw}`) : null;
      const { data, error } = await supabase!
        .from('beneficiaries')
        .insert({
          user_id: userId,
          name: req.name.trim(),
          account_number: req.accountNumber.trim(),
          handle,
          phone: req.phone?.trim() || null,
          email: req.email?.trim() || null,
          bank_label: req.bankLabel?.trim() || null,
          favorite: Boolean(req.favorite),
        })
        .select()
        .maybeSingle();

      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) return dexie.create(req);
        throw new Error(error.message || 'Impossible d’ajouter ce bénéficiaire.');
      }
      if (!data) return dexie.create(req);
      return toBeneficiaryFromRow(data as Row);
    },
    remove: async (id: string) => {
      const userId = await sessionUserId();
      if (!userId) return springBeneficiaries.remove(id);
      await createDexieBeneficiaryRepo(() => ownerOf(userId)).remove(id);
      if (isOffline()) return;

      const { error } = await supabase!.from('beneficiaries').delete().eq('id', id).eq('user_id', userId);
      if (error && !isMissingTableOrColumn(error) && !isNetworkError(error)) {
        throw new Error(error.message || 'Impossible de supprimer ce bénéficiaire.');
      }
    },
    toggleFavorite: async (id: string) => {
      const userId = await sessionUserId();
      if (!userId) return springBeneficiaries.toggleFavorite(id);
      const dexie = createDexieBeneficiaryRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.toggleFavorite(id);

      const { data: current, error: fetchErr } = await supabase!
        .from('beneficiaries')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle();
      if (fetchErr) {
        if (isMissingTableOrColumn(fetchErr) || isNetworkError(fetchErr)) return dexie.toggleFavorite(id);
        throw new Error(fetchErr.message || 'Bénéficiaire introuvable.');
      }
      if (!current) return dexie.toggleFavorite(id);

      const nextFav = !(current as Row).favorite;
      const { data, error } = await supabase!
        .from('beneficiaries')
        .update({ favorite: nextFav })
        .eq('id', id)
        .eq('user_id', userId)
        .select()
        .maybeSingle();
      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) return dexie.toggleFavorite(id);
        throw new Error(error.message || 'Impossible de mettre à jour le favori.');
      }
      return data ? toBeneficiaryFromRow(data as Row) : { ...toBeneficiaryFromRow(current as Row), favorite: nextFav };
    },
    lookupRecipient: async (identifier: string): Promise<RecipientLookupResult | null> => {
      const trimmed = identifier.trim();
      if (!trimmed) return null;
      const userId = await sessionUserId();
      if (!userId) return springBeneficiaries.lookupRecipient(trimmed);
      const dexie = createDexieBeneficiaryRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.lookupRecipient(trimmed);

      const { data, error } = await supabase!.rpc('lookup_recipient_rpc', { p_identifier: trimmed });
      if (!error && data && typeof data === 'object') {
        const row = data as Row;
        const acc = String(row.account_number ?? row.accountNumber ?? '');
        if (acc) {
          return {
            accountNumber: acc,
            displayName: String(row.display_name ?? row.full_name ?? row.name ?? acc),
            handle: (row.handle as string | null) ?? null,
            email: (row.email as string | null) ?? null,
            phone: (row.phone as string | null) ?? null,
            source: 'directory',
          };
        }
      }
      if (error && !isMissingRpc(error) && !isNetworkError(error)) {
        return dexie.lookupRecipient(trimmed);
      }
      return dexie.lookupRecipient(trimmed);
    },
  };

  const moneyRequests: IMoneyRequestRepo = {
    list: async () => {
      const userId = await sessionUserId();
      if (!userId) return springMoneyRequests.list();
      const dexie = createDexieMoneyRequestRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber);
      if (isOffline()) return dexie.list();

      const { data, error } = await supabase!
        .from('money_requests')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (error || !Array.isArray(data)) return dexie.list();
      return data.map((r) => toMoneyRequestFromRow(r as Row));
    },
    create: async (req: CreateMoneyRequest) => {
      const userId = await sessionUserId();
      if (!userId) return springMoneyRequests.create(req);
      const dexie = createDexieMoneyRequestRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber);
      if (isOffline()) return dexie.create(req);

      const currency = (req.currency || getActiveCurrency()).toUpperCase();
      assertValidAmount(req.amount, currency);
      const { data, error } = await supabase!
        .from('money_requests')
        .insert({
          user_id: userId,
          direction: 'OUTGOING',
          counterparty_account_number: req.counterpartyAccountNumber.trim(),
          counterparty_name: req.counterpartyName?.trim() || req.counterpartyAccountNumber.trim(),
          amount: req.amount,
          currency,
          note: req.note?.trim() || null,
          status: 'PENDING',
        })
        .select()
        .maybeSingle();

      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) return dexie.create(req);
        throw new Error(error.message || "Impossible d'envoyer la demande.");
      }
      return data ? toMoneyRequestFromRow(data as Row) : dexie.create(req);
    },
    respond: async (id: string, action: 'PAY' | 'DECLINE' | 'CANCEL') => {
      const userId = await sessionUserId();
      if (!userId) return springMoneyRequests.respond(id, action);
      const dexie = createDexieMoneyRequestRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber);
      if (isOffline()) return dexie.respond(id, action);

      const { data, error } = await supabase!.rpc('respond_money_request_rpc', {
        p_request_id: id,
        p_action: action,
      });
      if (error) {
        if (isMissingRpc(error) || isNetworkError(error)) {
          if (action !== 'PAY') {
            const nextStatus: MoneyRequestStatus = action === 'DECLINE' ? 'DECLINED' : 'CANCELLED';
            const { data: updatedRow, error: tblErr } = await supabase!
              .from('money_requests')
              .update({ status: nextStatus })
              .eq('id', id)
              .eq('user_id', userId)
              .select()
              .maybeSingle();
            if (!tblErr && updatedRow) return toMoneyRequestFromRow(updatedRow as Row);
          }
          return dexie.respond(id, action);
        }
        throw new Error(error.message || 'Impossible de répondre à cette demande.');
      }
      if (action === 'PAY') await refreshWalletMirror(userId);
      return data && typeof data === 'object' ? toMoneyRequestFromRow(data as Row) : dexie.respond(id, action);
    },
  };

  const savingsGoals: ISavingsGoalRepo = {
    list: async () => {
      const userId = await sessionUserId();
      if (!userId) return springSavingsGoals.list();
      const dexie = createDexieSavingsGoalRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber);
      if (isOffline()) return dexie.list();

      const { data, error } = await supabase!.from('savings_goals').select('*').eq('user_id', userId);
      if (error || !Array.isArray(data)) return dexie.list();
      return data.map((r) => toSavingsGoalFromRow(r as Row));
    },
    create: async (req: CreateSavingsGoalRequest) => {
      const userId = await sessionUserId();
      if (!userId) return springSavingsGoals.create(req);
      const dexie = createDexieSavingsGoalRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber);
      if (isOffline()) return dexie.create(req);

      const currency = (req.currency || getActiveCurrency()).toUpperCase();
      assertValidAmount(req.targetAmount, currency);
      const { data, error } = await supabase!
        .from('savings_goals')
        .insert({
          user_id: userId,
          name: req.name.trim(),
          target_amount: req.targetAmount,
          current_amount: req.initialAmount ?? 0,
          currency,
          target_date: req.targetDate?.trim() || null,
          icon: req.icon?.trim() || null,
          color: req.color?.trim() || null,
          round_up_enabled: Boolean(req.roundUpEnabled),
        })
        .select()
        .maybeSingle();

      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) return dexie.create(req);
        throw new Error(error.message || "Impossible de créer l'objectif d'épargne.");
      }
      return data ? toSavingsGoalFromRow(data as Row) : dexie.create(req);
    },
    fund: async (id: string, amount: number) => {
      const userId = await sessionUserId();
      if (!userId) return springSavingsGoals.fund(id, amount);
      const dexie = createDexieSavingsGoalRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber);
      if (isOffline()) return dexie.fund(id, amount);

      assertValidAmount(amount, getActiveCurrency());
      const { data, error } = await supabase!.rpc('fund_savings_goal_rpc', {
        p_goal_id: id,
        p_amount: amount,
      });
      if (error) {
        if (isMissingRpc(error) || isNetworkError(error)) return dexie.fund(id, amount);
        throw new Error(error.message || "Impossible d'alimenter cet objectif.");
      }
      await refreshWalletMirror(userId);
      return data && typeof data === 'object' ? toSavingsGoalFromRow(data as Row) : dexie.fund(id, amount);
    },
    withdraw: async (id: string, amount: number) => {
      const userId = await sessionUserId();
      if (!userId) return springSavingsGoals.withdraw(id, amount);
      const dexie = createDexieSavingsGoalRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber);
      if (isOffline()) return dexie.withdraw(id, amount);

      assertValidAmount(amount, getActiveCurrency());
      const { data, error } = await supabase!.rpc('withdraw_savings_goal_rpc', {
        p_goal_id: id,
        p_amount: amount,
      });
      if (error) {
        if (isMissingRpc(error) || isNetworkError(error)) return dexie.withdraw(id, amount);
        throw new Error(error.message || "Impossible de retirer depuis cet objectif.");
      }
      await refreshWalletMirror(userId);
      return data && typeof data === 'object' ? toSavingsGoalFromRow(data as Row) : dexie.withdraw(id, amount);
    },
    remove: async (id: string) => {
      const userId = await sessionUserId();
      if (!userId) return springSavingsGoals.remove(id);
      await createDexieSavingsGoalRepo(() => ownerOf(userId), wallet.getCurrentAccountNumber).remove(id);
      if (isOffline()) return;

      const { error } = await supabase!.from('savings_goals').delete().eq('id', id).eq('user_id', userId);
      if (error && !isMissingTableOrColumn(error) && !isNetworkError(error)) {
        throw new Error(error.message || "Impossible de supprimer cet objectif.");
      }
    },
  };

  const recurringBills: IRecurringBillRepo = {
    list: async () => {
      const userId = await sessionUserId();
      if (!userId) return springRecurringBills.list();
      const dexie = createDexieRecurringBillRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.list();

      const { data, error } = await supabase!.from('recurring_bills').select('*').eq('user_id', userId);
      if (error || !Array.isArray(data)) return dexie.list();
      return data
        .map((r) => toRecurringBillFromRow(r as Row))
        .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
    },
    create: async (req: CreateRecurringBillRequest) => {
      const userId = await sessionUserId();
      if (!userId) return springRecurringBills.create(req);
      const dexie = createDexieRecurringBillRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.create(req);

      const currency = (req.currency || getActiveCurrency()).toUpperCase();
      assertValidAmount(req.amount, currency);
      const { data, error } = await supabase!
        .from('recurring_bills')
        .insert({
          user_id: userId,
          title: req.title.trim(),
          provider: req.provider?.trim() || null,
          amount: req.amount,
          currency,
          category: req.category.trim().toUpperCase() || 'FACTURES',
          type: req.type ?? 'DEBIT',
          cadence: req.cadence,
          next_due_date: req.nextDueDate.trim(),
          auto_pay: Boolean(req.autoPay),
          active: req.active ?? true,
        })
        .select()
        .maybeSingle();

      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) return dexie.create(req);
        throw new Error(error.message || 'Impossible de créer cette échéance.');
      }
      return data ? toRecurringBillFromRow(data as Row) : dexie.create(req);
    },
    toggleActive: async (id: string, active: boolean) => {
      const userId = await sessionUserId();
      if (!userId) return springRecurringBills.toggleActive(id, active);
      const dexie = createDexieRecurringBillRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.toggleActive(id, active);

      const { data, error } = await supabase!
        .from('recurring_bills')
        .update({ active })
        .eq('id', id)
        .eq('user_id', userId)
        .select()
        .maybeSingle();
      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) return dexie.toggleActive(id, active);
        throw new Error(error.message || 'Impossible de mettre à jour cette échéance.');
      }
      return data ? toRecurringBillFromRow(data as Row) : dexie.toggleActive(id, active);
    },
    remove: async (id: string) => {
      const userId = await sessionUserId();
      if (!userId) return springRecurringBills.remove(id);
      await createDexieRecurringBillRepo(() => ownerOf(userId)).remove(id);
      if (isOffline()) return;

      const { error } = await supabase!.from('recurring_bills').delete().eq('id', id).eq('user_id', userId);
      if (error && !isMissingTableOrColumn(error) && !isNetworkError(error)) {
        throw new Error(error.message || 'Impossible de supprimer cette échéance.');
      }
    },
  };

  const rules: ICategorizationRuleRepo = {
    list: async () => {
      const userId = await sessionUserId();
      if (!userId) return springRules.list();
      const dexie = createDexieRuleRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.list();

      const { data, error } = await supabase!.from('categorization_rules').select('*').eq('user_id', userId);
      if (error || !Array.isArray(data)) return dexie.list();
      return data.map((r) => toRuleFromRow(r as Row)).sort((a, b) => a.priority - b.priority);
    },
    create: async (req: CreateCategorizationRuleRequest) => {
      const userId = await sessionUserId();
      if (!userId) return springRules.create(req);
      const dexie = createDexieRuleRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.create(req);

      const { data, error } = await supabase!
        .from('categorization_rules')
        .insert({
          user_id: userId,
          pattern: req.pattern.trim(),
          category: req.category.trim().toUpperCase(),
          priority: req.priority ?? 10,
          enabled: req.enabled ?? true,
        })
        .select()
        .maybeSingle();

      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) return dexie.create(req);
        throw new Error(error.message || 'Impossible de créer cette règle.');
      }
      return data ? toRuleFromRow(data as Row) : dexie.create(req);
    },
    toggleEnabled: async (id: string, enabled: boolean) => {
      const userId = await sessionUserId();
      if (!userId) return springRules.toggleEnabled(id, enabled);
      const dexie = createDexieRuleRepo(() => ownerOf(userId));
      if (isOffline()) return dexie.toggleEnabled(id, enabled);

      const { data, error } = await supabase!
        .from('categorization_rules')
        .update({ enabled })
        .eq('id', id)
        .eq('user_id', userId)
        .select()
        .maybeSingle();
      if (error) {
        if (isMissingTableOrColumn(error) || isNetworkError(error)) return dexie.toggleEnabled(id, enabled);
        throw new Error(error.message || 'Impossible de modifier cette règle.');
      }
      return data ? toRuleFromRow(data as Row) : dexie.toggleEnabled(id, enabled);
    },
    remove: async (id: string) => {
      const userId = await sessionUserId();
      if (!userId) return springRules.remove(id);
      await createDexieRuleRepo(() => ownerOf(userId)).remove(id);
      if (isOffline()) return;

      const { error } = await supabase!.from('categorization_rules').delete().eq('id', id).eq('user_id', userId);
      if (error && !isMissingTableOrColumn(error) && !isNetworkError(error)) {
        throw new Error(error.message || 'Impossible de supprimer cette règle.');
      }
    },
  };

  return {
    mode: 'supabase',
    wallet,
    transactions,
    analytics: analyticsRepoFrom(getDashboardBundle),
    budgets,
    cards,
    contacts: createContactRepo(() => accountNumber),
    beneficiaries,
    moneyRequests,
    savingsGoals,
    recurringBills,
    rules,
  };
};
