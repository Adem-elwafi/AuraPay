/* eslint-disable react-refresh/only-export-components */
import axios from 'axios';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { setUnauthorizedHandler } from '../api/axiosConfig';
import type { AuthResponse, Profile, Wallet } from '../api/types';
import { clearLedgerCache, invalidateLedgerQueries } from '../core/query';
import { useWebSocket } from '../hooks/useWebSocket';
import { db } from '../lib/db';
import { DEMO_ACCOUNT_NUMBER, DEMO_INITIAL_BALANCE, seedDemoData } from '../lib/demoData';
import { formatMoney } from '../lib/format';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  LOCAL_MODE_MESSAGE,
  authenticateLocalAccount,
  findLocalAccountByToken,
  getLocalProfile,
  getLocalWallet,
  isBackendUnavailable,
  isLocalToken,
  toLocalToken,
  type LocalAccount,
} from '../lib/localAuth';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
  type: 'info' | 'success' | 'warning' | 'danger';
}

type AuthContextValue = {
  user: Profile | null;
  wallet: Wallet | null;
  isAuthenticated: boolean;
  loading: boolean;
  isRefreshing: boolean;
  login: (credentials: { username: string; password: string }) => Promise<void>;
  loginSuccess: (token: string) => Promise<void>;
  /** Ouvre une session en mode local autonome (aucun backend ni Supabase). */
  loginLocal: (account: LocalAccount) => Promise<void>;
  /** Ouvre la session de démonstration (données fictives, aucun serveur requis). */
  enterDemoMode: () => Promise<void>;
  /** Vrai si la session courante est locale (compte stocké dans le navigateur). */
  isLocalMode: boolean;
  refreshUserData: () => Promise<void>;
  logout: () => void;
  notifications: AppNotification[];
  unreadCount: number;
  markAllAsRead: () => void;
  clearNotifications: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Offline-safe subtle Web Audio chime for balance updates */
function playOfflineChime(isGain: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isGain ? 587.33 : 440, now);
    osc.frequency.exponentialRampToValueAtTime(isGain ? 880 : 349.23, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
    osc.onended = () => {
      void ctx.close().catch(() => undefined);
    };
  } catch {
    // Ignore audio context errors (e.g. autoplay policy before user gesture)
  }
}

