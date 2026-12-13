import { useSyncExternalStore } from 'react';
import { db, getCurrentOwnerId, type LocalTransaction, type SyncQueueItem } from '../lib/db';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export const MAX_SYNC_ATTEMPTS = 5;
const SIMULATE_OFFLINE_KEY = 'sw_simulate_offline';

export interface SyncEngineState {
  isOnline: boolean;
  simulatedOffline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  queueItems: SyncQueueItem[];
  lastSyncTime: string | null;
  lastError: string | null;
  hasCloudConnection: boolean;
}

class SyncEngine {
  private networkOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private simulatedOffline: boolean =
    typeof window !== 'undefined' && localStorage.getItem(SIMULATE_OFFLINE_KEY) === 'true';
  private isSyncing: boolean = false;
  private pendingCount: number = 0;
  private failedCount: number = 0;
  private queueItems: SyncQueueItem[] = [];
  private lastSyncTime: string | null = null;
  private lastError: string | null = null;
  private listeners = new Set<() => void>();
  private syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshot: SyncEngineState;

  constructor() {
    this.snapshot = this.buildSnapshot();

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);

      void this.refreshPendingCount();

      if (this.effectiveOnline && isSupabaseConfigured) {
        setTimeout(() => {
          void this.triggerSync();
        }, 1500);
      }
    }
  }

  private get effectiveOnline(): boolean {
    return this.networkOnline && !this.simulatedOffline;
  }

  private buildSnapshot(): SyncEngineState {
    return {
      isOnline: this.effectiveOnline,
      simulatedOffline: this.simulatedOffline,
      isSyncing: this.isSyncing,
      pendingCount: this.pendingCount,
      failedCount: this.failedCount,
      queueItems: this.queueItems,
      lastSyncTime: this.lastSyncTime,
      lastError: this.lastError,
      hasCloudConnection: isSupabaseConfigured,
    };
  }

  private handleOnline = () => {
    this.networkOnline = true;
    this.notify();
    if (this.effectiveOnline) {
      this.scheduleSync(500);
    }
  };

  private handleOffline = () => {
    this.networkOnline = false;
    this.notify();
  };

  private notify() {
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((listener) => listener());
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): SyncEngineState => {
    return this.snapshot;
  };

  public setSimulatedOffline(enabled: boolean): void {
    this.simulatedOffline = enabled;
    if (typeof window !== 'undefined') {
      localStorage.setItem(SIMULATE_OFFLINE_KEY, String(enabled));
    }
    this.notify();
    if (!enabled && this.networkOnline && isSupabaseConfigured) {
      this.scheduleSync(300);
    }
  }

  public async refreshPendingCount(): Promise<number> {
    try {
      const ownerId = getCurrentOwnerId();
      if (ownerId === 'demo') {
        const changed =
          this.pendingCount !== 0 || this.failedCount !== 0 || this.queueItems.length !== 0;
        this.pendingCount = 0;
        this.failedCount = 0;
        this.queueItems = [];
        if (changed) this.notify();
        return 0;
      }

      const allItems = await db.sync_queue.orderBy('id').toArray();
      const ownerItems = allItems.filter((item) => item.ownerId !== 'demo' && (!item.ownerId || item.ownerId === ownerId));
      const pending = ownerItems.filter((item) => item.attempts < MAX_SYNC_ATTEMPTS).length;
      const failed = ownerItems.filter((item) => item.attempts >= MAX_SYNC_ATTEMPTS).length;

      this.queueItems = ownerItems;
      this.pendingCount = pending;
      this.failedCount = failed;
      this.notify();
      return pending;
    } catch {
      return this.pendingCount;
    }
  }

  public scheduleSync(delayMs = 1000) {
    if (this.syncDebounceTimer) {
      clearTimeout(this.syncDebounceTimer);
    }
    this.syncDebounceTimer = setTimeout(() => {
      void this.triggerSync();
    }, delayMs);
  }

  /**
   * Enqueue a new transaction creation (works seamlessly offline).
   * Never enqueues to sync_queue in demo mode.
   */
  public async enqueueTransaction(txData: {
    amount: number;
    type: 'DEBIT' | 'CREDIT';
    category?: string | null;
    description?: string | null;
    timestamp?: string;
    senderAccountNumber?: string | null;
    recipientAccountNumber?: string | null;
    paymentMethod?: string | null;
    ownerId?: string;
  }): Promise<LocalTransaction> {
    const ownerId = txData.ownerId || getCurrentOwnerId();
    const clientUuid = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const nowIso = new Date().toISOString();

    const isDemo = ownerId === 'demo';

    const localTx: LocalTransaction = {
      ownerId,
      amount: txData.amount,
      type: txData.type,
      category: txData.category || null,
      description: txData.description || null,
      timestamp: txData.timestamp || nowIso,
      localCreatedAt: nowIso,
      paymentMethod: txData.paymentMethod || 'Carte',
      senderAccountNumber: txData.senderAccountNumber || null,
      recipientAccountNumber: txData.recipientAccountNumber || null,
      syncStatus: isDemo ? 'synced' : 'pending',
      clientUuid,
    };

    const insertedId = await db.transactions.add(localTx);
    localTx.id = insertedId;

    if (isDemo) {
      await this.refreshPendingCount();
      return localTx;
    }

    const queueItem: SyncQueueItem = {
      ownerId,
      clientUuid,
      action: 'CREATE',
      entity: 'transaction',
      payload: {
        ...localTx,
        localId: insertedId,
      },
      createdAt: nowIso,
      attempts: 0,
    };
    await db.sync_queue.add(queueItem);

    await this.refreshPendingCount();

    if (this.effectiveOnline && isSupabaseConfigured) {
      this.scheduleSync(300);
    }

    return localTx;
  }

  /**
   * Sequential atomic synchronization worker with Supabase
   */
  public async triggerSync(): Promise<void> {
    if (this.isSyncing) return;
    if (getCurrentOwnerId() === 'demo') {
      await this.refreshPendingCount();
      return;
    }
    if (!this.effectiveOnline) {
      await this.refreshPendingCount();
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      await this.refreshPendingCount();
      return;
    }

    this.isSyncing = true;
    this.notify();

    try {
      const ownerId = getCurrentOwnerId();
      const allQueue = await db.sync_queue.orderBy('id').toArray();
      const eligible = allQueue.filter(
        (item) =>
          item.ownerId !== 'demo' &&
          (!item.ownerId || item.ownerId === ownerId) &&
          item.attempts < MAX_SYNC_ATTEMPTS
      );

      for (const item of eligible) {
        if (!this.effectiveOnline) break;

        try {
          if (item.entity === 'transaction' && item.action === 'CREATE') {
            await this.syncTransactionCreate(item);
          }
          if (item.id !== undefined) {
            await db.sync_queue.delete(item.id);
          }
          this.lastError = null;
        } catch (itemError: unknown) {
          console.warn('[SyncEngine] Failed sync item:', item.id, itemError);
          const errorMsg = itemError instanceof Error ? itemError.message : String(itemError);
          const nextAttempts = (item.attempts || 0) + 1;
          this.lastError = errorMsg;

          if (item.id !== undefined) {
            await db.sync_queue.update(item.id, {
              attempts: nextAttempts,
              lastError: errorMsg,
            });
          }

          if (nextAttempts >= MAX_SYNC_ATTEMPTS) {
            await db.transactions
              .where('clientUuid')
              .equals(item.clientUuid)
              .modify({ syncStatus: 'failed' });
          }
        }
      }

      this.lastSyncTime = new Date().toISOString();
    } catch (err) {
      console.error('[SyncEngine] Global sync error:', err);
      this.lastError = err instanceof Error ? err.message : String(err);
    } finally {
      this.isSyncing = false;
      await this.refreshPendingCount();
      this.notify();
    }
  }

  public async retryItem(id: number): Promise<void> {
    const item = await db.sync_queue.get(id);
    if (!item || item.ownerId === 'demo') return;

    await db.sync_queue.update(id, { attempts: 0, lastError: null });
    await db.transactions
      .where('clientUuid')
      .equals(item.clientUuid)
      .modify({ syncStatus: 'pending' });
    this.lastError = null;
    await this.refreshPendingCount();
    await this.triggerSync();
  }

  public async discardItem(id: number): Promise<void> {
    const item = await db.sync_queue.get(id);
    if (!item) return;

    await db.sync_queue.delete(id);
    await db.transactions
      .where('clientUuid')
      .equals(item.clientUuid)
      .modify({ syncStatus: 'failed' });
    await this.refreshPendingCount();
  }

  public async retryAllFailed(): Promise<void> {
    const ownerId = getCurrentOwnerId();
    if (ownerId === 'demo') return;

    const items = await db.sync_queue.toArray();
    const targets = items.filter(
      (i) => i.ownerId !== 'demo' && (!i.ownerId || i.ownerId === ownerId) && (i.attempts >= MAX_SYNC_ATTEMPTS || Boolean(i.lastError))
    );

    for (const item of targets) {
      if (item.id !== undefined) {
        await db.sync_queue.update(item.id, { attempts: 0, lastError: null });
        await db.transactions
          .where('clientUuid')
          .equals(item.clientUuid)
          .modify({ syncStatus: 'pending' });
      }
    }

    this.lastError = null;
    await this.refreshPendingCount();
    await this.triggerSync();
  }

  private async syncTransactionCreate(item: SyncQueueItem): Promise<void> {
    if (!supabase) return;

    const payload = item.payload as Partial<LocalTransaction> & { localId?: number | string };

    const { data: authData, error: authError } = await supabase.auth.getUser();
    const userId = authData?.user?.id ?? null;
    if (authError || !userId) {
      throw new Error('Connexion Cloud requise pour synchroniser cette transaction.');
    }

    const txTimestamp = payload.timestamp || new Date().toISOString();
    const txType = payload.type || 'DEBIT';
    const txAmount = Number(payload.amount);
    const txCategory = payload.category || 'AUTRE';
    const txDescription = payload.description || 'Transaction';
    const txPaymentMethod = payload.paymentMethod || 'Carte';

    let remoteId: string = item.clientUuid;

    const { data: rpcData, error: rpcError } = await supabase.rpc('record_transaction_rpc', {
      p_id: item.clientUuid,
      p_type: txType,
      p_amount: txAmount,
      p_category: txCategory,
      p_description: txDescription,
      p_payment_method: txPaymentMethod,
      p_timestamp: txTimestamp,
    });

    if (rpcError) {
      const isMissingRpc =
        rpcError.code === 'PGRST202' ||
        String(rpcError.message || '').includes('record_transaction_rpc');

      if (!isMissingRpc) {
        throw new Error(rpcError.message || 'Échec de synchronisation RPC.');
      }

      // Safe fallback for older Supabase schemas without RPC:
      // Idempotent upsert ONLY (do NOT mutate wallets.balance client-side; DB trigger handles balance).
      const { data: upsertData, error: upsertError } = await supabase
        .from('transactions')
        .upsert(
          {
            id: item.clientUuid,
            user_id: userId,
            amount: txAmount,
            type: txType,
            category: txCategory,
            description: txDescription,
            payment_method: txPaymentMethod,
            timestamp: txTimestamp,
            created_at: payload.localCreatedAt || txTimestamp,
          },
          { onConflict: 'id' }
        )
        .select('id')
        .single();

      if (upsertError) {
        throw new Error(upsertError.message || 'Échec de synchronisation Cloud.');
      }
      if (upsertData?.id) {
        remoteId = String(upsertData.id);
      }
    } else if (rpcData && typeof rpcData === 'object' && 'id' in rpcData) {
      remoteId = String((rpcData as { id: string | number }).id);
    }

    // Mark local transaction as 'synced' in IndexedDB
    const localTx = await db.transactions.where('clientUuid').equals(item.clientUuid).first();
    if (localTx && localTx.id !== undefined) {
      await db.transactions.update(localTx.id, {
        syncStatus: 'synced',
        remoteId,
      });
    }
  }
}

export const syncEngine = new SyncEngine();

/**
 * React Hook to access reactive syncEngine state
 */
export function useSyncEngine(): SyncEngineState & {
  triggerSync: () => Promise<void>;
  enqueueTransaction: typeof syncEngine.enqueueTransaction;
  setSimulatedOffline: (enabled: boolean) => void;
  retryItem: (id: number) => Promise<void>;
  discardItem: (id: number) => Promise<void>;
  retryAllFailed: () => Promise<void>;
} {
  const state = useSyncExternalStore(syncEngine.subscribe, syncEngine.getSnapshot);

  return {
    ...state,
    triggerSync: () => syncEngine.triggerSync(),
    enqueueTransaction: (txData) => syncEngine.enqueueTransaction(txData),
    setSimulatedOffline: (enabled) => syncEngine.setSimulatedOffline(enabled),
    retryItem: (id) => syncEngine.retryItem(id),
    discardItem: (id) => syncEngine.discardItem(id),
    retryAllFailed: () => syncEngine.retryAllFailed(),
  };
}
