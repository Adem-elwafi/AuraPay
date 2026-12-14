import type {
  Beneficiary,
  CardModel,
  CategorizationRule,
  CategoryBudget,
  ChartDataPoint,
  CreateBeneficiaryRequest,
  CreateCardRequest,
  CreateCategorizationRuleRequest,
  CreateMoneyRequest,
  CreateRecurringBillRequest,
  CreateSavingsGoalRequest,
  CreateWalletRequest,
  DashboardStatsResponse,
  DepositRequest,
  ExpenseRequest,
  InterWalletTransferRequest,
  MoneyRequest,
  RecipientLookupResult,
  RecurringBill,
  SavingsGoal,
  TransactionResponse,
  TransferRequest,
  UpdateCardRequest,
  UpdateTransactionRequest,
  UpsertBudgetRequest,
  Wallet,
} from '../../api/types';

export type SessionMode = 'demo' | 'local' | 'supabase' | 'spring';

export interface TransactionPageQuery {
  cursor?: string | null;
  limit?: number;
  category?: string | null;
  type?: 'DEBIT' | 'CREDIT' | null;
  q?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
}

export interface TransactionPage {
  items: TransactionResponse[];
  nextCursor: string | null;
  totalCount: number;
  hasMore: boolean;
}

export interface DashboardAnalyticsBundle {
  stats: DashboardStatsResponse;
  chart: ChartDataPoint[];
}

export interface ITransactionRepo {
  listAll(): Promise<TransactionResponse[]>;
  listPage(query?: TransactionPageQuery): Promise<TransactionPage>;
  createExpense(req: ExpenseRequest): Promise<TransactionResponse>;
  createDeposit(req: DepositRequest): Promise<TransactionResponse>;
  initiateTransfer(req: TransferRequest): Promise<TransactionResponse>;
  update(id: string | number, patch: UpdateTransactionRequest): Promise<TransactionResponse>;
  undo(id: string | number): Promise<void>;
}

export interface IAnalyticsRepo {
  getDashboardStats(): Promise<DashboardStatsResponse>;
  getDashboardChart(): Promise<ChartDataPoint[]>;
  getDashboardBundle(): Promise<DashboardAnalyticsBundle>;
}

export interface IWalletRepo {
  getCurrentAccountNumber(): Promise<string | null>;
  listWallets(): Promise<Wallet[]>;
  createWallet(req: CreateWalletRequest): Promise<Wallet>;
  transferBetweenWallets(req: InterWalletTransferRequest): Promise<TransactionResponse>;
}

export interface IBudgetRepo {
  getMonthlyLimit(): number;
  setMonthlyLimit(limit: number): void;
  list(monthYear?: string): Promise<CategoryBudget[]>;
  upsert(req: UpsertBudgetRequest): Promise<CategoryBudget>;
  remove(id: string): Promise<void>;
}

export interface ICardRepo {
  isFrozen(): boolean;
  setFrozen(frozen: boolean): void;
  list(): Promise<CardModel[]>;
  create(req: CreateCardRequest): Promise<CardModel>;
  update(id: string, patch: UpdateCardRequest): Promise<CardModel>;
}

export interface IContactRepo {
  listRecentFromHistory(history: TransactionResponse[]): Array<{ id: string; name: string; walletId: string }>;
}

export interface IBeneficiaryRepo {
  list(): Promise<Beneficiary[]>;
  create(req: CreateBeneficiaryRequest): Promise<Beneficiary>;
  remove(id: string): Promise<void>;
  toggleFavorite(id: string): Promise<Beneficiary>;
  lookupRecipient(identifier: string): Promise<RecipientLookupResult | null>;
}

export interface IMoneyRequestRepo {
  list(): Promise<MoneyRequest[]>;
  create(req: CreateMoneyRequest): Promise<MoneyRequest>;
  respond(id: string, action: 'PAY' | 'DECLINE' | 'CANCEL'): Promise<MoneyRequest>;
}

export interface ISavingsGoalRepo {
  list(): Promise<SavingsGoal[]>;
  create(req: CreateSavingsGoalRequest): Promise<SavingsGoal>;
  fund(id: string, amount: number): Promise<SavingsGoal>;
  withdraw(id: string, amount: number): Promise<SavingsGoal>;
  remove(id: string): Promise<void>;
}

export interface IRecurringBillRepo {
  list(): Promise<RecurringBill[]>;
  create(req: CreateRecurringBillRequest): Promise<RecurringBill>;
  toggleActive(id: string, active: boolean): Promise<RecurringBill>;
  remove(id: string): Promise<void>;
}

export interface ICategorizationRuleRepo {
  list(): Promise<CategorizationRule[]>;
  create(req: CreateCategorizationRuleRequest): Promise<CategorizationRule>;
  toggleEnabled(id: string, enabled: boolean): Promise<CategorizationRule>;
  remove(id: string): Promise<void>;
}

export interface IRepositoryBundle {
  mode: SessionMode;
  wallet: IWalletRepo;
  transactions: ITransactionRepo;
  analytics: IAnalyticsRepo;
  budgets: IBudgetRepo;
  cards: ICardRepo;
  contacts: IContactRepo;
  beneficiaries: IBeneficiaryRepo;
  moneyRequests: IMoneyRequestRepo;
  savingsGoals: ISavingsGoalRepo;
  recurringBills: IRecurringBillRepo;
  rules: ICategorizationRuleRepo;
}