const getEmailRequiredError = (): string => {
  const lang = typeof window !== 'undefined' ? localStorage.getItem('smartwallet_lang') : 'fr';
  if (lang === 'ar') return 'يرجى إدخال بريدك الإلكتروني لتسجيل الدخول.';
  if (lang === 'en') return 'Please enter your email address to sign in.';
  return 'Veuillez saisir votre adresse e-mail pour vous connecter.';
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const hasInitializedRef = useRef(false);

  const [user, setUser] = useState<Profile | null>(() => {
    if (typeof window !== 'undefined') {
      const t = localStorage.getItem('token');
      const isDemo = new URLSearchParams(window.location.search).get('demo') === 'true';
      if (t === 'sw-demo-session' || isDemo) {
        return {
          id: 1,
          username: 'adem_dev',
          fullName: 'Adem Elwafi',
          email: 'adem@smartwallet.com',
          avatarUrl: '',
        };
      }
    }
    return null;
  });

  const [wallet, setWallet] = useState<Wallet | null>(() => {
    if (typeof window !== 'undefined') {
      const t = localStorage.getItem('token');
      const isDemo = new URLSearchParams(window.location.search).get('demo') === 'true';
      if (t === 'sw-demo-session' || isDemo) {
        return {
          id: 1,
          balance: DEMO_INITIAL_BALANCE,
          currency: 'TND',
          accountNumber: DEMO_ACCOUNT_NUMBER,
          active: true,
        };
      }
    }
    return null;
  });

  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    if (typeof window !== 'undefined') {
      const t = localStorage.getItem('token');
      const isDemo = new URLSearchParams(window.location.search).get('demo') === 'true';
      return Boolean((t && t.length > 0) || isDemo);
    }
    return false;
  });

  const [loading, setLoading] = useState(() => {
    if (typeof window !== 'undefined') {
      const t = localStorage.getItem('token');
      const isDemo = new URLSearchParams(window.location.search).get('demo') === 'true';
      if (t === 'sw-demo-session' || isDemo) return false;
    }
    return true;
  });

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => (n.read ? n : { ...n, read: true })));
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  // Callback stable : useWebSocket ne doit pas se reconnecter à chaque rendu
  const walletRef = useRef<Wallet | null>(null);
  useEffect(() => {
    walletRef.current = wallet;
  }, [wallet]);

  const handleWalletUpdate = useCallback((newWallet: Wallet) => {
    const prevWallet = walletRef.current;
    walletRef.current = newWallet;
    setWallet(newWallet);

    if (prevWallet && prevWallet.balance !== newWallet.balance) {
      const diff = newWallet.balance - prevWallet.balance;
      const isGain = diff > 0;
      const absoluteDiff = formatMoney(Math.abs(diff), newWallet.currency || 'TND');
      const title = isGain ? 'Fonds Reçus' : 'Compte Débité';
      const message = isGain
        ? `Virement entrant de +${absoluteDiff} reçu.`
        : `Virement sortant de -${absoluteDiff} effectué.`;

      const newNotif: AppNotification = {
        id: Math.random().toString(36).substring(2, 9),
        title,
        message,
        timestamp: new Date(),
        read: false,
        type: isGain ? 'success' : 'info',
      };

      setNotifications((prev) => [newNotif, ...prev]);
      playOfflineChime(isGain);
    }
  }, []);

  // Activation du WebSocket en temps réel
  useWebSocket({
    enabled: isAuthenticated && !!user,
    username: user?.username,
    token: localStorage.getItem('token') || undefined,
    onWalletUpdate: handleWalletUpdate,
  });

  const clearSession = useCallback(() => {
    setUser(null);
    setWallet(null);
    setIsAuthenticated(false);
    setNotifications([]);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('sw_supabase_uid');
      localStorage.removeItem('sw_api_user');
    }
    delete api.defaults.headers.common.Authorization;
  }, []);

  // Toute réponse 401 (token expiré/invalide) ferme la session ; les routes protégées redirigent vers /login
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      hasInitializedRef.current = true;
      setLoading(false);
      setIsRefreshing(false);
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('sw_supabase_uid');
    localStorage.removeItem('sw_api_user');
    if (isSupabaseConfigured && supabase) {
      void supabase.auth.signOut().catch(() => undefined);
    }
    clearSession();
    clearLedgerCache();
    hasInitializedRef.current = true;
    setLoading(false);
    setIsRefreshing(false);
    navigate('/login', { replace: true });
  }, [clearSession, navigate]);

  const applyToken = useCallback((token: string) => {
    localStorage.setItem('token', token);
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  }, []);

  const beginFetchIndicator = useCallback(() => {
    if (!hasInitializedRef.current) {
      setLoading(true);
    } else {
      setIsRefreshing(true);
    }
  }, []);

  const endFetchIndicator = useCallback(() => {
    hasInitializedRef.current = true;
    setLoading(false);
    setIsRefreshing(false);
  }, []);

  const refreshUserData = useCallback(async () => {
    let token = localStorage.getItem('token');
    if (typeof window !== 'undefined' && window.location) {
      const isDemo = new URLSearchParams(window.location.search).get('demo') === 'true';
      if (isDemo && !token) {
        token = 'sw-demo-session';
        localStorage.setItem('token', token);
      }
    }

    // 1. Local Account Session
    if (isLocalToken(token)) {
      beginFetchIndicator();
      try {
        const account = findLocalAccountByToken(token);
        if (!account) {
          localStorage.removeItem('token');
          clearSession();
          return;
        }
        localStorage.removeItem('sw_supabase_uid');
        localStorage.removeItem('sw_api_user');
        setUser(getLocalProfile(account));
        setWallet(await getLocalWallet(account));
        setIsAuthenticated(true);
      } finally {
        endFetchIndicator();
      }
      return;
    }

    // 2. Demo Sandbox Session (strictly Dexie, currency TND)
    if (token === 'sw-demo-session') {
      beginFetchIndicator();
      try {
        localStorage.removeItem('sw_supabase_uid');
        localStorage.removeItem('sw_api_user');
        await seedDemoData();
        const demoWallet = await db.wallet.get(DEMO_ACCOUNT_NUMBER);
        setUser((prev) =>
          prev || {
            id: 1,
            username: 'adem_dev',
            fullName: 'Adem Elwafi',
            email: 'adem@smartwallet.com',
            avatarUrl: '',
          }
        );
        setWallet({
          id: 1,
          balance: demoWallet?.balance ?? DEMO_INITIAL_BALANCE,
          currency: demoWallet?.currency || 'TND',
          accountNumber: DEMO_ACCOUNT_NUMBER,
          active: true,
        });
        setIsAuthenticated(true);
      } finally {
        endFetchIndicator();
      }
      return;
    }

    // 3. Supabase Cloud Session (checked even when localStorage.token is absent)
    if (isSupabaseConfigured && supabase) {
      beginFetchIndicator();
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user) {
          localStorage.setItem('sw_supabase_uid', session.user.id);
          localStorage.removeItem('sw_api_user');

          const [profileRes, walletRes] = await Promise.all([
            supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle(),
            supabase.from('wallets').select('*').eq('user_id', session.user.id).maybeSingle(),
          ]);

          let walletData = walletRes.data;
          if (!walletData) {
            const newAcc = `SW-${Math.floor(1000000000 + Math.random() * 9000000000)}`;
            const activeCurrency = localStorage.getItem('sw_currency') || 'TND';
            const { data: createdWallet } = await supabase
              .from('wallets')
              .insert({
                user_id: session.user.id,
                balance: 1000.0,
                currency: activeCurrency,
                account_number: newAcc,
              })
              .select('*')
              .maybeSingle();
            if (createdWallet) walletData = createdWallet;
          }

          setUser({
            username:
              profileRes.data?.username ||
              session.user.user_metadata?.username ||
              session.user.email?.split('@')[0] ||
              'Utilisateur',
            fullName: profileRes.data?.full_name || session.user.user_metadata?.full_name || '',
            email: session.user.email || '',
            avatarUrl: profileRes.data?.avatar_url || '',
          });

          setWallet({
            balance: Number(walletData?.balance ?? 0),
            currency: walletData?.currency || 'TND',
            accountNumber: walletData?.account_number || `SW-${session.user.id.slice(0, 8)}`,
          });
          setIsAuthenticated(true);
          return;
        }
      } catch (e) {
        console.warn('Échec chargement session Supabase:', e);
      } finally {
        endFetchIndicator();
      }
    }

    if (!token) {
      clearSession();
      endFetchIndicator();
      return;
    }

    // 4. Spring Boot Backend API Session
    beginFetchIndicator();
    try {
      const [profileResult, walletResult] = await Promise.allSettled([
        api.get<Profile>('/v1/profile/me'),
        api.get<Wallet>('/v1/wallet/me'),
      ]);

      if (profileResult.status === 'fulfilled') {
        setUser(profileResult.value.data);
        if (profileResult.value.data?.username) {
          localStorage.setItem('sw_api_user', profileResult.value.data.username);
        }
        localStorage.removeItem('sw_supabase_uid');
      } else {
        console.warn('Échec du chargement du profil:', profileResult.reason);
      }

      if (walletResult.status === 'fulfilled') {
        setWallet(walletResult.value.data);
      } else {
        console.warn('Échec du chargement du portefeuille:', walletResult.reason);
      }

      const rejectedReasons = [profileResult, walletResult]
        .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
        .map((result) => result.reason);

      if (rejectedReasons.some((rejection) => axios.isAxiosError(rejection) && rejection.response?.status === 401)) {
        localStorage.removeItem('token');
        clearSession();
        return;
      }

      setIsAuthenticated(true);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        localStorage.removeItem('token');
        clearSession();
        return;
      }
      console.error("Erreur lors de l'actualisation des données utilisateur:", error);
    } finally {
      endFetchIndicator();
    }
  }, [beginFetchIndicator, clearSession, endFetchIndicator]);

  // Écoute Realtime native avec Supabase (Postgres Changes)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !isAuthenticated) return;
    const client = supabase;

    let channel: ReturnType<typeof client.channel> | null = null;
    let cancelled = false;

    const setupRealtime = async () => {
      const {
        data: { session },
      } = await client.auth.getSession();
      if (!session?.user?.id || cancelled) return;

      const userId = session.user.id;
      channel = client
        .channel(`supabase-realtime-user-${userId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'wallets',
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            const newRow = payload.new as { balance?: number; currency?: string; account_number?: string } | undefined;
            if (newRow && newRow.balance !== undefined) {
              handleWalletUpdate({
                balance: Number(newRow.balance),
                currency: newRow.currency || walletRef.current?.currency || 'TND',
                accountNumber: newRow.account_number || walletRef.current?.accountNumber || '',
              });
            } else {
              void refreshUserData().catch(() => undefined);
            }
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'transactions',
            filter: `user_id=eq.${userId}`,
          },
          () => {
            void refreshUserData().catch(() => undefined);
            void invalidateLedgerQueries();
          }
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            console.log('[Supabase Realtime] Connecté aux changements de portefeuille et transactions');
          }
        });
    };

    void setupRealtime();

    return () => {
      cancelled = true;
      if (channel) {
        void client.removeChannel(channel);
      }
    };
  }, [isAuthenticated, handleWalletUpdate, refreshUserData]);

  const loginSuccess = useCallback(
    async (token: string) => {
      clearLedgerCache();
      applyToken(token);
      setIsAuthenticated(true);

      try {
        await refreshUserData();
      } catch {
        setIsAuthenticated(true);
      }
    },
    [applyToken, refreshUserData]
  );

  const loginLocal = useCallback(
    async (account: LocalAccount) => {
      clearLedgerCache();
      localStorage.setItem('token', toLocalToken(account));
      localStorage.removeItem('sw_supabase_uid');
      localStorage.removeItem('sw_api_user');
      delete api.defaults.headers.common.Authorization;
      await refreshUserData();
      setNotifications((prev) => [
        {
          id: Math.random().toString(36).substring(2, 9),
          title: 'Mode Local / Hors-ligne',
          message: LOCAL_MODE_MESSAGE,
          timestamp: new Date(),
          read: false,
          type: 'info',
        },
        ...prev,
      ]);
    },
    [refreshUserData]
  );

  const login = useCallback(
    async (credentials: { username: string; password: string }) => {
      if (isSupabaseConfigured && supabase) {
        const email = credentials.username.trim();
        if (!email.includes('@')) {
          throw new Error(getEmailRequiredError());
        }

        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password: credentials.password,
        });
        if (error) {
          throw new Error(error.message);
        }
        if (data.session) {
          localStorage.setItem('sw_supabase_uid', data.session.user.id);
          await loginSuccess(data.session.access_token);
          return;
        }
      }

      // Compte créé sur cet appareil en mode local
      const localAccount = isSupabaseConfigured
        ? null
        : await authenticateLocalAccount(credentials.username, credentials.password);
      if (localAccount) {
        await loginLocal(localAccount);
        return;
      }

      try {
        const response = await api.post<AuthResponse>('/v1/auth/authenticate', credentials);
        localStorage.setItem('sw_api_user', credentials.username.trim());
        await loginSuccess(response.data.token);
      } catch (error) {
        if (!isSupabaseConfigured && isBackendUnavailable(error)) {
          throw new Error(
            "Aucun serveur disponible et aucun compte local ne correspond. Créez un compte (mode local) ou utilisez le Mode Démo.",
            { cause: error }
          );
        }
        throw error;
      }
    },
    [loginSuccess, loginLocal]
  );

  const enterDemoMode = useCallback(async () => {
    clearLedgerCache();
    localStorage.setItem('token', 'sw-demo-session');
    localStorage.removeItem('sw_supabase_uid');
    localStorage.removeItem('sw_api_user');
    await seedDemoData();
    await refreshUserData();
  }, [refreshUserData]);

  useEffect(() => {
    queueMicrotask(() => {
      void refreshUserData().catch(() => undefined);
    });
  }, [refreshUserData]);

  const isLocalMode = isAuthenticated && !!user && isLocalToken(localStorage.getItem('token'));

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      wallet,
      isAuthenticated,
      loading,
      isRefreshing,
      login,
      loginSuccess,
      loginLocal,
      enterDemoMode,
      isLocalMode,
      refreshUserData,
      logout,
      notifications,
      unreadCount,
      markAllAsRead,
      clearNotifications,
    }),
    [
      user,
      wallet,
      isAuthenticated,
      loading,
      isRefreshing,
      login,
      loginSuccess,
      loginLocal,
      enterDemoMode,
      isLocalMode,
      refreshUserData,
      logout,
      notifications,
      unreadCount,
      markAllAsRead,
      clearNotifications,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
}
