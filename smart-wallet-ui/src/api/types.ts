// Le backend (AuthenticationResponse) ne renvoie que le JWT
export interface AuthResponse {
    token: string;
}

export type WalletType = 'MAIN' | 'CASH' | 'SAVINGS' | 'FX';

export interface Wallet {
    id?: number | string;
    accountNumber: string;
    balance: number;
    currency: string;
    active?: boolean;
    label?: string;
    walletType?: WalletType;
    isPrimary?: boolean;
}

export interface CreateWalletRequest {
    label: string;
    currency: string;
    walletType: WalletType;
    initialBalance?: number;
}

export interface InterWalletTransferRequest {
    fromWalletId: string | number;
    toWalletId: string | number;
    amount: number;
    description?: string;
}

export type WalletResponse = Wallet;

export type TransactionType = 'DEBIT' | 'CREDIT';

export interface TransferRequest {
    recipientAccountNumber: string;
    amount: number;
    description: string;
    timestamp?: string;
}

export type TransactionCategory =
    | 'ALIMENTATION'
    | 'CAFE'
    | 'LOGEMENT'
    | 'FACTURES'
    | 'TRANSPORT'
    | 'SANTE'
    | 'LOISIRS'
    | 'SHOPPING'
    | 'REVENUS'
    | 'AUTRE'
    | (string & {});

export interface ExpenseRequest {
    amount: number;
    category: TransactionCategory;
    description: string;
    timestamp?: string;
}

export interface DepositRequest {
    amount: number;
    description?: string;
    timestamp?: string;
}

export interface TransactionSplit {
    category: TransactionCategory;
    amount: number;
}

export interface UpdateTransactionRequest {
    category?: TransactionCategory;
    description?: string;
    timestamp?: string;
    notes?: string | null;
    tags?: string[];
    splits?: TransactionSplit[];
    receiptUrl?: string | null;
}

export interface TransactionResponse {
    id: number | string;
    amount: number;
    timestamp: string;
    type: TransactionType;
    category: TransactionCategory | null;
    description: string | null;
    senderAccountNumber: string | null;
    recipientAccountNumber: string | null;
    notes?: string | null;
    tags?: string[];
    splits?: TransactionSplit[];
    receiptUrl?: string | null;
    walletId?: string | number | null;
}

export interface CategoryBudget {
    id: string;
    category: string;
    monthlyLimit: number;
    monthYear: string;
    rollover: boolean;
}

export interface UpsertBudgetRequest {
    category: string;
    monthlyLimit: number;
    monthYear: string;
    rollover?: boolean;
}

export type CardStatus = 'ACTIVE' | 'FROZEN' | 'CANCELLED';

export interface CardModel {
    id: string;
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
}

export interface CreateCardRequest {
    label: string;
    walletId?: string | number;
    dailyLimit?: number;
    monthlyLimit?: number;
    onlineEnabled?: boolean;
    contactlessEnabled?: boolean;
}

export interface UpdateCardRequest {
    label?: string;
    status?: CardStatus;
    dailyLimit?: number;
    monthlyLimit?: number;
    onlineEnabled?: boolean;
    contactlessEnabled?: boolean;
}

/** Transaction as displayed in the UI: server data, or a local offline entry not yet synchronised. */
export type DisplayTransaction = TransactionResponse & { pendingSync?: boolean };

export interface DashboardStatsResponse {
    totalRevenues: number;
    totalExpenses: number;
    totalSavings: number;
    revenuesTrend: number;
    expensesTrend: number;
    savingsTrend: number;
}

export interface ChartDataPoint {
    label: string;
    amount: number;
    date?: string;
    dailyInflow?: number;
    dailyOutflow?: number;
    dailyNet?: number;
}

export interface ApiError {
    message: string;
}

// Miroir de ProfileResponse : le backend n'expose pas l'id utilisateur
export interface Profile {
    id?: number | string;
    username: string;
    email: string;
    fullName?: string | null;
    avatarUrl?: string | null;
}

export interface UpdateProfileRequest {
    email: string;
    fullName?: string;
    avatarUrl?: string;
}

/* ------------------------------------------------------------------ Stage 3B */

export interface Beneficiary {
    id: string;
    name: string;
    accountNumber: string;
    handle?: string | null;
    phone?: string | null;
    email?: string | null;
    bankLabel?: string | null;
    favorite?: boolean;
    createdAt?: string;
}

export interface CreateBeneficiaryRequest {
    name: string;
    accountNumber: string;
    handle?: string;
    phone?: string;
    email?: string;
    bankLabel?: string;
    favorite?: boolean;
}

export interface RecipientLookupResult {
    accountNumber: string;
    displayName: string;
    handle?: string | null;
    email?: string | null;
    phone?: string | null;
    source: 'beneficiary' | 'directory' | 'wallet' | 'manual';
}

export type MoneyRequestDirection = 'INCOMING' | 'OUTGOING';
export type MoneyRequestStatus = 'PENDING' | 'PAID' | 'DECLINED' | 'CANCELLED';

export interface MoneyRequest {
    id: string;
    direction: MoneyRequestDirection;
    counterpartyAccountNumber: string;
    counterpartyName: string;
    amount: number;
    currency: string;
    note?: string | null;
    status: MoneyRequestStatus;
    createdAt: string;
    updatedAt?: string;
}

export interface CreateMoneyRequest {
    counterpartyAccountNumber: string;
    counterpartyName?: string;
    amount: number;
    currency?: string;
    note?: string;
}

export interface SavingsGoal {
    id: string;
    name: string;
    targetAmount: number;
    currentAmount: number;
    currency: string;
    targetDate?: string | null;
    icon?: string | null;
    color?: string | null;
    walletId?: string | number | null;
    roundUpEnabled?: boolean;
    createdAt?: string;
    updatedAt?: string;
}

export interface CreateSavingsGoalRequest {
    name: string;
    targetAmount: number;
    initialAmount?: number;
    currency?: string;
    targetDate?: string;
    icon?: string;
    color?: string;
    roundUpEnabled?: boolean;
}

export type RecurringCadence = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

export interface RecurringBill {
    id: string;
    title: string;
    provider?: string | null;
    amount: number;
    currency: string;
    category: TransactionCategory;
    type: TransactionType;
    cadence: RecurringCadence;
    nextDueDate: string;
    autoPay?: boolean;
    active: boolean;
    createdAt?: string;
    updatedAt?: string;
}

export interface CreateRecurringBillRequest {
    title: string;
    provider?: string;
    amount: number;
    currency?: string;
    category: TransactionCategory;
    type?: TransactionType;
    cadence: RecurringCadence;
    nextDueDate: string;
    autoPay?: boolean;
    active?: boolean;
}

export interface CategorizationRule {
    id: string;
    pattern: string;
    category: TransactionCategory;
    priority: number;
    enabled?: boolean;
    createdAt?: string;
}

export interface CreateCategorizationRuleRequest {
    pattern: string;
    category: TransactionCategory;
    priority?: number;
    enabled?: boolean;
}
