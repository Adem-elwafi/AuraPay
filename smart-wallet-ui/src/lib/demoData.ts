import { DEFAULT_TUNISIAN_RULES } from './categorizationRules';
import {
  db,
  type LocalBeneficiary,
  type LocalBudget,
  type LocalCard,
  type LocalCategorizationRule,
  type LocalMoneyRequest,
  type LocalRecurringBill,
  type LocalSavingsGoal,
  type LocalTransaction,
  type LocalWallet,
} from './db';
import { addMoney, subMoney } from './money';

export const DEMO_OWNER_ID = 'demo';
export const DEMO_ACCOUNT_NUMBER = 'SW-3 6395 5398 7';
export const DEMO_INITIAL_BALANCE = 2450.75;

export interface DemoDirectoryEntry {
  handle: string;
  displayName: string;
  accountNumber: string;
  email: string;
  phone: string;
}

export const DEMO_DIRECTORY_HANDLES: DemoDirectoryEntry[] = [
  {
    handle: '@yasmine',
    displayName: 'Yasmine Ben Ali',
    accountNumber: 'SW-8821904412',
    email: 'yasmine@vaultis.tn',
    phone: '+216 22 410 881',
  },
  {
    handle: '@karim',
    displayName: 'Karim Trabelsi',
    accountNumber: 'SW-5519032210',
    email: 'karim@vaultis.tn',
    phone: '+216 55 903 210',
  },
  {
    handle: '@nour',
    displayName: 'Nour Bouazizi',
    accountNumber: 'SW-7740119822',
    email: 'nour@vaultis.tn',
    phone: '+216 98 401 822',
  },
];

export interface DemoContact {
  name: string;
  accountNumber: string;
  initials: string;
}

export const DEMO_CONTACTS: DemoContact[] = [
  { name: 'Yasmine Ben Ali', accountNumber: 'SW-4 8201 3349 2', initials: 'YB' },
  { name: 'Mehdi Trabelsi', accountNumber: 'SW-9 1042 7718 4', initials: 'MT' },
  { name: 'Sophie Laurent', accountNumber: 'SW-7 4821 9034 1', initials: 'SL' },
];

interface DemoSeedTemplate {
  key: string;
  bucket: 'prev' | 'curr';
  progress: number; // 0..1 within bucket
  hour: number;
  minute: number;
  type: 'CREDIT' | 'DEBIT';
  amount: number;
  category: string;
  description: string;
  paymentMethod: string;
  senderAccountNumber: string | null;
  recipientAccountNumber: string | null;
}

