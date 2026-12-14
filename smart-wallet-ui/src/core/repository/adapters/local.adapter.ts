import type { TransactionCategory, TransactionResponse, UpdateTransactionRequest } from '../../../api/types';
import { db, getCurrentOwnerId, type LocalTransaction } from '../../../lib/db';
import { findLocalAccountByToken, type LocalAccount } from '../../../lib/localAuth';
import { addMoney, getCurrencyDecimals, subMoney } from '../../../lib/money';
import { syncEngine } from '../../../services/syncEngine';
import type { IRepositoryBundle, ITransactionRepo } from '../types';
import {
  analyticsRepoFrom,
  assertCardFreezeAndLimits,
  assertValidAmount,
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
  getActiveCurrency,
  paginateTransactions,
  toTransactionResponse,
  updateDexieTransaction,
} from './shared';
import { springTransactions } from './spring.adapter';

// Read on every call: the cached bundle outlives a switch between two local accounts
const currentAccount = () => findLocalAccountByToken(localStorage.getItem('token'));

const ownerRows = (ownerId: string) =>
  db.transactions
    .where('ownerId')
    .equals(ownerId)
    .toArray()
    .catch(() => [] as LocalTransaction[]);

async function record(
  account: LocalAccount,
  entry: {
    type: 'CREDIT' | 'DEBIT';
    amount: number;
    category: TransactionCategory;
    description: string;
    paymentMethod: string;
    timestamp?: string;
    senderAccountNumber: string | null;
    recipientAccountNumber: string | null;
    overdraftMessage?: string;
  }
): Promise<TransactionResponse> {
  const { overdraftMessage, paymentMethod, timestamp, ...fields } = entry;
  const nowIso = timestamp || new Date().toISOString();
  const ownerId = `local:${account.id}`;

  // Wallet, ledger row and outbox item commit together or not at all
  const localTx = await db.transaction('rw', db.wallet, db.transactions, db.sync_queue, db.cards, async () => {
    const stored = await db.wallet.get(account.accountNumber);
    const currency = stored?.currency || getActiveCurrency();
    const decimals = getCurrencyDecimals(currency);
    const current = stored?.balance ?? 0;
    assertValidAmount(fields.amount, currency);

    const checkOverdraft = () => {
      if (fields.type === 'DEBIT' && current < fields.amount) {
        throw new Error(overdraftMessage);
      }
    };

    if (fields.type === 'DEBIT' && paymentMethod === 'Carte') {
      await assertCardFreezeAndLimits(ownerId, fields.amount, currency, nowIso, checkOverdraft);
    } else {
      checkOverdraft();
    }

    const balance =
      fields.type === 'CREDIT' ? addMoney(current, fields.amount, decimals) : subMoney(current, fields.amount, decimals);

    await db.wallet.put({
      ...stored,
      id: account.accountNumber,
      ownerId,
      balance,
      currency,
      label: stored?.label || 'Compte Principal',
      walletType: stored?.walletType || 'MAIN',
      isPrimary: stored?.isPrimary ?? true,
      updatedAt: nowIso,
    });
    return syncEngine.enqueueTransaction({ ...fields, ownerId, paymentMethod, timestamp: nowIso });
  });

  return {
    id: localTx.clientUuid || String(localTx.id || Date.now()),
    ...fields,
    timestamp: localTx.timestamp,
  };
}

const listAll = async (): Promise<TransactionResponse[]> => {
  const account = currentAccount();
  if (!account) return [];
  const rows = await ownerRows(`local:${account.id}`);
  return rows
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .map(toTransactionResponse);
};

