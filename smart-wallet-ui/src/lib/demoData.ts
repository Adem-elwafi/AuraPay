import { db, type LocalTransaction } from './db';
import { addMoney, subMoney } from './money';

export const DEMO_OWNER_ID = 'demo';
export const DEMO_ACCOUNT_NUMBER = 'SW-3 6395 5398 7';
export const DEMO_INITIAL_BALANCE = 2450.75;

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

let inFlightSeed: Promise<void> | null = null;

/**
 * Seeds realistic Tunisian demo transactions & wallet balance in Dexie (`ownerId: 'demo'`).
 * Never enqueues anything to `db.sync_queue`.
 */
export async function seedDemoData(force = false): Promise<void> {
  if (inFlightSeed) {
    return inFlightSeed;
  }

  inFlightSeed = (async () => {
    const existingCount = await db.transactions.where('ownerId').equals(DEMO_OWNER_ID).count();
    const existingWallet = await db.wallet.get(DEMO_ACCOUNT_NUMBER);

    if (!force && existingCount > 0 && existingWallet && existingWallet.ownerId === DEMO_OWNER_ID) {
      return;
    }

    const { rows, computedBalance } = buildDemoRows();
    const nowIso = new Date().toISOString();

    await db.transaction('rw', db.transactions, db.wallet, async () => {
      await db.transactions.where('ownerId').equals(DEMO_OWNER_ID).delete();
      await db.transactions.bulkAdd(rows);
      await db.wallet.put({
        id: DEMO_ACCOUNT_NUMBER,
        ownerId: DEMO_OWNER_ID,
        balance: computedBalance,
        currency: 'TND',
        updatedAt: nowIso,
      });
    });

    if (typeof window !== 'undefined') {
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
  await db.transactions.where('ownerId').equals(DEMO_OWNER_ID).delete();
  await db.wallet.delete(DEMO_ACCOUNT_NUMBER);
  await seedDemoData(true);
}
