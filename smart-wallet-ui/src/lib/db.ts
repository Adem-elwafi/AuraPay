import Dexie, { type Table } from 'dexie';
import type {
  CardStatus,
  MoneyRequestDirection,
  MoneyRequestStatus,
  RecurringCadence,
  TransactionSplit,
  WalletType,
} from '../api/types';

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
  notes?: string | null;
  tags?: string[];
  splits?: TransactionSplit[];
  receiptUrl?: string | null;
  walletId?: string | number | null;
}

export interface LocalWallet {
  id: string; // Account number or unique wallet ID
  ownerId?: string;
  balance: number;
  currency: string;
  updatedAt: string;
  label?: string;
  walletType?: WalletType;
  isPrimary?: boolean;
}

export interface LocalBudget {
  id: string;
  ownerId: string;
  category: string;
  monthlyLimit: number;
  monthYear: string;
  rollover: boolean;
  updatedAt: string;
}

export interface LocalCard {
  id: string;
  ownerId: string;
  walletId?: string | number | null;
  label: string;
  maskedPan: string;
  last4: string;
  expiry: string;
  status: CardStatus;
  dailyLimit: number;
  monthlyLimit: number;
  onlineEnabled: boolean;
  contactlessEnabled: boolean;
  updatedAt: string;
}

export interface LocalBeneficiary {
  id: string;
  ownerId: string;
  name: string;
  accountNumber: string;
  handle?: string | null;
  phone?: string | null;
  email?: string | null;
  bankLabel?: string | null;
  favorite?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LocalMoneyRequest {
  id: string;
  ownerId: string;
  direction: MoneyRequestDirection;
  counterpartyAccountNumber: string;
  counterpartyName: string;
  amount: number;
  currency: string;
  note?: string | null;
  status: MoneyRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LocalSavingsGoal {
  id: string;
  ownerId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  currency: string;
  targetDate?: string | null;
  icon?: string | null;
  color?: string | null;
  walletId?: string | number | null;
  roundUpEnabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LocalRecurringBill {
  id: string;
  ownerId: string;
  title: string;
  provider?: string | null;
  amount: number;
  currency: string;
  category: string;
  type: 'DEBIT' | 'CREDIT';
  cadence: RecurringCadence;
  nextDueDate: string;
  autoPay?: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LocalCategorizationRule {
  id: string;
  ownerId: string;
  pattern: string;
  category: string;
  priority: number;
  enabled: boolean;
  createdAt: string;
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
  budgets!: Table<LocalBudget, string>;
  cards!: Table<LocalCard, string>;
  beneficiaries!: Table<LocalBeneficiary, string>;
  money_requests!: Table<LocalMoneyRequest, string>;
  savings_goals!: Table<LocalSavingsGoal, string>;
  recurring_bills!: Table<LocalRecurringBill, string>;
  categorization_rules!: Table<LocalCategorizationRule, string>;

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

    this.version(3).stores({
      transactions: '++id, ownerId, remoteId, timestamp, type, category, syncStatus, clientUuid, localCreatedAt, walletId',
      wallet: 'id, ownerId, updatedAt, isPrimary',
      sync_queue: '++id, ownerId, clientUuid, action, entity, createdAt, attempts',
      user_settings: 'key',
      budgets: 'id, ownerId, [ownerId+monthYear], category, monthYear',
      cards: 'id, ownerId, walletId, status',
    });

    this.version(4).stores({
      transactions: '++id, ownerId, remoteId, timestamp, type, category, syncStatus, clientUuid, localCreatedAt, walletId',
      wallet: 'id, ownerId, updatedAt, isPrimary',
      sync_queue: '++id, ownerId, clientUuid, action, entity, createdAt, attempts',
      user_settings: 'key',
      budgets: 'id, ownerId, [ownerId+monthYear], category, monthYear',
      cards: 'id, ownerId, walletId, status',
      beneficiaries: 'id, ownerId, accountNumber, handle',
      money_requests: 'id, ownerId, status, direction, createdAt',
      savings_goals: 'id, ownerId, targetDate',
      recurring_bills: 'id, ownerId, nextDueDate, active',
      categorization_rules: 'id, ownerId, priority',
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