const DEMO_TEMPLATES: DemoSeedTemplate[] = [
  // Previous month entries (guaranteed in previous calendar month for MoM trend calculation)
  {
    key: 'prev_salary',
    bucket: 'prev',
    progress: 0.15,
    hour: 9,
    minute: 15,
    type: 'CREDIT',
    amount: 2850.0,
    category: 'REVENUS',
    description: 'Salaire Mensuel — Entreprise',
    paymentMethod: 'Virement',
    senderAccountNumber: 'SW-1 0045 8821 0',
    recipientAccountNumber: DEMO_ACCOUNT_NUMBER,
  },
  {
    key: 'prev_rent',
    bucket: 'prev',
    progress: 0.3,
    hour: 10,
    minute: 30,
    type: 'DEBIT',
    amount: 1150.0,
    category: 'LOGEMENT',
    description: 'Loyer Appartement Lac 1',
    paymentMethod: 'Virement',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: 'SW-2 7740 1129 5',
  },
  {
    key: 'prev_groceries',
    bucket: 'prev',
    progress: 0.48,
    hour: 18,
    minute: 20,
    type: 'DEBIT',
    amount: 185.4,
    category: 'ALIMENTATION',
    description: 'Carrefour Market La Marsa',
    paymentMethod: 'Carte',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: null,
  },
  {
    key: 'prev_mehdi_repay',
    bucket: 'prev',
    progress: 0.65,
    hour: 14,
    minute: 5,
    type: 'CREDIT',
    amount: 120.0,
    category: 'REVENUS',
    description: 'Remboursement Mehdi Trabelsi',
    paymentMethod: 'Virement',
    senderAccountNumber: 'SW-9 1042 7718 4',
    recipientAccountNumber: DEMO_ACCOUNT_NUMBER,
  },
  {
    key: 'prev_cafe',
    bucket: 'prev',
    progress: 0.8,
    hour: 16,
    minute: 45,
    type: 'DEBIT',
    amount: 24.6,
    category: 'CAFE',
    description: 'Café des Délices Sidi Bou Saïd',
    paymentMethod: 'Carte',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: null,
  },
  {
    key: 'prev_transport',
    bucket: 'prev',
    progress: 0.92,
    hour: 11,
    minute: 10,
    type: 'DEBIT',
    amount: 140.0,
    category: 'TRANSPORT',
    description: 'Carburant Agil & Péage',
    paymentMethod: 'Carte',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: null,
  },

  // Current month entries
  {
    key: 'curr_salary',
    bucket: 'curr',
    progress: 0.05,
    hour: 9,
    minute: 0,
    type: 'CREDIT',
    amount: 3200.0,
    category: 'REVENUS',
    description: 'Salaire Mensuel — Entreprise',
    paymentMethod: 'Virement',
    senderAccountNumber: 'SW-1 0045 8821 0',
    recipientAccountNumber: DEMO_ACCOUNT_NUMBER,
  },
  {
    key: 'curr_rent',
    bucket: 'curr',
    progress: 0.12,
    hour: 10,
    minute: 15,
    type: 'DEBIT',
    amount: 1150.0,
    category: 'LOGEMENT',
    description: 'Loyer Appartement Lac 1',
    paymentMethod: 'Virement',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: 'SW-2 7740 1129 5',
  },
  {
    key: 'curr_steg',
    bucket: 'curr',
    progress: 0.2,
    hour: 11,
    minute: 40,
    type: 'DEBIT',
    amount: 164.35,
    category: 'FACTURES',
    description: 'Facture STEG & SONEDE',
    paymentMethod: 'Carte',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: null,
  },
  {
    key: 'curr_topnet',
    bucket: 'curr',
    progress: 0.28,
    hour: 13,
    minute: 10,
    type: 'DEBIT',
    amount: 59.9,
    category: 'FACTURES',
    description: 'Abonnement Fibre Topnet',
    paymentMethod: 'Carte',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: null,
  },
  {
    key: 'curr_freelance',
    bucket: 'curr',
    progress: 0.36,
    hour: 15,
    minute: 25,
    type: 'CREDIT',
    amount: 950.0,
    category: 'REVENUS',
    description: 'Facture Freelance Design UI',
    paymentMethod: 'Virement',
    senderAccountNumber: 'SW-8 5531 2094 3',
    recipientAccountNumber: DEMO_ACCOUNT_NUMBER,
  },
  {
    key: 'curr_monoprix',
    bucket: 'curr',
    progress: 0.44,
    hour: 18,
    minute: 50,
    type: 'DEBIT',
    amount: 248.0,
    category: 'ALIMENTATION',
    description: 'Monoprix El Menzah',
    paymentMethod: 'Carte',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: null,
  },
  {
    key: 'curr_p2p_yasmine',
    bucket: 'curr',
    progress: 0.54,
    hour: 12,
    minute: 30,
    type: 'DEBIT',
    amount: 450.0,
    category: 'AUTRE',
    description: 'Virement P2P à Yasmine Ben Ali',
    paymentMethod: 'Virement',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: 'SW-4 8201 3349 2',
  },
  {
    key: 'curr_shopping',
    bucket: 'curr',
    progress: 0.63,
    hour: 17,
    minute: 15,
    type: 'DEBIT',
    amount: 590.0,
    category: 'SHOPPING',
    description: 'Shopping Tunisia Mall',
    paymentMethod: 'Carte',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: null,
  },
  {
    key: 'curr_sophie_in',
    bucket: 'curr',
    progress: 0.72,
    hour: 14,
    minute: 40,
    type: 'CREDIT',
    amount: 180.5,
    category: 'REVENUS',
    description: 'Virement reçu de Sophie Laurent',
    paymentMethod: 'Virement',
    senderAccountNumber: 'SW-7 4821 9034 1',
    recipientAccountNumber: DEMO_ACCOUNT_NUMBER,
  },
  {
    key: 'curr_p2p_mehdi',
    bucket: 'curr',
    progress: 0.8,
    hour: 19,
    minute: 5,
    type: 'DEBIT',
    amount: 320.0,
    category: 'AUTRE',
    description: 'Virement P2P à Mehdi Trabelsi',
    paymentMethod: 'Virement',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: 'SW-9 1042 7718 4',
  },
  {
    key: 'curr_sante',
    bucket: 'curr',
    progress: 0.88,
    hour: 10,
    minute: 50,
    type: 'DEBIT',
    amount: 195.0,
    category: 'SANTE',
    description: 'Pharmacie Centrale & Consultation',
    paymentMethod: 'Carte',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: null,
  },
  {
    key: 'curr_transport',
    bucket: 'curr',
    progress: 0.94,
    hour: 16,
    minute: 15,
    type: 'DEBIT',
    amount: 145.0,
    category: 'TRANSPORT',
    description: 'Station Shell & Bolt Tunis',
    paymentMethod: 'Carte',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: null,
  },
  {
    key: 'curr_cafe',
    bucket: 'curr',
    progress: 0.98,
    hour: 17,
    minute: 35,
    type: 'DEBIT',
    amount: 27.5,
    category: 'CAFE',
    description: 'Café Cosmitto Berges du Lac',
    paymentMethod: 'Carte',
    senderAccountNumber: DEMO_ACCOUNT_NUMBER,
    recipientAccountNumber: null,
  },
];

