import Dexie, { type Table } from 'dexie';

export type SyncStatus = 'synced' | 'pending' | 'failed';
export type SyncAction = 'CREATE' | 'UPDATE' | 'DELETE';
export type SyncEntity = 'transaction' | 'wallet';

export interface LocalTransaction {
  id?: number | string; // Local primary key (number or UUID string)
  ownerId?: string; // Per-owner isolation ('demo' | 'local:<id>' | 'cloud:<uid>' | 'api:<user>' | 'legacy')
  remoteId?: string | number | null; // Supabase or API remote ID
  amount: number;
  type: 'DEBIT' | 'CREDIT';
  category?: string | null;
  description?: string | null;
  timestamp: string;
  paymentMethod?: string | null;
  syncStatus: SyncStatus;
  localCreatedAt: string;
  senderAccountNumber?: string | null;
  recipientAccountNumber?: string | null;
  clientUuid?: string; // Idempotency UUID
}

export interface LocalWallet {
  id: string; // Account number or unique wallet ID
  ownerId?: string;
  balance: number;
  currency: string;
  updatedAt: string;
}

export interface SyncQueueItem {
  id?: number;
  ownerId?: string;
  clientUuid: string; // Unique idempotency key
  action: SyncAction;
  entity: SyncEntity;
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError?: string | null;
}

export interface UserSetting {
  key: string;
  value: unknown;
}

export class SmartWalletDatabase extends Dexie {
  transactions!: Table<LocalTransaction, string | number>;
  wallet!: Table<LocalWallet, string>;
  sync_queue!: Table<SyncQueueItem, number>;
  user_settings!: Table<UserSetting, string>;

  constructor() {
    super('SmartWalletDB');

    this.version(1).stores({
      transactions: '++id, remoteId, timestamp, type, category, syncStatus, clientUuid, localCreatedAt',
      wallet: 'id, updatedAt',
      sync_queue: '++id, clientUuid, action, entity, createdAt, attempts',
      user_settings: 'key',
    });

    this.version(2)
      .stores({
        transactions: '++id, ownerId, remoteId, timestamp, type, category, syncStatus, clientUuid, localCreatedAt',
        wallet: 'id, ownerId, updatedAt',
        sync_queue: '++id, ownerId, clientUuid, action, entity, createdAt, attempts',
        user_settings: 'key',
      })
      .upgrade(async (tx) => {
        await tx
          .table('transactions')
          .toCollection()
          .modify((row: LocalTransaction) => {
            if (!row.ownerId) row.ownerId = 'legacy';
          });
        await tx
          .table('wallet')
          .toCollection()
          .modify((row: LocalWallet) => {
            if (!row.ownerId) row.ownerId = 'legacy';
          });
        await tx
          .table('sync_queue')
          .toCollection()
          .modify((row: SyncQueueItem) => {
            if (!row.ownerId) row.ownerId = 'legacy';
          });
      });
  }
}

export const db = new SmartWalletDatabase();

export const LOCAL_TOKEN_PREFIX_CONST = 'sw-local-';

/**
 * Synchronous owner identifier used to isolate Dexie records across sessions:
 *   'demo' | 'local:<id>' | 'cloud:<uid>' | 'api:<username>' | 'anon'
 */
export function getCurrentOwnerId(): string {
  if (typeof window === 'undefined') return 'anon';
  const token = localStorage.getItem('token');
  if (token === 'sw-demo-session') return 'demo';
  if (token && token.startsWith(LOCAL_TOKEN_PREFIX_CONST)) {
    return `local:${token.slice(LOCAL_TOKEN_PREFIX_CONST.length)}`;
  }
  const supabaseUid = localStorage.getItem('sw_supabase_uid');
  if (supabaseUid && supabaseUid.trim()) {
    return `cloud:${supabaseUid.trim()}`;
  }
  const apiUser = localStorage.getItem('sw_api_user');
  if (apiUser && apiUser.trim()) {
    return `api:${apiUser.trim()}`;
  }
  return 'anon';
}
