import axios, { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import type { ChartDataPoint, DashboardStatsResponse, Profile, Wallet } from '../api/types';
import { db } from './db';

/**
 * Mode local autonome (Offline-First).
 * Utilisé quand ni Supabase ni le backend Spring Boot ne sont joignables (ex. SPA statique sur Vercel) :
 * le compte est stocké dans le navigateur, le portefeuille dans IndexedDB (Dexie), et l'utilisateur n'est jamais bloqué.
 */

export const LOCAL_TOKEN_PREFIX = 'sw-local-';
export const LOCAL_MODE_MESSAGE =
  'Connecté en Mode Local / Hors-ligne. Configurez Supabase pour la synchronisation Cloud.';

const ACCOUNTS_KEY = 'vaultis_local_accounts';

export interface LocalAccount {
  id: string;
  username: string;
  fullName: string;
  email: string;
  passwordHash: string;
  accountNumber: string;
  createdAt: string;
}

export const isLocalToken = (token: string | null | undefined): token is string =>
  Boolean(token && token.startsWith(LOCAL_TOKEN_PREFIX));

export const isLocalSession = () => isLocalToken(localStorage.getItem('token'));

export const toLocalToken = (account: LocalAccount) => `${LOCAL_TOKEN_PREFIX}${account.id}`;

/**
 * Vrai si l'erreur signifie « aucun backend derrière /api » : réseau coupé, ou hébergement statique
 * qui répond 404/405/5xx (Vercel renvoie 405 sur un POST vers une route sans fonction serveur).
 */
export const isBackendUnavailable = (error: unknown): boolean => {
  if (!axios.isAxiosError(error)) return false;
  const status = error.response?.status;
  if (!status) return true;
  if ([404, 405, 501, 502, 503, 504].includes(status)) return true;
  // Rewrite SPA : la route renvoie index.html au lieu de JSON
  const contentType = String(error.response?.headers?.['content-type'] ?? '');
  return contentType.includes('text/html');
};

const readAccounts = (): LocalAccount[] => {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as LocalAccount[]) : [];
  } catch {
    return [];
  }
};

const writeAccounts = (accounts: LocalAccount[]) => {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
};

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

const fromHex = (hex: string): Uint8Array => {
  const len = Math.floor(hex.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
};

const constantTimeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
};

const PBKDF2_ITERATIONS = 100_000;

const derivePbkdf2Hex = async (password: string, salt: Uint8Array): Promise<string> => {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  // Copy into a plain ArrayBuffer-backed Uint8Array to satisfy BufferSource strict typing in TS 6
  const saltBuffer = new Uint8Array(salt.byteLength);
  saltBuffer.set(salt);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBuffer, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return toHex(new Uint8Array(bits));
};

const hashPassword = async (password: string): Promise<string> => {
  // crypto.subtle n'existe qu'en contexte sécurisé (https / localhost)
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const derivedHex = await derivePbkdf2Hex(password, salt);
    return `pbkdf2:${toHex(salt)}:${derivedHex}`;
  }
  throw new Error('Secure context (HTTPS or localhost) with Web Crypto API is required for local credential storage.');
};

const verifyPassword = async (password: string, storedHash: string): Promise<boolean> => {
  if (!storedHash) return false;

  if (storedHash.startsWith('pbkdf2:')) {
    if (typeof crypto === 'undefined' || !crypto.subtle) return false;
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, saltHex, expectedHex] = parts;
    if (!saltHex || !expectedHex) return false;
    const derivedHex = await derivePbkdf2Hex(password, fromHex(saltHex));
    return constantTimeEqual(derivedHex, expectedHex);
  }

  if (storedHash.startsWith('plain:')) {
    return false;
  }

  // Backward compatibility with legacy SHA-256 (`vaultis:<password>`) hashes (64-char hex)
  if (/^[0-9a-f]{64}$/i.test(storedHash) && typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`vaultis:${password}`));
    return constantTimeEqual(toHex(new Uint8Array(digest)), storedHash.toLowerCase());
  }

  return false;
};

const randomId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const generateAccountNumber = () => {
  const digits = Array.from({ length: 10 }, () => Math.floor(Math.random() * 10)).join('');
  return `SW-${digits.slice(0, 1)} ${digits.slice(1, 5)} ${digits.slice(5, 9)} ${digits.slice(9)}`;
};

export const findLocalAccountByToken = (token: string | null | undefined): LocalAccount | null => {
  if (!isLocalToken(token)) return null;
  const id = token.slice(LOCAL_TOKEN_PREFIX.length);
  return readAccounts().find((a) => a.id === id) ?? null;
};

export const getLocalProfile = (account: LocalAccount): Profile => ({
  username: account.username,
  fullName: account.fullName,
  email: account.email,
  avatarUrl: '',
});