function buildTimestamp(now: Date, item: DemoSeedTemplate): string {
  if (item.bucket === 'prev') {
    // Previous calendar month, concentrated in the final 10 days so they stay within ~30 days
    const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 0, 0, 0);
    const prevWindowStart = new Date(prevEnd.getTime() - 9 * 24 * 60 * 60 * 1000);
    const ts = new Date(prevWindowStart.getTime() + item.progress * (prevEnd.getTime() - prevWindowStart.getTime()));
    ts.setHours(item.hour, item.minute, 0, 0);
    return ts.toISOString();
  }

  // Current month: interpolate strictly between start of current month and (now - 10 min)
  const currStart = new Date(now.getFullYear(), now.getMonth(), 1, 8, 0, 0, 0).getTime();
  const currEnd = Math.max(currStart + 60_000, now.getTime() - 10 * 60_000);
  const ts = new Date(currStart + item.progress * (currEnd - currStart));
  // Keep timestamp inside [currStart, currEnd]
  if (ts.getTime() > currEnd) {
    return new Date(currEnd).toISOString();
  }
  return ts.toISOString();
}

function buildDemoRows(): { rows: LocalTransaction[]; computedBalance: number } {
  const now = new Date();
  let balance = 0;
  const rows: LocalTransaction[] = DEMO_TEMPLATES.map((tpl, index) => {
    const timestamp = buildTimestamp(now, tpl);
    balance = tpl.type === 'CREDIT' ? addMoney(balance, tpl.amount, 3) : subMoney(balance, tpl.amount, 3);

    return {
      ownerId: DEMO_OWNER_ID,
      remoteId: `demo_${tpl.key}`,
      clientUuid: `demo_${tpl.key}_${index + 1}`,
      amount: tpl.amount,
      type: tpl.type,
      category: tpl.category,
      description: tpl.description,
      timestamp,
      localCreatedAt: timestamp,
      paymentMethod: tpl.paymentMethod,
      senderAccountNumber: tpl.senderAccountNumber,
      recipientAccountNumber: tpl.recipientAccountNumber,
      syncStatus: 'synced',
    };
  });

  return { rows, computedBalance: balance };
}

