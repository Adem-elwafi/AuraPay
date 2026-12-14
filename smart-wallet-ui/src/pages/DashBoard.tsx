import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, Send, History, Minus, Plus, ChevronDown, ChevronUp, BarChart2 } from "lucide-react";
import axios from "axios";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import Button from "../components/ui/Button";
import BottomSheet from "../components/ui/BottomSheet";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { getTransactionHistory, undoTransaction } from "../services/transaction.service";
import { getDashboardChart, getDashboardStats, isTransactionInflow } from "../services/analytics.service";
import type { ChartDataPoint, DashboardStatsResponse, DisplayTransaction, TransactionResponse } from "../api/types";
import { db, getCurrentOwnerId, type LocalTransaction } from "../lib/db";
import { DEMO_CONTACTS } from "../lib/demoData";
import { addMoney, getCurrencyDecimals, subMoney } from "../lib/money";
import type { Translations } from "../lib/i18n";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { useTr } from "../components/useTr";
import { isDemoSession, type QuickActionMode } from "../components/appEvents";
import { TransactionUndoToast } from "../components/ui/TransactionUndoToast";
import { DayDetailsModal } from "../components/DayDetailsModal";
import {
  BalancePanel,
  FlowAnalytics,
  type FlowPoint,
  QuickTransfer,
  RecentActivity,
  type SpendingCategory,
  StatCards,
  type StatItem,
  BudgetHealthCard,
} from "../features/dashboard";
import TransactionsList from "../components/TransactionsList";
import { scrollToAnchor } from "../lib/scrollToAnchor";

/** A local entry is considered already applied server-side if a matching server transaction exists close in time. */
const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

type ActiveSection = "dashboard" | "cards" | "transactions" | "analytics";

/** Anchor ids per section; RecentActivity has a mobile and a desktop copy. */
const SECTION_ANCHORS: [ActiveSection, string[]][] = [
  ["cards", ["cards"]],
  ["transactions", ["transactions", "transactions-desktop"]],
  ["analytics", ["analytics"]],
];

/** The visible section closest to 140px below the top of the viewport. */
function findActiveSection(): ActiveSection {
  if (window.scrollY < 120) return "dashboard";
  let active: ActiveSection = "dashboard";
  let bestDistance = Infinity;
  for (const [section, ids] of SECTION_ANCHORS) {
    for (const id of ids) {
      const el = document.getElementById(id);
      if (!el || el.getClientRects().length === 0) continue;
      const distance = Math.abs(el.getBoundingClientRect().top - 140);
      if (distance < bestDistance) {
        bestDistance = distance;
        active = section;
      }
    }
  }
  return active;
}

/** Translation keys for categories that are not (or no longer) in the user's preferences. */
const CATEGORY_KEYS: Record<string, keyof Translations> = {
  ALIMENTATION: "cat_food",
  CAFE: "cat_cafe",
  LOGEMENT: "cat_housing",
  FACTURES: "cat_bills",
  TRANSPORT: "cat_transport",
  SANTE: "cat_health",
  LOISIRS: "cat_leisure",
  SHOPPING: "cat_shopping",
  REVENUS: "cat_revenues",
  AUTRE: "cat_other",
};

const mergeWithPending = (
  serverTxs: TransactionResponse[],
  pendingTxs: LocalTransaction[],
  accountNumber?: string
): DisplayTransaction[] => {
  const safeServerTxs = Array.isArray(serverTxs) ? serverTxs : [];
  const safePendingTxs = Array.isArray(pendingTxs) ? pendingTxs : [];

  const pending: DisplayTransaction[] = safePendingTxs
    .filter((local) => {
      const localTime = new Date(local.timestamp).getTime();
      const safeLocalTime = isNaN(localTime) ? 0 : localTime;
      return !safeServerTxs.some((tx) => {
        const txTime = new Date(tx.timestamp).getTime();
        const safeTxTime = isNaN(txTime) ? 0 : txTime;
        return (
          tx.type === local.type &&
          Math.abs(Number(tx.amount) - Number(local.amount)) < 0.0005 &&
          Math.abs(safeTxTime - safeLocalTime) < DEDUPE_WINDOW_MS
        );
      });
    })
    .map((local) => ({
      // Negative ids never collide with server ids
      id: -Number(local.id ?? Date.now()),
      amount: Number(local.amount),
      timestamp: local.timestamp,
      type: local.type,
      category: (local.category as TransactionResponse["category"]) ?? null,
      description: local.description ?? null,
      senderAccountNumber: local.type === "CREDIT" ? null : local.senderAccountNumber ?? accountNumber ?? null,
      recipientAccountNumber: local.type === "CREDIT" ? accountNumber ?? null : local.recipientAccountNumber ?? null,
      pendingSync: true,
    }));

  if (pending.length === 0) return safeServerTxs;

  return [...pending, ...safeServerTxs].sort((a, b) => {
    const timeA = new Date(a.timestamp).getTime();
    const timeB = new Date(b.timestamp).getTime();
    return (isNaN(timeB) ? 0 : timeB) - (isNaN(timeA) ? 0 : timeA);
  });
};

