import type { TransactionCategory, TransactionResponse, UpdateTransactionRequest } from '../../../api/types';
import { db, type LocalTransaction } from '../../../lib/db';
import { DEMO_ACCOUNT_NUMBER, DEMO_OWNER_ID, seedDemoData } from '../../../lib/demoData';
import { addMoney, getCurrencyDecimals, subMoney } from '../../../lib/money';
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
  makeClientUuid,
  paginateTransactions,
  toTransactionResponse,
  updateDexieTransaction,
} from './shared';

// Demo sessions are strictly Dexie: nothing is EVER enqueued to sync_queue.

const demoRows = () =>
  db.transactions
    .where('ownerId')
    .equals(DEMO_OWNER_ID)
    .toArray()
    .catch(() => [] as LocalTransaction[]);

async function record(entry: {
  type: 'CREDIT' | 'DEBIT';
  amount: number;
  category: TransactionCategory;
  description: string;
  paymentMethod: string;
  timestamp?: string;
  senderAccountNumber: string | null;
  recipientAccountNumber: string | null;
  overdraftMessage?: string;
}): Promise<TransactionResponse> {
  const { overdraftMessage, paymentMethod, timestamp, ...fields } = entry;
  const nowIso = timestamp || new Date().toISOString();
  const clientUuid = makeClientUuid();
  await seedDemoData();

  // Balance is read inside the transaction so concurrent debits cannot both pass the check
  await db.transaction('rw', db.wallet, db.transactions, db.cards, async () => {
    const wallet = await db.wallet.get(DEMO_ACCOUNT_NUMBER);
    const currency = wallet?.currency || 'TND';
    const decimals = getCurrencyDecimals(currency);
    const current = wallet?.balance ?? 0;
    assertValidAmount(fields.amount, currency);

    const checkOverdraft = () => {
      if (fields.type === 'DEBIT' && current < fields.amount) {
        throw new Error(overdraftMessage);
      }
    };

    if (fields.type === 'DEBIT' && paymentMethod === 'Carte') {
      await assertCardFreezeAndLimits(DEMO_OWNER_ID, fields.amount, currency, nowIso, checkOverdraft);
    } else {
      checkOverdraft();
    }

    const balance =
      fields.type === 'CREDIT' ? addMoney(current, fields.amount, decimals) : subMoney(current, fields.amount, decimals);

    await db.wallet.put({
      ...wallet,
      id: DEMO_ACCOUNT_NUMBER,
      ownerId: DEMO_OWNER_ID,
      balance,
      currency,
      label: wallet?.label || 'Compte Principal',
      walletType: wallet?.walletType || 'MAIN',
      isPrimary: wallet?.isPrimary ?? true,
      updatedAt: nowIso,
    });
    await db.transactions.add({
      ...fields,
      ownerId: DEMO_OWNER_ID,
      clientUuid,
      remoteId: clientUuid,
      timestamp: nowIso,
      localCreatedAt: nowIso,
      paymentMethod,
      walletId: DEMO_ACCOUNT_NUMBER,
      syncStatus: 'synced',
    });
    localStorage.setItem('sw_demo_balance', balance.toFixed(decimals));
  });

  return { id: clientUuid, timestamp: nowIso, ...fields, walletId: DEMO_ACCOUNT_NUMBER };
}

const listAll = async (): Promise<TransactionResponse[]> => {
  await seedDemoData();
  const rows = await demoRows();
  return rows
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .map(toTransactionResponse);
};

