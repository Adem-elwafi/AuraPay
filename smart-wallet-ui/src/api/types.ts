// Le backend (AuthenticationResponse) ne renvoie que le JWT
export interface AuthResponse {
    token: string;
}

export interface Wallet {
    id?: number | string;
    accountNumber: string;
    balance: number;
    currency: string;
    active?: boolean;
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

export interface TransactionResponse {
    id: number | string;
    amount: number;
    timestamp: string;
    type: TransactionType;
    category: TransactionCategory | null;
    description: string | null;
    senderAccountNumber: string | null;
    recipientAccountNumber: string | null;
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