export default function DashboardPage() {
  const { user, wallet, loading: sessionLoading, logout, refreshUserData } = useAuth();
  const { t, language } = useLanguage();
  const tr = useTr();
  const { monthlyBudget, alertThreshold, currency, categories, discreetMode } = usePreferences();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [transactions, setTransactions] = useState<TransactionResponse[]>([]);
  // Offline entries stored in IndexedDB and not yet synchronised (reactive)
  const ownerId = getCurrentOwnerId();
  const pendingRows = useLiveQuery(
    () =>
      db.transactions
        .where("ownerId")
        .equals(ownerId)
        .filter((tx) => tx.syncStatus !== "synced")
        .toArray(),
    [ownerId],
    [] as LocalTransaction[]
  );
  // useLiveQuery keeps its previous result while re-querying, so re-check the owner here
  const pendingLocalTxs = useMemo(
    () => pendingRows.filter((tx) => tx.ownerId === ownerId),
    [pendingRows, ownerId]
  );
  const displayedTransactions = useMemo(
    () => mergeWithPending(transactions, pendingLocalTxs, wallet?.accountNumber),
    [transactions, pendingLocalTxs, wallet?.accountNumber]
  );
  const [txLoading, setTxLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [dashboardStats, setDashboardStats] = useState<DashboardStatsResponse | null>(null);
  const [chartData, setChartData] = useState<ChartDataPoint[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [analyticsFailed, setAnalyticsFailed] = useState(false);
  const [pendingUndoTx, setPendingUndoTx] = useState<TransactionResponse | null>(null);
  const [selectedDayForDetails, setSelectedDayForDetails] = useState<string | null>(null);

  // Modals state
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [mobileAnalyticsOpen, setMobileAnalyticsOpen] = useState(false);
  const [actionModal, setActionModal] = useState<{
    open: boolean;
    mode: "deposit" | "p2p" | "expense";
  }>({
    open: false,
    mode: "deposit",
  });

  // Listen to open-quick-action global event (e.g. from BottomNav center button)
  useEffect(() => {
    const handleQuickAction = (e: Event) => {
      const customEvent = e as CustomEvent<{ mode?: "deposit" | "p2p" | "expense" }>;
      setActionModal({
        open: true,
        mode: customEvent.detail?.mode || "expense",
      });
    };
    window.addEventListener("open-quick-action", handleQuickAction);
    return () => window.removeEventListener("open-quick-action", handleQuickAction);
  }, []);

  // Hash navigation (BottomNav / Navbar): open the mobile analytics accordion, then scroll to the visible section
  useEffect(() => {
    if (!location.hash) return;
    if (location.hash === "#analytics") queueMicrotask(() => setMobileAnalyticsOpen(true));
    const id = window.setTimeout(() => scrollToAnchor(location.hash), 60);
    return () => window.clearTimeout(id);
  }, [location.hash, location.key]);

  // Quick action requested from another page through router state: open it once, then clear it
  useEffect(() => {
    const quickAction = (location.state as { quickAction?: QuickActionMode } | null)?.quickAction;
    if (!quickAction) return;
    queueMicrotask(() => {
      setActionModal({ open: true, mode: quickAction });
      navigate(
        { pathname: location.pathname, search: location.search, hash: location.hash },
        { replace: true, state: null }
      );
    });
  }, [location, navigate]);

  // Section navigation while already on the dashboard
  useEffect(() => {
    let timer: number | undefined;
    const handleScrollToSection = (e: Event) => {
      const hash = (e as CustomEvent<{ hash?: string }>).detail?.hash ?? "";
      if (hash === "#analytics") setMobileAnalyticsOpen(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!hash || hash === "#dashboard") {
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        scrollToAnchor(hash);
      }, 60);
    };
    window.addEventListener("vaultis-scroll-to-section", handleScrollToSection);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("vaultis-scroll-to-section", handleScrollToSection);
    };
  }, []);

  // Publish this month's spending for the Sidebar progress bar
  useEffect(() => {
    if (!dashboardStats) return;
    window.dispatchEvent(
      new CustomEvent("vaultis-stats-updated", {
        detail: { monthlySpent: dashboardStats?.totalExpenses ?? 0 },
      })
    );
  }, [dashboardStats?.totalExpenses, dashboardStats]);

  // Full-page spinner: the sections only exist once this is false
  const initializing =
    sessionLoading || ((txLoading || analyticsLoading) && displayedTransactions.length === 0 && !dashboardStats);

  // Tell the navigation which section is on screen
  useEffect(() => {
    if (initializing) return;
    let current: ActiveSection | null = null;
    let frame = 0;
    const update = () => {
      frame = 0;
      const section = findActiveSection();
      if (section === current) return;
      current = section;
      window.dispatchEvent(new CustomEvent("vaultis-active-section", { detail: { section } }));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    schedule(); // deferred so navigation listeners mounted after this page receive it
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [initializing]);

  const firstName = useMemo(() => {
    if (user?.fullName?.trim()) {
      return user.fullName.trim().split(" ")[0];
    }
    return user?.username || "";
  }, [user]);

  const periodLabel = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const locale = language === "ar" ? "ar-TN" : language === "en" ? "en-US" : "fr-TN";
    const fmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });
    return typeof fmt.formatRange === "function"
      ? fmt.formatRange(start, end)
      : `${new Intl.DateTimeFormat(locale, { day: "numeric" }).format(start)} – ${fmt.format(end)}`;
  }, [language]);

  const loadData = useCallback(async () => {
    setTxLoading(true);
    setError(null);

    try {
      const txData = await getTransactionHistory();
      if (Array.isArray(txData)) {
        setTransactions(txData);
      } else {
        setTransactions([]);
      }
    } catch (err: unknown) {
      // Keep the last known history on network failure (offline); local pending entries are merged on top
      if (axios.isAxiosError(err) && !err.response) return;
      setTransactions([]);
      if (axios.isAxiosError(err)) {
        if (err.response?.status === 401 && localStorage.getItem('token') !== 'sw-demo-session') {
          logout();
          return;
        }
      }
    } finally {
      setTxLoading(false);
    }
  }, [logout]);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    setAnalyticsFailed(false);

    try {
      const [statsData, chartSeries] = await Promise.all([
        getDashboardStats(),
        getDashboardChart(),
      ]);

      setDashboardStats(statsData);
      setChartData(Array.isArray(chartSeries) ? chartSeries : []);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        if (localStorage.getItem('token') !== 'sw-demo-session') {
          logout();
          return;
        }
      }
      if (localStorage.getItem('token') !== 'sw-demo-session') {
        setAnalyticsFailed(true);
      }
    } finally {
      setAnalyticsLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadData();
      void loadAnalytics();
    });
  }, [loadData, loadAnalytics]);

  // Écoute des mises à jour temps réel (Supabase Realtime ou virement inter-onglets)
  useEffect(() => {
    const handleTxUpdate = () => {
      void loadData();
      void loadAnalytics();
      void refreshUserData().catch(() => undefined);
    };
    window.addEventListener('vaultis-tx-updated', handleTxUpdate);
    return () => window.removeEventListener('vaultis-tx-updated', handleTxUpdate);
  }, [loadData, loadAnalytics, refreshUserData]);

  const handleTransactionSuccess = useCallback((tx?: TransactionResponse) => {
    void loadData();
    void loadAnalytics();
    void refreshUserData().catch(() => undefined);
    if (tx && tx.id) {
      setPendingUndoTx(tx);
    }
    if (actionModal.open) {
      setTimeout(() => {
        setActionModal({ open: false, mode: "deposit" });
      }, 900);
    }
  }, [loadData, loadAnalytics, refreshUserData, actionModal.open]);

  const handleUndo = useCallback(async (tx: TransactionResponse) => {
    await undoTransaction(tx.id);
    await loadData();
    await loadAnalytics();
    await refreshUserData().catch(() => undefined);
    showToast({
      type: "success",
      message: tr("undo_success", { fr: "Opération annulée.", ar: "تم إلغاء العملية.", en: "Transaction undone." }),
    });
  }, [loadData, loadAnalytics, refreshUserData, showToast, tr]);

  // One entry per day. When the backend omits the daily fields, they are derived from the
  // cumulative balance; the first day is rebuilt from that day's transactions.
  const dailySeries = useMemo(() => {
    if (chartData.length === 0) return [];
    const decimals = getCurrencyDecimals(currency);
    const firstDay = (chartData[0]?.date || "").slice(0, 10);
    const firstDayNet = transactions.reduce((sum, tx) => {
      const d = new Date(tx.timestamp);
      if (isNaN(d.getTime())) return sum;
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (ymd !== firstDay) return sum;
      const amt = Math.abs(Number(tx.amount) || 0);
      return isTransactionInflow(tx, wallet?.accountNumber)
        ? addMoney(sum, amt, decimals)
        : subMoney(sum, amt, decimals);
    }, 0);

    return chartData.map((p, i) => {
      const balance = Number(p.amount) || 0;
      const delta = i > 0 ? subMoney(balance, Number(chartData[i - 1].amount) || 0, decimals) : firstDayNet;
      const net = p.dailyNet ?? delta;
      return {
        date: p.date || p.label || "",
        balance,
        net,
        inflow: p.dailyInflow ?? Math.max(0, net),
        outflow: p.dailyOutflow ?? Math.max(0, -net),
      };
    });
  }, [chartData, transactions, wallet, currency]);

  const dailyFlowPoints = useMemo<FlowPoint[]>(
    () => dailySeries.map(({ date, net, balance }) => ({ date, net, balance })),
    [dailySeries]
  );

  // Outflows only: incoming Spring P2P transfers are DEBIT rows but are not spending.
  const { spendingBreakdown, topCategory } = useMemo(() => {
    const decimals = getCurrencyDecimals(currency);
    const now = new Date();

    const labelFor = (id: string): string => {
      const category = categories.find((c) => c.id === id);
      if (category) {
        return language === "ar" ? category.nameAr : language === "en" ? category.nameEn : category.nameFr;
      }
      const key = CATEGORY_KEYS[id];
      return key ? t(key) : id;
    };

    const totalsByLabel = (rows: TransactionResponse[]) => {
      const totals = new Map<string, number>();
      let total = 0;
      rows.forEach((tx) => {
        const amt = Math.abs(Number(tx.amount) || 0);
        // "REVENUS" is an income tag; on an outflow it only means "uncategorised"
        const id = !tx.category || tx.category === "REVENUS" ? "AUTRE" : tx.category;
        const label = labelFor(id);
        totals.set(label, addMoney(totals.get(label) ?? 0, amt, decimals));
        total = addMoney(total, amt, decimals);
      });
      return Array.from(totals, ([label, amount]) => ({
        label,
        amount,
        share: total > 0 ? Math.round((amount / total) * 100) : 0,
      })).sort((a, b) => b.amount - a.amount);
    };

    const outflows = transactions.filter((tx) => !isTransactionInflow(tx, wallet?.accountNumber));
    const thisMonth = outflows.filter((tx) => {
      const d = new Date(tx.timestamp);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    });

    return {
      spendingBreakdown: totalsByLabel(outflows).filter((c) => c.amount > 0) as SpendingCategory[],
      topCategory: totalsByLabel(thisMonth).find((c) => c.amount > 0) ?? null,
    };
  }, [transactions, wallet, categories, language, currency, t]);

  // Stat items with real values, trends and daily sparkline curves
  const statItems = useMemo<StatItem[]>(() => {
    const series = (pick: (d: (typeof dailySeries)[number]) => number) =>
      dailySeries.length >= 2 ? dailySeries.map(pick) : [0, 0];

    return [
      {
        key: "income",
        label: t('revenues_month'),
        value: dashboardStats?.totalRevenues ?? 0,
        delta: dashboardStats?.revenuesTrend ?? 0,
        trend: series((d) => d.inflow),
      },
      {
        key: "spending",
        label: t('spending'),
        value: dashboardStats?.totalExpenses ?? 0,
        delta: dashboardStats?.expensesTrend ?? 0,
        trend: series((d) => d.outflow),
      },
      {
        key: "savings",
        label: t('savings'),
        value: dashboardStats?.totalSavings ?? 0,
        delta: dashboardStats?.savingsTrend ?? 0,
        trend: series((d) => d.net),
      },
    ];
  }, [dashboardStats, dailySeries, t]);

  // Quick contacts extracted from real transactions
  const quickContacts = useMemo(() => {
    const contactsMap = new Map<string, { id: string; name: string; walletId: string }>();
    const normalizeAcc = (v?: string | null) => (v ?? "").replace(/\s+/g, "").toUpperCase();
    const myAcc = normalizeAcc(wallet?.accountNumber);

    transactions.forEach((tx) => {
      const isCredit = isTransactionInflow(tx, wallet?.accountNumber);
      const targetId = isCredit ? tx.senderAccountNumber : tx.recipientAccountNumber;
      const normTarget = normalizeAcc(targetId);

      if (targetId && normTarget !== myAcc && !contactsMap.has(normTarget)) {
        const known = DEMO_CONTACTS.find((c) => normalizeAcc(c.accountNumber) === normTarget);
        let cleanName = known?.name ?? "";

        if (!cleanName && tx.description) {
          const stripped = tx.description
            .replace(/^(virement\s+(vers|reçu\s+de|de|à|pour)|transfer\s+(to|from)|remboursement)\s+/i, "")
            .split(/\s+[—–-]\s+/)[0]
            .trim();
          if (stripped && stripped.length >= 2) {
            cleanName = stripped;
          }
        }

        if (!cleanName) {
          cleanName = `SW-…${normTarget.slice(-4)}`;
        }

        contactsMap.set(normTarget, {
          id: `c-${tx.id}`,
          name: cleanName,
          walletId: targetId,
        });
      }
    });

    return Array.from(contactsMap.values()).slice(0, 3);
  }, [transactions, wallet]);

  const errorMessage =
    error ??
    (analyticsFailed
      ? tr("analytics_load_failed", { fr: "Impossible de charger les analyses financières.", ar: "تعذر تحميل التحليلات المالية.", en: "Could not load your financial analytics." })
      : null);

  if (initializing) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-[var(--accent-light)]">
        <div className="flex flex-col items-center gap-4">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-[var(--accent-20)] border-t-[var(--accent)]" />
          <p className="eyebrow !text-xs tracking-[0.3em] text-[var(--muted)]">
            {tr("dashboard_init", { fr: "Initialisation de votre espace Elite...", ar: "جارٍ تجهيز فضائك...", en: "Setting up your Elite space..." })}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative text-[var(--text)]">
      {isDemoSession() && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-2.5">
          <div className="min-w-0 text-start">
            <p className="text-xs font-semibold text-[var(--text)]">{t('demo_banner_title')}</p>
            <p className="text-xs text-[var(--muted)]">{t('demo_banner_subtitle')}</p>
          </div>
          <Link
            to="/settings"
            className="shrink-0 rounded-lg border border-amber-500/30 px-3 py-1 text-xs font-medium text-[var(--text)] transition hover:bg-amber-500/15"
          >
            {t('nav_settings')}
          </Link>
        </div>
      )}

      {/* Error Banner */}
      {errorMessage && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-rose-500/30 bg-[var(--negative-15)] px-4 py-3 text-sm text-[var(--negative)]">
          <span>{errorMessage}</span>
          <button
            onClick={() => {
              setError(null);
              setAnalyticsFailed(false);
            }}
            className="text-xs font-semibold hover:underline cursor-pointer"
          >
            {t('close')}
          </button>
        </div>
      )}

      {/* Period Header + Action Buttons */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-[26px]">
            {t('nav_dashboard')}
          </h1>
          <p className="tabular mt-1 text-xs text-[var(--muted)]">
            {periodLabel}
            {firstName ? ` · ${firstName}` : ""}
          </p>
        </div>
        {/* Desktop Header Action Buttons */}
        <div className="hidden sm:flex gap-2.5">
          <Button
            variant="outline"
            onClick={() => setActionModal({ open: true, mode: "deposit" })}
          >
            <ArrowDownLeft className="h-4 w-4" /> {t('deposit')}
          </Button>
          <Button onClick={() => setActionModal({ open: true, mode: "p2p" })}>
            <Send className="h-4 w-4" /> {t('mode_p2p')}
          </Button>
        </div>
      </div>

      {/* 2. Mobile Action Pills: [ ➖ Add Expense ] & [ ➕ Add Income ] */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:hidden">
        <button
          type="button"
          onClick={() => setActionModal({ open: true, mode: "expense" })}
          className="flex items-center justify-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 py-2.5 px-4 text-xs font-semibold text-rose-700 dark:text-rose-300 active:scale-98 transition cursor-pointer hover:bg-rose-500/15"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden />
          <span>{tr("pill_expense", { fr: "Saisir Dépense", ar: "إضافة مصروف", en: "Add Expense" })}</span>
        </button>

        <button
          type="button"
          onClick={() => setActionModal({ open: true, mode: "deposit" })}
          className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 py-2.5 px-4 text-xs font-semibold text-emerald-700 dark:text-emerald-300 active:scale-98 transition cursor-pointer hover:bg-emerald-500/15"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          <span>{tr("pill_income", { fr: "Saisir Entrée", ar: "إضافة دخل", en: "Add Income" })}</span>
        </button>
      </div>

      {/* 12-Column Responsive Layout */}
      <div className="mt-6 sm:mt-8 grid gap-6 lg:grid-cols-12">
        {/* Main Column (8 cols): 1. BalancePanel → 3. StatCards → 4. RecentActivity (on mobile) → 5. FlowAnalytics */}
        <div className="min-w-0 space-y-6 lg:col-span-8">
          {/* 1. Salutation & Solde Principal (Carte Elite) */}
          <section id="cards" className="scroll-mt-28">
            <BalancePanel
              wallet={wallet}
              holder={firstName}
              monthlyLimit={monthlyBudget}
              monthlySpent={dashboardStats?.totalExpenses ?? 0}
              onDepositClick={() => setActionModal({ open: true, mode: "deposit" })}
              onWithdrawClick={() => setActionModal({ open: true, mode: "expense" })}
              onSettingsClick={() => setIsHistoryModalOpen(true)}
            />
          </section>

          {/* 3. Résumé du Mois (Cartes de stats avec jauge de budget) */}
          <section>
            <StatCards stats={statItems} />
          </section>

          {/* 4. Dernières Dépenses (Activité récente) - Placé ici pour smartphone */}
          <div className="lg:hidden">
            <section id="transactions" className="scroll-mt-28">
              <RecentActivity
                items={displayedTransactions}
                currentAccountNumber={wallet?.accountNumber}
                onViewAll={() => setIsHistoryModalOpen(true)}
                maxItems={5}
              />
            </section>
          </div>

          {/* 5. Graphiques & Donut d'analyse (présentés sous forme repliable / accordéon sur mobile) */}
          <section id="analytics" className="scroll-mt-28">
            {/* Mobile Accordion Header */}
            <div className="lg:hidden mb-2">
              <button
                type="button"
                onClick={() => setMobileAnalyticsOpen((prev) => !prev)}
                className="w-full flex items-center justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 text-sm font-bold text-[var(--text)] transition cursor-pointer hover:bg-[var(--surface-3)]"
              >
                <div className="flex items-center gap-2.5">
                  <BarChart2 className="h-4 w-4 text-[var(--accent)]" />
                  <span>{tr("analytics_accordion", { fr: "Graphiques & Analyse des Dépenses", ar: "الرسوم البيانية وتحليل المصاريف", en: "Charts & Spending Analysis" })}</span>
                </div>
                {mobileAnalyticsOpen ? (
                  <ChevronUp className="h-4 w-4 text-[var(--muted)]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[var(--muted)]" />
                )}
              </button>
            </div>

            <div className={!mobileAnalyticsOpen ? "hidden lg:block" : "block"}>
              <FlowAnalytics
                dailyFlow={dailyFlowPoints}
                breakdown={spendingBreakdown}
                currency={currency}
                onRecordTransaction={() => setActionModal({ open: true, mode: "expense" })}
                onSelectDate={(d) => setSelectedDayForDetails(d)}
                insight={{
                  title: tr("flow_insight_title", { fr: "Insight Elite", ar: "رؤية مالية", en: "Elite Insight" }),
                  spendingChange: dashboardStats?.expensesTrend ?? 0,
                }}
                onViewReport={() => setIsHistoryModalOpen(true)}
              />
            </div>
          </section>
        </div>

        {/* Aside Column (4 cols, visible on desktop / large screen): BudgetHealthCard → QuickTransfer → RecentActivity */}
        <aside
          className="min-w-0 space-y-6 lg:col-span-4"
          aria-label={tr("aside_label", { fr: "Actions rapides et flux", ar: "الإجراءات السريعة والنشاط", en: "Quick actions and activity" })}
        >
          <section>
            <BudgetHealthCard
              monthlySpent={dashboardStats?.totalExpenses ?? 0}
              monthlyBudget={monthlyBudget}
              alertThreshold={alertThreshold}
              currency={currency}
              topCategory={topCategory}
              discreetMode={discreetMode}
            />
          </section>

          <section id="virement" className="hidden lg:block">
            <QuickTransfer
              balance={wallet?.balance}
              contacts={quickContacts}
              onTransferSuccess={handleTransactionSuccess}
            />
          </section>

          <section id="transactions-desktop" className="hidden lg:block scroll-mt-28">
            <RecentActivity
              items={displayedTransactions}
              currentAccountNumber={wallet?.accountNumber}
              onViewAll={() => setIsHistoryModalOpen(true)}
              maxItems={5}
            />
          </section>

        </aside>
      </div>

      {/* History ("Tout voir") */}
      <BottomSheet
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        title={t('history_title')}
        size="lg"
        headerIcon={<History className="h-5 w-5 text-[var(--accent)]" aria-hidden />}
      >
        <TransactionsList
          transactions={displayedTransactions}
          currentAccountNumber={wallet?.accountNumber}
          showControls={true}
        />
      </BottomSheet>

      {/* Quick Action: BottomSheet on Mobile, Modal on Desktop */}
      <BottomSheet
        isOpen={actionModal.open}
        onClose={() => setActionModal({ open: false, mode: "deposit" })}
        title={
          actionModal.mode === "deposit"
            ? t('confirm_deposit')
            : actionModal.mode === "expense"
            ? t('confirm_expense')
            : t('confirm_transfer')
        }
      >
        <QuickTransfer
          balance={wallet?.balance}
          contacts={quickContacts}
          initialMode={actionModal.mode}
          standalone={true}
          onTransferSuccess={handleTransactionSuccess}
        />
      </BottomSheet>

      {/* Day Details Modal on Chart Click */}
      <DayDetailsModal
        isOpen={Boolean(selectedDayForDetails)}
        onClose={() => setSelectedDayForDetails(null)}
        dateStr={selectedDayForDetails}
        transactions={displayedTransactions}
        currentAccountNumber={wallet?.accountNumber}
        onUndoTransaction={async (tx) => {
          try {
            await handleUndo(tx);
            setSelectedDayForDetails(null);
          } catch (err) {
            console.error("Failed to undo transaction:", err);
            showToast({
              type: "error",
              message: tr("undo_failed", { fr: "Impossible d'annuler l'opération.", ar: "تعذر إلغاء العملية.", en: "Could not undo the transaction." }),
            });
          }
        }}
      />

      {/* Real-time Undo Toast */}
      {pendingUndoTx && (
        <TransactionUndoToast
          transaction={pendingUndoTx}
          durationSeconds={7}
          onUndo={handleUndo}
          onDismiss={() => setPendingUndoTx(null)}
        />
      )}
    </div>
  );
}