/** Solde local (IndexedDB) ; 0.000 DT tant qu'aucune opération n'a été enregistrée. */
export const getLocalWallet = async (account: LocalAccount): Promise<Wallet> => {
  const stored = await db.wallet.get(account.accountNumber).catch(() => undefined);
  const activeCurrency =
    (typeof window !== 'undefined' ? localStorage.getItem('sw_currency') : null) || stored?.currency || 'TND';
  return {
    accountNumber: account.accountNumber,
    balance: stored?.balance ?? 0,
    currency: activeCurrency,
  };
};

export const registerLocalAccount = async (input: {
  username: string;
  email: string;
  password: string;
  fullName?: string;
}): Promise<LocalAccount> => {
  const accounts = readAccounts();
  const username = input.username.trim();
  const email = input.email.trim().toLowerCase();

  if (accounts.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
    throw new Error("Ce nom d'utilisateur existe déjà sur cet appareil.");
  }
  if (accounts.some((a) => a.email === email)) {
    throw new Error('Cette adresse e-mail est déjà utilisée sur cet appareil.');
  }

  const account: LocalAccount = {
    id: randomId(),
    username,
    fullName: input.fullName?.trim() || username,
    email,
    passwordHash: await hashPassword(input.password),
    accountNumber: generateAccountNumber(),
    createdAt: new Date().toISOString(),
  };

  writeAccounts([...accounts, account]);
  const activeCurrency = (typeof window !== 'undefined' ? localStorage.getItem('sw_currency') : null) || 'TND';
  await db.wallet
    .put({
      id: account.accountNumber,
      ownerId: `local:${account.id}`,
      balance: 0,
      currency: activeCurrency,
      updatedAt: account.createdAt,
    })
    .catch((e) => console.warn('Initialisation du portefeuille local impossible :', e));

  return account;
};

/** Retourne le compte local correspondant (nom d'utilisateur ou e-mail), ou null. */
export const authenticateLocalAccount = async (identifier: string, password: string): Promise<LocalAccount | null> => {
  const id = identifier.trim().toLowerCase();
  const account = readAccounts().find((a) => a.username.toLowerCase() === id || a.email === id);
  if (!account) return null;
  return (await verifyPassword(password, account.passwordHash)) ? account : null;
};

const updateLocalAccount = (id: string, patch: Partial<Pick<LocalAccount, 'email' | 'fullName'>>) => {
  const accounts = readAccounts().map((a) => (a.id === id ? { ...a, ...patch } : a));
  writeAccounts(accounts);
  return accounts.find((a) => a.id === id) ?? null;
};

const EMPTY_STATS: DashboardStatsResponse = {
  totalRevenues: 0,
  totalExpenses: 0,
  totalSavings: 0,
  revenuesTrend: 0,
  expensesTrend: 0,
  savingsTrend: 0,
};

const ok = <T>(config: InternalAxiosRequestConfig, data: T): AxiosResponse<T> => ({
  data,
  status: 200,
  statusText: 'OK',
  headers: {},
  config,
  request: {},
});

/**
 * Adaptateur axios des sessions locales : sert les lectures depuis le navigateur au lieu d'interroger
 * un /api inexistant. Les écritures non gérées échouent comme une coupure réseau, ce qui déclenche
 * la file hors-ligne existante (syncEngine).
 */
export const localAdapter: AxiosAdapter = async (config) => {
  const account = findLocalAccountByToken(localStorage.getItem('token'));
  const url = config.url ?? '';
  const method = (config.method ?? 'get').toLowerCase();

  if (account) {
    if (method === 'get' && url.endsWith('/v1/profile/me')) return ok(config, getLocalProfile(account));
    if (method === 'get' && url.endsWith('/v1/wallet/me')) return ok(config, await getLocalWallet(account));
    if (method === 'get' && url.endsWith('/v1/transactions/history')) return ok(config, []);
    if (method === 'get' && url.endsWith('/v1/analytics/stats')) return ok(config, EMPTY_STATS);
    if (method === 'get' && url.endsWith('/v1/analytics/chart')) return ok(config, [] as ChartDataPoint[]);
    if (method === 'put' && url.endsWith('/v1/profile/me')) {
      const body = (typeof config.data === 'string' ? JSON.parse(config.data) : config.data) as Partial<Profile>;
      const updated = updateLocalAccount(account.id, {
        email: body.email?.trim().toLowerCase() || account.email,
        fullName: body.fullName?.trim() || account.fullName,
      });
      return ok(config, getLocalProfile(updated ?? account));
    }
  }

  throw new AxiosError('Mode local : aucun serveur disponible.', AxiosError.ERR_NETWORK, config);
};