function formatMonthYear(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function buildDemoBudgets(now: Date, nowIso: string): LocalBudget[] {
  const currMonth = formatMonthYear(now);
  const prevMonth = formatMonthYear(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const templates: Array<{ category: string; monthlyLimit: number; rollover: boolean }> = [
    { category: 'ALIMENTATION', monthlyLimit: 550, rollover: true },
    { category: 'CAFE', monthlyLimit: 120, rollover: false },
    { category: 'TRANSPORT', monthlyLimit: 200, rollover: true },
    { category: 'FACTURES', monthlyLimit: 250, rollover: false },
    { category: 'LOISIRS', monthlyLimit: 180, rollover: false },
  ];

  const items: LocalBudget[] = [];
  for (const monthYear of [prevMonth, currMonth]) {
    for (const tpl of templates) {
      items.push({
        id: `demo_budget_${monthYear}_${tpl.category}`,
        ownerId: DEMO_OWNER_ID,
        category: tpl.category,
        monthlyLimit: tpl.monthlyLimit,
        monthYear,
        rollover: tpl.rollover,
        updatedAt: nowIso,
      });
    }
  }
  return items;
}

function buildDemoSecondaryWallets(nowIso: string): LocalWallet[] {
  return [
    {
      id: 'SW-SAV-1001',
      ownerId: DEMO_OWNER_ID,
      balance: 1250,
      currency: 'TND',
      label: 'Épargne TND',
      walletType: 'SAVINGS',
      isPrimary: false,
      updatedAt: nowIso,
    },
    {
      id: 'SW-EUR-2001',
      ownerId: DEMO_OWNER_ID,
      balance: 420,
      currency: 'EUR',
      label: 'Voyage EUR',
      walletType: 'FX',
      isPrimary: false,
      updatedAt: nowIso,
    },
  ];
}

function buildDemoPrimaryCard(nowIso: string): LocalCard {
  return {
    id: 'demo_card_primary',
    ownerId: DEMO_OWNER_ID,
    walletId: DEMO_ACCOUNT_NUMBER,
    label: 'Vaultis Platinum Elite',
    maskedPan: '4532 •••• •••• 8491',
    last4: '8491',
    expiry: '05/28',
    status: 'ACTIVE',
    dailyLimit: 500,
    monthlyLimit: 2000,
    onlineEnabled: true,
    contactlessEnabled: true,
    updatedAt: nowIso,
  };
}

function buildDemoBeneficiaries(nowIso: string): LocalBeneficiary[] {
  return [
    {
      id: 'demo_ben_yasmine',
      ownerId: DEMO_OWNER_ID,
      name: 'Yasmine Ben Ali',
      accountNumber: 'SW-8821904412',
      handle: '@yasmine',
      email: 'yasmine@vaultis.tn',
      phone: '+216 22 410 881',
      bankLabel: 'Vaultis',
      favorite: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'demo_ben_karim',
      ownerId: DEMO_OWNER_ID,
      name: 'Karim Trabelsi',
      accountNumber: 'SW-5519032210',
      handle: '@karim',
      email: 'karim@vaultis.tn',
      phone: '+216 55 903 210',
      bankLabel: 'Vaultis',
      favorite: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'demo_ben_nour',
      ownerId: DEMO_OWNER_ID,
      name: 'Nour Bouazizi',
      accountNumber: 'SW-7740119822',
      handle: '@nour',
      email: 'nour@vaultis.tn',
      phone: '+216 98 401 822',
      bankLabel: 'Vaultis',
      favorite: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function buildDemoMoneyRequests(nowIso: string): LocalMoneyRequest[] {
  return [
    {
      id: 'demo_req_1',
      ownerId: DEMO_OWNER_ID,
      direction: 'INCOMING',
      counterpartyAccountNumber: 'SW-8821904412',
      counterpartyName: 'Yasmine Ben Ali',
      amount: 85,
      currency: 'TND',
      note: 'Part dîner Berges du Lac',
      status: 'PENDING',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'demo_req_2',
      ownerId: DEMO_OWNER_ID,
      direction: 'OUTGOING',
      counterpartyAccountNumber: 'SW-5519032210',
      counterpartyName: 'Karim Trabelsi',
      amount: 120,
      currency: 'TND',
      note: 'Remboursement billets cinéma',
      status: 'PAID',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function buildDemoSavingsGoals(now: Date, nowIso: string): LocalSavingsGoal[] {
  const year = now.getFullYear();
  return [
    {
      id: 'demo_goal_emergency',
      ownerId: DEMO_OWNER_ID,
      name: "Fonds d'urgence",
      targetAmount: 5000,
      currentAmount: 2150,
      currency: 'TND',
      targetDate: `${year + 1}-06-30`,
      icon: 'shield',
      color: '#10b981',
      walletId: DEMO_ACCOUNT_NUMBER,
      roundUpEnabled: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'demo_goal_istanbul',
      ownerId: DEMO_OWNER_ID,
      name: 'Voyage Istanbul',
      targetAmount: 3200,
      currentAmount: 1480,
      currency: 'TND',
      targetDate: `${year + 1}-04-15`,
      icon: 'plane',
      color: '#0ea5e9',
      walletId: DEMO_ACCOUNT_NUMBER,
      roundUpEnabled: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'demo_goal_macbook',
      ownerId: DEMO_OWNER_ID,
      name: 'Nouveau MacBook',
      targetAmount: 6500,
      currentAmount: 1900,
      currency: 'TND',
      targetDate: `${year + 1}-09-01`,
      icon: 'laptop',
      color: '#8b5cf6',
      walletId: DEMO_ACCOUNT_NUMBER,
      roundUpEnabled: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function formatDueDateInActiveMonth(now: Date, offsetDays: number): string {
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const day = Math.min(daysInMonth, Math.max(now.getDate(), now.getDate() + offsetDays));
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function buildDemoRecurringBills(now: Date, nowIso: string): LocalRecurringBill[] {
  return [
    {
      id: 'demo_bill_steg',
      ownerId: DEMO_OWNER_ID,
      title: 'STEG Électricité',
      provider: 'STEG',
      amount: 145,
      currency: 'TND',
      category: 'FACTURES',
      type: 'DEBIT',
      cadence: 'MONTHLY',
      nextDueDate: formatDueDateInActiveMonth(now, 2),
      autoPay: false,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'demo_bill_sonede',
      ownerId: DEMO_OWNER_ID,
      title: 'SONEDE Eau',
      provider: 'SONEDE',
      amount: 42,
      currency: 'TND',
      category: 'FACTURES',
      type: 'DEBIT',
      cadence: 'MONTHLY',
      nextDueDate: formatDueDateInActiveMonth(now, 4),
      autoPay: false,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'demo_bill_topnet',
      ownerId: DEMO_OWNER_ID,
      title: 'Topnet Fibre',
      provider: 'Topnet',
      amount: 59.9,
      currency: 'TND',
      category: 'FACTURES',
      type: 'DEBIT',
      cadence: 'MONTHLY',
      nextDueDate: formatDueDateInActiveMonth(now, 6),
      autoPay: true,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'demo_bill_ooredoo',
      ownerId: DEMO_OWNER_ID,
      title: 'Ooredoo Mobile',
      provider: 'Ooredoo',
      amount: 35,
      currency: 'TND',
      category: 'FACTURES',
      type: 'DEBIT',
      cadence: 'MONTHLY',
      nextDueDate: formatDueDateInActiveMonth(now, 8),
      autoPay: true,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function buildDemoRules(nowIso: string): LocalCategorizationRule[] {
  return DEFAULT_TUNISIAN_RULES.map((rule, index) => ({
    id: `demo_rule_${index + 1}`,
    ownerId: DEMO_OWNER_ID,
    pattern: rule.pattern,
    category: rule.category,
    priority: rule.priority,
    enabled: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

let inFlightSeed: Promise<void> | null = null;

/**
 * Seeds realistic Tunisian demo transactions, wallets, budgets, cards & Stage 3B entities in Dexie (`ownerId: 'demo'`).
 * Never enqueues anything to `db.sync_queue`.
 */
export async function seedDemoData(force = false): Promise<void> {
  if (inFlightSeed) {
    return inFlightSeed;
  }

  inFlightSeed = (async () => {
    const [
      existingTxCount,
      existingWallet,
      walletCount,
      budgetCount,
      cardCount,
      beneficiaryCount,
      moneyRequestCount,
      savingsGoalCount,
      recurringBillCount,
      ruleCount,
    ] = await Promise.all([
      db.transactions.where('ownerId').equals(DEMO_OWNER_ID).count(),
      db.wallet.get(DEMO_ACCOUNT_NUMBER),
      db.wallet.where('ownerId').equals(DEMO_OWNER_ID).count(),
      db.budgets.where('ownerId').equals(DEMO_OWNER_ID).count(),
      db.cards.where('ownerId').equals(DEMO_OWNER_ID).count(),
      db.beneficiaries.where('ownerId').equals(DEMO_OWNER_ID).count(),
      db.money_requests.where('ownerId').equals(DEMO_OWNER_ID).count(),
      db.savings_goals.where('ownerId').equals(DEMO_OWNER_ID).count(),
      db.recurring_bills.where('ownerId').equals(DEMO_OWNER_ID).count(),
      db.categorization_rules.where('ownerId').equals(DEMO_OWNER_ID).count(),
    ]);

    const needsLedgerSeed =
      force || existingTxCount === 0 || !existingWallet || existingWallet.ownerId !== DEMO_OWNER_ID;
    const needsPrimaryMeta =
      !needsLedgerSeed &&
      Boolean(existingWallet) &&
      (!existingWallet!.label || !existingWallet!.walletType || existingWallet!.isPrimary !== true);
    const needsSecondaryWallets = force || walletCount <= 1;
    const needsBudgets = force || budgetCount === 0;
    const needsCards = force || cardCount === 0;
    const needsBeneficiaries = force || beneficiaryCount === 0;
    const needsMoneyRequests = force || moneyRequestCount === 0;
    const needsSavingsGoals = force || savingsGoalCount === 0;
    const needsRecurringBills = force || recurringBillCount === 0;
    const needsRules = force || ruleCount === 0;

    if (
      !needsLedgerSeed &&
      !needsPrimaryMeta &&
      !needsSecondaryWallets &&
      !needsBudgets &&
      !needsCards &&
      !needsBeneficiaries &&
      !needsMoneyRequests &&
      !needsSavingsGoals &&
      !needsRecurringBills &&
      !needsRules
    ) {
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();

    const computedBalance = await db.transaction<number | null>(
      'rw',
      [
        db.transactions,
        db.wallet,
        db.budgets,
        db.cards,
        db.beneficiaries,
        db.money_requests,
        db.savings_goals,
        db.recurring_bills,
        db.categorization_rules,
      ],
      async () => {
        let seededBalance: number | null = null;
        if (needsLedgerSeed) {
          const built = buildDemoRows();
          seededBalance = built.computedBalance;
          await db.transactions.where('ownerId').equals(DEMO_OWNER_ID).delete();
          await db.transactions.bulkAdd(built.rows);
          await db.wallet.put({
            id: DEMO_ACCOUNT_NUMBER,
            ownerId: DEMO_OWNER_ID,
            balance: built.computedBalance,
            currency: 'TND',
            label: 'Compte Principal',
            walletType: 'MAIN',
            isPrimary: true,
            updatedAt: nowIso,
          });
        } else if (needsPrimaryMeta && existingWallet) {
          await db.wallet.put({
            ...existingWallet,
            label: existingWallet.label || 'Compte Principal',
            walletType: existingWallet.walletType || 'MAIN',
            isPrimary: true,
          });
        }

        if (needsSecondaryWallets) {
          await db.wallet.bulkPut(buildDemoSecondaryWallets(nowIso));
        }

        if (needsBudgets) {
          if (force) {
            await db.budgets.where('ownerId').equals(DEMO_OWNER_ID).delete();
          }
          await db.budgets.bulkPut(buildDemoBudgets(now, nowIso));
        }

        if (needsCards) {
          if (force) {
            await db.cards.where('ownerId').equals(DEMO_OWNER_ID).delete();
          }
          await db.cards.put(buildDemoPrimaryCard(nowIso));
        }

        if (needsBeneficiaries) {
          if (force) {
            await db.beneficiaries.where('ownerId').equals(DEMO_OWNER_ID).delete();
          }
          await db.beneficiaries.bulkPut(buildDemoBeneficiaries(nowIso));
        }

        if (needsMoneyRequests) {
          if (force) {
            await db.money_requests.where('ownerId').equals(DEMO_OWNER_ID).delete();
          }
          await db.money_requests.bulkPut(buildDemoMoneyRequests(nowIso));
        }

        if (needsSavingsGoals) {
          if (force) {
            await db.savings_goals.where('ownerId').equals(DEMO_OWNER_ID).delete();
          }
          await db.savings_goals.bulkPut(buildDemoSavingsGoals(now, nowIso));
        }

        if (needsRecurringBills) {
          if (force) {
            await db.recurring_bills.where('ownerId').equals(DEMO_OWNER_ID).delete();
          }
          await db.recurring_bills.bulkPut(buildDemoRecurringBills(now, nowIso));
        }

        if (needsRules) {
          if (force) {
            await db.categorization_rules.where('ownerId').equals(DEMO_OWNER_ID).delete();
          }
          await db.categorization_rules.bulkPut(buildDemoRules(nowIso));
        }

        return seededBalance;
      }
    );

    if (computedBalance !== null && typeof window !== 'undefined') {
      localStorage.setItem('sw_demo_balance', computedBalance.toFixed(3));
    }
  })();

  try {
    await inFlightSeed;
  } finally {
    inFlightSeed = null;
  }
}

export async function resetDemoData(): Promise<void> {
  await Promise.all([
    db.transactions.where('ownerId').equals(DEMO_OWNER_ID).delete(),
    db.wallet.where('ownerId').equals(DEMO_OWNER_ID).delete(),
    db.budgets.where('ownerId').equals(DEMO_OWNER_ID).delete(),
    db.cards.where('ownerId').equals(DEMO_OWNER_ID).delete(),
    db.beneficiaries.where('ownerId').equals(DEMO_OWNER_ID).delete(),
    db.money_requests.where('ownerId').equals(DEMO_OWNER_ID).delete(),
    db.savings_goals.where('ownerId').equals(DEMO_OWNER_ID).delete(),
    db.recurring_bills.where('ownerId').equals(DEMO_OWNER_ID).delete(),
    db.categorization_rules.where('ownerId').equals(DEMO_OWNER_ID).delete(),
  ]);
  await seedDemoData(true);
}