const transactions: ITransactionRepo = {
  listAll,
  listPage: async (query) => paginateTransactions(await listAll(), query),

  createExpense: (req) =>
    record({
      type: 'DEBIT',
      amount: req.amount,
      category: req.category,
      description: req.description || 'Dépense personnelle',
      paymentMethod: 'Carte',
      timestamp: req.timestamp,
      senderAccountNumber: DEMO_ACCOUNT_NUMBER,
      recipientAccountNumber: null,
      overdraftMessage: 'Solde démo insuffisant pour cette dépense.',
    }),

  createDeposit: (req) =>
    record({
      type: 'CREDIT',
      amount: req.amount,
      category: 'REVENUS',
      description: req.description || 'Dépôt de fonds',
      paymentMethod: 'Carte',
      timestamp: req.timestamp,
      senderAccountNumber: null,
      recipientAccountNumber: DEMO_ACCOUNT_NUMBER,
    }),

  initiateTransfer: (req) =>
    record({
      type: 'DEBIT',
      amount: req.amount,
      category: 'AUTRE',
      description: req.description || 'Virement sortant (Mode Démo)',
      paymentMethod: 'Virement',
      timestamp: req.timestamp,
      senderAccountNumber: DEMO_ACCOUNT_NUMBER,
      recipientAccountNumber: req.recipientAccountNumber,
      overdraftMessage: 'Solde démo insuffisant pour effectuer ce virement.',
    }),

  update: async (id: string | number, patch: UpdateTransactionRequest) => {
    await seedDemoData();
    const wallet = await db.wallet.get(DEMO_ACCOUNT_NUMBER);
    return updateDexieTransaction(DEMO_OWNER_ID, id, patch, wallet?.currency || getActiveCurrency());
  },

  undo: async (transactionId) => {
    const idStr = String(transactionId ?? '').trim();
    if (!idStr) {
      throw new Error('Identifiant de transaction invalide.');
    }

    await db.transaction('rw', db.wallet, db.transactions, async () => {
      const rows = await db.transactions.where('ownerId').equals(DEMO_OWNER_ID).toArray();
      const tx = rows.find((t) => String(t.id) === idStr || t.clientUuid === idStr || String(t.remoteId) === idStr);
      if (!tx) {
        throw new Error('Transaction introuvable.');
      }

      const wallet = await db.wallet.get(DEMO_ACCOUNT_NUMBER);
      const currency = wallet?.currency || 'TND';
      const decimals = getCurrencyDecimals(currency);
      const current = wallet?.balance ?? 0;
      const amt = Number(tx.amount) || 0;
      const balance = tx.type === 'DEBIT' ? addMoney(current, amt, decimals) : subMoney(current, amt, decimals);

      await db.wallet.put({
        ...wallet,
        id: DEMO_ACCOUNT_NUMBER,
        ownerId: DEMO_OWNER_ID,
        balance,
        currency,
        label: wallet?.label || 'Compte Principal',
        walletType: wallet?.walletType || 'MAIN',
        isPrimary: wallet?.isPrimary ?? true,
        updatedAt: new Date().toISOString(),
      });
      if (tx.id !== undefined) {
        await db.transactions.delete(tx.id);
      }
      localStorage.setItem('sw_demo_balance', balance.toFixed(decimals));
    });
  },
};

export const createDemoRepository = (): IRepositoryBundle => ({
  mode: 'demo',
  wallet: createDexieWalletRepo(() => DEMO_OWNER_ID, async () => DEMO_ACCOUNT_NUMBER, seedDemoData),
  transactions,
  analytics: analyticsRepoFrom(async () => {
    await seedDemoData();
    return computeBundle(await demoRows(), DEMO_ACCOUNT_NUMBER);
  }),
  budgets: createDexieBudgetRepo(() => DEMO_OWNER_ID, seedDemoData),
  cards: createDexieCardRepo(() => DEMO_OWNER_ID, () => DEMO_ACCOUNT_NUMBER, seedDemoData),
  contacts: createContactRepo(() => DEMO_ACCOUNT_NUMBER),
  beneficiaries: createDexieBeneficiaryRepo(() => DEMO_OWNER_ID, seedDemoData),
  moneyRequests: createDexieMoneyRequestRepo(() => DEMO_OWNER_ID, async () => DEMO_ACCOUNT_NUMBER, seedDemoData),
  savingsGoals: createDexieSavingsGoalRepo(() => DEMO_OWNER_ID, async () => DEMO_ACCOUNT_NUMBER, seedDemoData),
  recurringBills: createDexieRecurringBillRepo(() => DEMO_OWNER_ID, seedDemoData),
  rules: createDexieRuleRepo(() => DEMO_OWNER_ID, seedDemoData),
});
