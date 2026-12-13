import axiosInstance from '../api/axiosConfig';
import type {
  DepositRequest,
  ExpenseRequest,
  TransactionCategory,
  TransactionResponse,
  TransactionType,
  TransferRequest,
} from '../api/types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { isLocalToken, findLocalAccountByToken } from '../lib/localAuth';
import { db } from '../lib/db';
import { DEMO_ACCOUNT_NUMBER, DEMO_OWNER_ID, seedDemoData } from '../lib/demoData';
import { addMoney, getCurrencyDecimals, subMoney } from '../lib/money';
import { syncEngine } from './syncEngine';

const getActiveCurrency = (): string => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('sw_currency') || 'TND';
  }
  return 'TND';
};

const isMissingRpcError = (error: unknown, rpcName: string): boolean => {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: string; message?: string };
  return errObj.code === 'PGRST202' || String(errObj.message || '').includes(rpcName);
};

const makeClientUuid = () => `tx_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

/**
 * Initiate a transfer between wallets
 */
export const initiateTransfer = async (transferRequest: TransferRequest): Promise<TransactionResponse> => {
  const storedToken = localStorage.getItem('token');
  const nowIso = transferRequest.timestamp || new Date().toISOString();
  const clientUuid = makeClientUuid();

  // 1. Supabase Cloud Session
  if (isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) {
      const { data: rpcData, error: rpcError } = await supabase.rpc('transfer_funds_rpc', {
        p_id: clientUuid,
        p_recipient_account: transferRequest.recipientAccountNumber,
        p_amount: transferRequest.amount,
        p_description: transferRequest.description || 'Virement sortant',
        p_timestamp: nowIso,
      });

      if (!rpcError) {
        const row = (rpcData && typeof rpcData === 'object' ? rpcData : {}) as Record<string, unknown>;
        return {
          id: (row.id as string | number) || clientUuid,
          amount: Number(row.amount ?? transferRequest.amount),
          timestamp: String(row.timestamp || nowIso),
          type: 'DEBIT',
          category: 'AUTRE',
          description: String(row.description || transferRequest.description || 'Virement sortant'),
          senderAccountNumber: (row.sender_account_number as string | null) ?? null,
          recipientAccountNumber:
            (row.recipient_account_number as string | null) ?? transferRequest.recipientAccountNumber,
        };
      }

      if (!isMissingRpcError(rpcError, 'transfer_funds_rpc')) {
        throw new Error(rpcError.message || 'Échec du virement.');
      }

      // Safe PGRST202 fallback: DB trigger `tr_update_wallet_balance` updates wallet balances on INSERT
      let { data: senderWallet } = await supabase
        .from('wallets')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (!senderWallet) {
        const newAcc = `SW-${Math.floor(1000000000 + Math.random() * 9000000000)}`;
        const { data: created } = await supabase
          .from('wallets')
          .insert({
            user_id: session.user.id,
            balance: 1000.0,
            currency: getActiveCurrency(),
            account_number: newAcc,
          })
          .select('*')
          .single();
        senderWallet = created;
      }

      const senderBalance = Number(senderWallet?.balance) || 0;
      if (senderBalance < transferRequest.amount) {
        throw new Error('Solde insuffisant pour effectuer ce virement.');
      }

      const cleanRecipient = transferRequest.recipientAccountNumber.replace(/\s+/g, '').toUpperCase();
      const { data: allWallets } = await supabase.from('wallets').select('*');
      const recipientWallet = allWallets?.find(
        (w) => (w.account_number || '').replace(/\s+/g, '').toUpperCase() === cleanRecipient
      );

      if (!recipientWallet) {
        throw new Error('Numéro de compte destinataire introuvable.');
      }

      if (recipientWallet.user_id === session.user.id) {
        throw new Error('Vous ne pouvez pas effectuer de virement vers votre propre compte.');
      }

      const { data: txRow, error: txError } = await supabase
        .from('transactions')
        .insert({
          id: clientUuid,
          user_id: session.user.id,
          amount: transferRequest.amount,
          type: 'DEBIT',
          category: 'AUTRE',
          description: transferRequest.description || 'Virement sortant',
          payment_method: 'Virement',
          sender_account_number: senderWallet?.account_number || null,
          recipient_account_number: recipientWallet.account_number || null,
          timestamp: nowIso,
          created_at: nowIso,
        })
        .select('*')
        .single();

      if (txError) throw new Error(txError.message || 'Échec du virement.');

      const { error: creditError } = await supabase.from('transactions').insert({
        id: makeClientUuid(),
        user_id: recipientWallet.user_id,
        amount: transferRequest.amount,
        type: 'CREDIT',
        category: 'REVENUS',
        description: `Virement reçu de ${senderWallet?.account_number || 'SmartWallet'}`,
        payment_method: 'Virement',
        sender_account_number: senderWallet?.account_number || null,
        recipient_account_number: recipientWallet.account_number || null,
        timestamp: nowIso,
        created_at: nowIso,
      });

      if (creditError) throw new Error(creditError.message || 'Échec crédit destinataire.');

      return {
        id: txRow?.id || clientUuid,
        amount: transferRequest.amount,
        timestamp: txRow?.timestamp || nowIso,
        type: 'DEBIT',
        category: 'AUTRE',
        description: transferRequest.description || 'Virement sortant',
        senderAccountNumber: senderWallet?.account_number || null,
        recipientAccountNumber: recipientWallet.account_number || null,
      };
    }
  }

  // 2. Local Account
  if (isLocalToken(storedToken)) {
    const account = findLocalAccountByToken(storedToken);
    if (account) {
      const ownerId = `local:${account.id}`;
      const stored = await db.wallet.get(account.accountNumber);
      const currency = stored?.currency || getActiveCurrency();
      const decimals = getCurrencyDecimals(currency);
      const current = stored?.balance ?? 0;
      if (current < transferRequest.amount) {
        throw new Error('Solde local insuffisant pour effectuer ce virement.');
      }

      const nextBalance = subMoney(current, transferRequest.amount, decimals);
      await db.wallet.put({
        id: account.accountNumber,
        ownerId,
        balance: nextBalance,
        currency,
        updatedAt: nowIso,
      });

      const localTx = await syncEngine.enqueueTransaction({
        ownerId,
        amount: transferRequest.amount,
        type: 'DEBIT',
        category: 'AUTRE',
        description: transferRequest.description || 'Virement sortant',
        paymentMethod: 'Virement',
        senderAccountNumber: account.accountNumber,
        recipientAccountNumber: transferRequest.recipientAccountNumber,
        timestamp: nowIso,
      });

      return {
        id: localTx.clientUuid || String(localTx.id || Date.now()),
        amount: transferRequest.amount,
        timestamp: localTx.timestamp,
        type: 'DEBIT',
        category: 'AUTRE',
        description: transferRequest.description || 'Virement sortant',
        senderAccountNumber: account.accountNumber,
        recipientAccountNumber: transferRequest.recipientAccountNumber,
      };
    }
  }

  // 3. Demo Session (strictly Dexie, NEVER enqueued to sync_queue)
  if (storedToken === 'sw-demo-session') {
    await seedDemoData();
    const walletRow = await db.wallet.get(DEMO_ACCOUNT_NUMBER);
    const currency = walletRow?.currency || 'TND';
    const decimals = getCurrencyDecimals(currency);
    const current = walletRow?.balance ?? 0;
    if (current < transferRequest.amount) {
      throw new Error('Solde démo insuffisant pour effectuer ce virement.');
    }

    const nextBalance = subMoney(current, transferRequest.amount, decimals);
    const desc = transferRequest.description || 'Virement sortant (Mode Démo)';

    await db.transaction('rw', db.wallet, db.transactions, async () => {
      await db.wallet.put({
        id: DEMO_ACCOUNT_NUMBER,
        ownerId: DEMO_OWNER_ID,
        balance: nextBalance,
        currency,
        updatedAt: nowIso,
      });
      await db.transactions.add({
        ownerId: DEMO_OWNER_ID,
        clientUuid,
        remoteId: clientUuid,
        amount: transferRequest.amount,
        type: 'DEBIT',
        category: 'AUTRE',
        description: desc,
        timestamp: nowIso,
        localCreatedAt: nowIso,
        paymentMethod: 'Virement',
        senderAccountNumber: DEMO_ACCOUNT_NUMBER,
        recipientAccountNumber: transferRequest.recipientAccountNumber,
        syncStatus: 'synced',
      });
    });

    localStorage.setItem('sw_demo_balance', nextBalance.toFixed(decimals));

    return {
      id: clientUuid,
      amount: transferRequest.amount,
      timestamp: nowIso,
      type: 'DEBIT',
      category: 'AUTRE',
      description: desc,
      senderAccountNumber: DEMO_ACCOUNT_NUMBER,
      recipientAccountNumber: transferRequest.recipientAccountNumber,
    };
  }

  const response = await axiosInstance.post<TransactionResponse>('/v1/transactions/transfer', transferRequest);
  return response.data;
};

/**
 * Register a personal expense for the logged-in user
 */
export const createExpense = async (expenseRequest: ExpenseRequest): Promise<TransactionResponse> => {
  const storedToken = localStorage.getItem('token');
  const nowIso = expenseRequest.timestamp || new Date().toISOString();
  const clientUuid = makeClientUuid();

  // 1. Supabase Cloud Session
  if (isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) {
      const { data: rpcData, error: rpcError } = await supabase.rpc('record_transaction_rpc', {
        p_id: clientUuid,
        p_type: 'DEBIT',
        p_amount: expenseRequest.amount,
        p_category: expenseRequest.category,
        p_description: expenseRequest.description || 'Dépense personnelle',
        p_payment_method: 'Carte',
        p_timestamp: nowIso,
      });

      if (!rpcError) {
        const row = (rpcData && typeof rpcData === 'object' ? rpcData : {}) as Record<string, unknown>;
        return {
          id: (row.id as string | number) || clientUuid,
          amount: Number(row.amount ?? expenseRequest.amount),
          timestamp: String(row.timestamp || nowIso),
          type: 'DEBIT',
          category: (row.category as TransactionCategory) || expenseRequest.category,
          description: String(row.description || expenseRequest.description || 'Dépense personnelle'),
          senderAccountNumber: (row.sender_account_number as string | null) ?? null,
          recipientAccountNumber: null,
        };
      }

      if (!isMissingRpcError(rpcError, 'record_transaction_rpc')) {
        throw new Error(rpcError.message || 'Échec de la dépense.');
      }

      // Safe PGRST202 fallback (trigger updates wallet balance on INSERT)
      let { data: wallet } = await supabase
        .from('wallets')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (!wallet) {
        const newAcc = `SW-${Math.floor(1000000000 + Math.random() * 9000000000)}`;
        const { data: created } = await supabase
          .from('wallets')
          .insert({
            user_id: session.user.id,
            balance: 1000.0,
            currency: getActiveCurrency(),
            account_number: newAcc,
          })
          .select('*')
          .single();
        wallet = created;
      }

      const currentBalance = Number(wallet?.balance) || 0;
      if (currentBalance < expenseRequest.amount) {
        throw new Error('Solde insuffisant pour effectuer cette dépense.');
      }

      const { data: txRow, error: txError } = await supabase
        .from('transactions')
        .insert({
          id: clientUuid,
          user_id: session.user.id,
          amount: expenseRequest.amount,
          type: 'DEBIT',
          category: expenseRequest.category,
          description: expenseRequest.description || 'Dépense personnelle',
          payment_method: 'Carte',
          sender_account_number: wallet?.account_number || null,
          recipient_account_number: null,
          timestamp: nowIso,
          created_at: nowIso,
        })
        .select('*')
        .single();

      if (txError) throw new Error(txError.message || 'Échec de la dépense.');

      return {
        id: txRow?.id || clientUuid,
        amount: expenseRequest.amount,
        timestamp: txRow?.timestamp || nowIso,
        type: 'DEBIT',
        category: expenseRequest.category,
        description: expenseRequest.description || 'Dépense personnelle',
        senderAccountNumber: wallet?.account_number || null,
        recipientAccountNumber: null,
      };
    }
  }

  // 2. Local Account
  if (isLocalToken(storedToken)) {
    const account = findLocalAccountByToken(storedToken);
    if (account) {
      const ownerId = `local:${account.id}`;
      const stored = await db.wallet.get(account.accountNumber);
      const currency = stored?.currency || getActiveCurrency();
      const decimals = getCurrencyDecimals(currency);
      const current = stored?.balance ?? 0;
      if (current < expenseRequest.amount) {
        throw new Error('Solde local insuffisant pour cette dépense.');
      }

      const nextBalance = subMoney(current, expenseRequest.amount, decimals);
      await db.wallet.put({
        id: account.accountNumber,
        ownerId,
        balance: nextBalance,
        currency,
        updatedAt: nowIso,
      });

      const localTx = await syncEngine.enqueueTransaction({
        ownerId,
        amount: expenseRequest.amount,
        type: 'DEBIT',
        category: expenseRequest.category,
        description: expenseRequest.description || 'Dépense personnelle',
        paymentMethod: 'Carte',
        senderAccountNumber: account.accountNumber,
        recipientAccountNumber: null,
        timestamp: nowIso,
      });

      return {
        id: localTx.clientUuid || String(localTx.id || Date.now()),
        amount: expenseRequest.amount,
        timestamp: localTx.timestamp,
        type: 'DEBIT',
        category: expenseRequest.category,
        description: expenseRequest.description || 'Dépense personnelle',
        senderAccountNumber: account.accountNumber,
        recipientAccountNumber: null,
      };
    }
  }

  // 3. Demo Session (strictly Dexie, NEVER enqueued to sync_queue)
  if (storedToken === 'sw-demo-session') {
    await seedDemoData();
    const walletRow = await db.wallet.get(DEMO_ACCOUNT_NUMBER);
    const currency = walletRow?.currency || 'TND';
    const decimals = getCurrencyDecimals(currency);
    const current = walletRow?.balance ?? 0;
    if (current < expenseRequest.amount) {
      throw new Error('Solde démo insuffisant pour cette dépense.');
    }

    const nextBalance = subMoney(current, expenseRequest.amount, decimals);
    const desc = expenseRequest.description || 'Dépense personnelle';

    await db.transaction('rw', db.wallet, db.transactions, async () => {
      await db.wallet.put({
        id: DEMO_ACCOUNT_NUMBER,
        ownerId: DEMO_OWNER_ID,
        balance: nextBalance,
        currency,
        updatedAt: nowIso,
      });
      await db.transactions.add({
        ownerId: DEMO_OWNER_ID,
        clientUuid,
        remoteId: clientUuid,
        amount: expenseRequest.amount,
        type: 'DEBIT',
        category: expenseRequest.category,
        description: desc,
        timestamp: nowIso,
        localCreatedAt: nowIso,
        paymentMethod: 'Carte',
        senderAccountNumber: DEMO_ACCOUNT_NUMBER,
        recipientAccountNumber: null,
        syncStatus: 'synced',
      });
    });

    localStorage.setItem('sw_demo_balance', nextBalance.toFixed(decimals));

    return {
      id: clientUuid,
      amount: expenseRequest.amount,
      timestamp: nowIso,
      type: 'DEBIT',
      category: expenseRequest.category,
      description: desc,
      senderAccountNumber: DEMO_ACCOUNT_NUMBER,
      recipientAccountNumber: null,
    };
  }

  const response = await axiosInstance.post<TransactionResponse>('/v1/transactions/expense', expenseRequest);
  return response.data;
};

/**
 * Deposit funds into the logged-in user's wallet
 */
export const createDeposit = async (depositRequest: DepositRequest): Promise<TransactionResponse> => {
  const storedToken = localStorage.getItem('token');
  const nowIso = depositRequest.timestamp || new Date().toISOString();
  const clientUuid = makeClientUuid();

  // 1. Supabase Cloud Session
  if (isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) {
      const { data: rpcData, error: rpcError } = await supabase.rpc('record_transaction_rpc', {
        p_id: clientUuid,
        p_type: 'CREDIT',
        p_amount: depositRequest.amount,
        p_category: 'REVENUS',
        p_description: depositRequest.description || 'Dépôt de fonds',
        p_payment_method: 'Carte',
        p_timestamp: nowIso,
      });

      if (!rpcError) {
        const row = (rpcData && typeof rpcData === 'object' ? rpcData : {}) as Record<string, unknown>;
        return {
          id: (row.id as string | number) || clientUuid,
          amount: Number(row.amount ?? depositRequest.amount),
          timestamp: String(row.timestamp || nowIso),
          type: 'CREDIT',
          category: 'REVENUS',
          description: String(row.description || depositRequest.description || 'Dépôt de fonds'),
          senderAccountNumber: null,
          recipientAccountNumber: (row.recipient_account_number as string | null) ?? null,
        };
      }

      if (!isMissingRpcError(rpcError, 'record_transaction_rpc')) {
        throw new Error(rpcError.message || 'Échec du dépôt.');
      }

      // Safe PGRST202 fallback (trigger updates wallet balance on INSERT)
      let { data: wallet } = await supabase
        .from('wallets')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (!wallet) {
        const newAcc = `SW-${Math.floor(1000000000 + Math.random() * 9000000000)}`;
        const { data: created } = await supabase
          .from('wallets')
          .insert({
            user_id: session.user.id,
            balance: 1000.0,
            currency: getActiveCurrency(),
            account_number: newAcc,
          })
          .select('*')
          .single();
        wallet = created;
      }

      const { data: txRow, error: txError } = await supabase
        .from('transactions')
        .insert({
          id: clientUuid,
          user_id: session.user.id,
          amount: depositRequest.amount,
          type: 'CREDIT',
          category: 'REVENUS',
          description: depositRequest.description || 'Dépôt de fonds',
          payment_method: 'Carte',
          sender_account_number: null,
          recipient_account_number: wallet?.account_number || null,
          timestamp: nowIso,
          created_at: nowIso,
        })
        .select('*')
        .single();

      if (txError) throw new Error(txError.message || 'Échec du dépôt.');

      return {
        id: txRow?.id || clientUuid,
        amount: depositRequest.amount,
        timestamp: txRow?.timestamp || nowIso,
        type: 'CREDIT',
        category: 'REVENUS',
        description: depositRequest.description || 'Dépôt de fonds',
        senderAccountNumber: null,
        recipientAccountNumber: wallet?.account_number || null,
      };
    }
  }

  // 2. Local Account
  if (isLocalToken(storedToken)) {
    const account = findLocalAccountByToken(storedToken);
    if (account) {
      const ownerId = `local:${account.id}`;
      const stored = await db.wallet.get(account.accountNumber);
      const currency = stored?.currency || getActiveCurrency();
      const decimals = getCurrencyDecimals(currency);
      const nextBalance = addMoney(stored?.balance ?? 0, depositRequest.amount, decimals);

      await db.wallet.put({
        id: account.accountNumber,
        ownerId,
        balance: nextBalance,
        currency,
        updatedAt: nowIso,
      });

      const localTx = await syncEngine.enqueueTransaction({
        ownerId,
        amount: depositRequest.amount,
        type: 'CREDIT',
        category: 'REVENUS',
        description: depositRequest.description || 'Dépôt de fonds',
        paymentMethod: 'Carte',
        senderAccountNumber: null,
        recipientAccountNumber: account.accountNumber,
        timestamp: nowIso,
      });

      return {
        id: localTx.clientUuid || String(localTx.id || Date.now()),
        amount: depositRequest.amount,
        timestamp: localTx.timestamp,
        type: 'CREDIT',
        category: 'REVENUS',
        description: depositRequest.description || 'Dépôt de fonds',
        senderAccountNumber: null,
        recipientAccountNumber: account.accountNumber,
      };
    }
  }

  // 3. Demo Session (strictly Dexie, NEVER enqueued to sync_queue)
  if (storedToken === 'sw-demo-session') {
    await seedDemoData();
    const walletRow = await db.wallet.get(DEMO_ACCOUNT_NUMBER);
    const currency = walletRow?.currency || 'TND';
    const decimals = getCurrencyDecimals(currency);
    const nextBalance = addMoney(walletRow?.balance ?? 0, depositRequest.amount, decimals);
    const desc = depositRequest.description || 'Dépôt de fonds';

    await db.transaction('rw', db.wallet, db.transactions, async () => {
      await db.wallet.put({
        id: DEMO_ACCOUNT_NUMBER,
        ownerId: DEMO_OWNER_ID,
        balance: nextBalance,
        currency,
        updatedAt: nowIso,
      });
      await db.transactions.add({
        ownerId: DEMO_OWNER_ID,
        clientUuid,
        remoteId: clientUuid,
        amount: depositRequest.amount,
        type: 'CREDIT',
        category: 'REVENUS',
        description: desc,
        timestamp: nowIso,
        localCreatedAt: nowIso,
        paymentMethod: 'Carte',
        senderAccountNumber: null,
        recipientAccountNumber: DEMO_ACCOUNT_NUMBER,
        syncStatus: 'synced',
      });
    });

    localStorage.setItem('sw_demo_balance', nextBalance.toFixed(decimals));

    return {
      id: clientUuid,
      amount: depositRequest.amount,
      timestamp: nowIso,
      type: 'CREDIT',
      category: 'REVENUS',
      description: desc,
      senderAccountNumber: null,
      recipientAccountNumber: DEMO_ACCOUNT_NUMBER,
    };
  }

  const response = await axiosInstance.post<TransactionResponse>('/v1/transactions/deposit', depositRequest);
  return response.data;
};

/**
 * Undo / Delete a transaction and reverse its impact on wallet balance
 */
export const undoTransaction = async (transactionId: string | number): Promise<void> => {
  const idStr = String(transactionId ?? '').trim();
  if (!idStr) {
    throw new Error('Identifiant de transaction invalide.');
  }

  const storedToken = localStorage.getItem('token');

  // 1. Supabase Cloud Session
  if (isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) {
      const { error: rpcError } = await supabase.rpc('undo_transaction_rpc', {
        p_tx_id: idStr,
      });

      if (!rpcError) return;

      if (!isMissingRpcError(rpcError, 'undo_transaction_rpc')) {
        throw new Error(rpcError.message || "Impossible d'annuler cette transaction.");
      }

      // Safe PGRST202 fallback
      const { data: tx, error: fetchError } = await supabase
        .from('transactions')
        .select('*')
        .eq('id', idStr)
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (fetchError) {
        throw new Error(fetchError.message || 'Erreur lors de la recherche de la transaction.');
      }
      if (!tx) {
        throw new Error('Transaction introuvable.');
      }

      const { error: deleteError } = await supabase
        .from('transactions')
        .delete()
        .eq('id', idStr)
        .eq('user_id', session.user.id);

      if (deleteError) {
        throw new Error(deleteError.message || "Impossible de supprimer la transaction.");
      }

      const { data: wallet } = await supabase
        .from('wallets')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (wallet) {
        const decimals = getCurrencyDecimals(wallet.currency || 'TND');
        const currentBal = Number(wallet.balance) || 0;
        const amt = Number(tx.amount) || 0;
        const newBal = tx.type === 'DEBIT' ? addMoney(currentBal, amt, decimals) : subMoney(currentBal, amt, decimals);

        const { error: walletError } = await supabase
          .from('wallets')
          .update({ balance: newBal, updated_at: new Date().toISOString() })
          .eq('user_id', session.user.id);

        if (walletError) {
          throw new Error(walletError.message || 'Impossible de mettre à jour le solde.');
        }
      }
      return;
    }
  }

  // 2. Local Account (Dexie DB, owner-scoped)
  if (isLocalToken(storedToken)) {
    const account = findLocalAccountByToken(storedToken);
    if (!account) {
      throw new Error('Compte local introuvable.');
    }
    const ownerId = `local:${account.id}`;
    const ownerTxs = await db.transactions.where('ownerId').equals(ownerId).toArray();
    const tx = ownerTxs.find((t) => String(t.id) === idStr || t.clientUuid === idStr || String(t.remoteId) === idStr);
    if (!tx) {
      throw new Error('Transaction introuvable.');
    }

    await db.transaction('rw', db.wallet, db.transactions, db.sync_queue, async () => {
      const stored = await db.wallet.get(account.accountNumber);
      if (stored) {
        const decimals = getCurrencyDecimals(stored.currency || 'TND');
        const amt = Number(tx.amount) || 0;
        const newBal = tx.type === 'DEBIT' ? addMoney(stored.balance, amt, decimals) : subMoney(stored.balance, amt, decimals);
        await db.wallet.put({ ...stored, ownerId, balance: newBal, updatedAt: new Date().toISOString() });
      }
      if (tx.id !== undefined) {
        await db.transactions.delete(tx.id);
      }
      if (tx.clientUuid) {
        await db.sync_queue.where('clientUuid').equals(tx.clientUuid).delete();
      }
    });
    await syncEngine.refreshPendingCount();
    return;
  }

  // 3. Demo Session (Dexie DB, ownerId = 'demo')
  if (storedToken === 'sw-demo-session') {
    const demoTxs = await db.transactions.where('ownerId').equals(DEMO_OWNER_ID).toArray();
    const tx = demoTxs.find((t) => String(t.id) === idStr || t.clientUuid === idStr || String(t.remoteId) === idStr);
    if (!tx) {
      throw new Error('Transaction introuvable.');
    }

    const walletRow = await db.wallet.get(DEMO_ACCOUNT_NUMBER);
    const currency = walletRow?.currency || 'TND';
    const decimals = getCurrencyDecimals(currency);
    const current = walletRow?.balance ?? 0;
    const amt = Number(tx.amount) || 0;
    const newBal = tx.type === 'DEBIT' ? addMoney(current, amt, decimals) : subMoney(current, amt, decimals);

    await db.transaction('rw', db.wallet, db.transactions, async () => {
      await db.wallet.put({
        id: DEMO_ACCOUNT_NUMBER,
        ownerId: DEMO_OWNER_ID,
        balance: newBal,
        currency,
        updatedAt: new Date().toISOString(),
      });
      if (tx.id !== undefined) {
        await db.transactions.delete(tx.id);
      }
    });

    localStorage.setItem('sw_demo_balance', newBal.toFixed(decimals));
    return;
  }

  // 4. Spring Boot Backend API
  await axiosInstance.delete(`/v1/transactions/${encodeURIComponent(idStr)}`);
};

/**
 * Get the transaction history for the logged-in user
 */
export const getTransactionHistory = async (): Promise<TransactionResponse[]> => {
  const storedToken = localStorage.getItem('token');

  // 1. Supabase Cloud Session
  if (isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', session.user.id)
        .order('timestamp', { ascending: false });

      if (!error && Array.isArray(data)) {
        return data.map((row) => ({
          id: row.id,
          amount: Number(row.amount),
          timestamp: row.timestamp || row.created_at,
          type: row.type as TransactionType,
          category: (row.category as TransactionCategory) || null,
          description: row.description ?? null,
          senderAccountNumber: row.sender_account_number ?? null,
          recipientAccountNumber: row.recipient_account_number ?? null,
        }));
      }
      return [];
    }
  }

  // 2. Local Account (Dexie DB, owner-scoped)
  if (isLocalToken(storedToken)) {
    const account = findLocalAccountByToken(storedToken);
    if (!account) return [];
    const ownerId = `local:${account.id}`;
    const localTxs = await db.transactions
      .where('ownerId')
      .equals(ownerId)
      .toArray()
      .catch(() => []);

    return localTxs
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .map((local) => ({
        id: local.clientUuid || String(local.id ?? Date.now()),
        amount: Number(local.amount),
        timestamp: local.timestamp,
        type: local.type,
        category: (local.category as TransactionCategory) || null,
        description: local.description ?? null,
        senderAccountNumber: local.senderAccountNumber ?? null,
        recipientAccountNumber: local.recipientAccountNumber ?? null,
      }));
  }

  // 3. Demo Session (Dexie DB, owner-scoped)
  if (storedToken === 'sw-demo-session') {
    await seedDemoData();
    const demoTxs = await db.transactions
      .where('ownerId')
      .equals(DEMO_OWNER_ID)
      .toArray()
      .catch(() => []);

    return demoTxs
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .map((local) => ({
        id: local.clientUuid || String(local.id ?? Date.now()),
        amount: Number(local.amount),
        timestamp: local.timestamp,
        type: local.type,
        category: (local.category as TransactionCategory) || null,
        description: local.description ?? null,
        senderAccountNumber: local.senderAccountNumber ?? null,
        recipientAccountNumber: local.recipientAccountNumber ?? null,
      }));
  }

  try {
    const response = await axiosInstance.get<TransactionResponse[]>('/v1/transactions/history');
    return Array.isArray(response.data) ? response.data : [];
  } catch (err) {
    console.warn('Erreur appel getTransactionHistory API:', err);
    return [];
  }
};