const transactions: ITransactionRepo = {
  listAll,
  listPage: async (query) => paginateTransactions(await listAll(), query),

  // A local token without a matching account falls through to the API, whose local axios adapter rejects writes
  createExpense: async (req) => {
    const account = currentAccount();
    if (!account) return springTransactions.createExpense(req);
    return record(account, {
      type: 'DEBIT',
      amount: req.amount,
      category: req.category,
      description: req.description || 'Dépense personnelle',
      paymentMethod: 'Carte',
      timestamp: req.timestamp,
      senderAccountNumber: account.accountNumber,
      recipientAccountNumber: null,
      overdraftMessage: 'Solde local insuffisant pour cette dépense.',
    });
  },

  createDeposit: async (req) => {
    const account = currentAccount();
    if (!account) return springTransactions.createDeposit(req);
    return record(account, {
      type: 'CREDIT',
      amount: req.amount,
      category: 'REVENUS',
      description: req.description || 'Dépôt de fonds',
      paymentMethod: 'Carte',
      timestamp: req.timestamp,
      senderAccountNumber: null,
      recipientAccountNumber: account.accountNumber,
    });
  },

  initiateTransfer: async (req) => {
    const account = currentAccount();
    if (!account) return springTransactions.initiateTransfer(req);
    return record(account, {
      type: 'DEBIT',
      amount: req.amount,
      category: 'AUTRE',
      description: req.description || 'Virement sortant',
      paymentMethod: 'Virement',
      timestamp: req.timestamp,
      senderAccountNumber: account.accountNumber,
      recipientAccountNumber: req.recipientAccountNumber,
      overdraftMessage: 'Solde local insuffisant pour effectuer ce virement.',
    });
  },

  update: async (id: string | number, patch: UpdateTransactionRequest) => {
    const account = currentAccount();
    if (!account) return springTransactions.update(id, patch);
    const ownerId = `local:${account.id}`;
    const stored = await db.wallet.get(account.accountNumber);
    return updateDexieTransaction(ownerId, id, patch, stored?.currency || getActiveCurrency());
  },

  undo: async (transactionId) => {
    const idStr = String(transactionId ?? '').trim();
    if (!idStr) {
      throw new Error('Identifiant de transaction invalide.');
    }
    const account = currentAccount();
    if (!account) {
      throw new Error('Compte local introuvable.');
    }
    const ownerId = `local:${account.id}`;

    await db.transaction('rw', db.wallet, db.transactions, db.sync_queue, async () => {
      const rows = await db.transactions.where('ownerId').equals(ownerId).toArray();
      const tx = rows.find((t) => String(t.id) === idStr || t.clientUuid === idStr || String(t.remoteId) === idStr);
      if (!tx) {
        throw new Error('Transaction introuvable.');
      }

      const stored = await db.wallet.get(account.accountNumber);
      if (stored) {
        const decimals = getCurrencyDecimals(stored.currency || 'TND');
        const amt = Number(tx.amount) || 0;
        const balance =
          tx.type === 'DEBIT' ? addMoney(stored.balance, amt, decimals) : subMoney(stored.balance, amt, decimals);
        await db.wallet.put({ ...stored, ownerId, balance, updatedAt: new Date().toISOString() });
      }
      if (tx.id !== undefined) {
        await db.transactions.delete(tx.id);
      }
      if (tx.clientUuid) {
        await db.sync_queue.where('clientUuid').equals(tx.clientUuid).delete();
      }
    });
    await syncEngine.refreshPendingCount();
  },
};

export const createLocalRepository = (): IRepositoryBundle => {
  const ownerId = () => {
    const account = currentAccount();
    return account ? `local:${account.id}` : getCurrentOwnerId();
  };
  const getAccountNumber = async () => currentAccount()?.accountNumber ?? null;
  const wallet = createDexieWalletRepo(ownerId, getAccountNumber);

  return {
    mode: 'local',
    wallet,
    transactions,
    analytics: analyticsRepoFrom(async () =>
      computeBundle(await ownerRows(getCurrentOwnerId()), currentAccount()?.accountNumber)
    ),
    budgets: createDexieBudgetRepo(ownerId),
    cards: createDexieCardRepo(ownerId, () => currentAccount()?.accountNumber),
    contacts: createContactRepo(() => currentAccount()?.accountNumber),
    beneficiaries: createDexieBeneficiaryRepo(ownerId),
    moneyRequests: createDexieMoneyRequestRepo(ownerId, getAccountNumber),
    savingsGoals: createDexieSavingsGoalRepo(ownerId, getAccountNumber),
    recurringBills: createDexieRecurringBillRepo(ownerId),
    rules: createDexieRuleRepo(ownerId),
  };
};
