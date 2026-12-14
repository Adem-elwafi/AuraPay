import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, Send, Minus, Plus } from "lucide-react";
import axios from "axios";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Alert, BottomSheet, ErrorBoundary, TransactionUndoToast } from "../components/ui";
import Button from "../components/ui/Button";
import { DayDetailsModal } from "../components/DayDetailsModal";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { useTr } from "../components/useTr";
import { isDemoSession, type QuickActionMode } from "../components/appEvents";
import { getTransactionHistory, undoTransaction } from "../services/transaction.service";
import { getDashboardChart, getDashboardStats, isTransactionInflow } from "../services/analytics.service";
import type { ChartDataPoint, DashboardStatsResponse, DisplayTransaction, TransactionResponse } from "../api/types";
import { db, getCurrentOwnerId, type LocalTransaction } from "../lib/db";
import { addMoney, getCurrencyDecimals, subMoney } from "../lib/money";
import { extractQuickContacts, resolveCategoryLabel } from "../core/categories";
import { BalancePanel, BudgetHealthCard, FlowAnalytics, QuickTransfer, RecentActivity, StatCards } from "../features/dashboard";

/** A local entry is considered already applied server-side if a matching server transaction exists close in time. */
const DEDUPE_WINDOW_MS = 10 * 60 * 1000;
const toTime = (timestamp: string) => new Date(timestamp).getTime() || 0;
const isDemoToken = () => localStorage.getItem("token") === "sw-demo-session";
const PILL = "flex items-center justify-center gap-2 rounded-xl border py-2.5 px-4 text-xs font-semibold active:scale-98 transition cursor-pointer";

function mergeWithPending(serverTxs: TransactionResponse[], pendingTxs: LocalTransaction[], account?: string): DisplayTransaction[] {
  const isApplied = (local: LocalTransaction) =>
    serverTxs.some((tx) =>
      tx.type === local.type &&
      Math.abs(Number(tx.amount) - Number(local.amount)) < 0.0005 &&
      Math.abs(toTime(tx.timestamp) - toTime(local.timestamp)) < DEDUPE_WINDOW_MS
    );
  const pending: DisplayTransaction[] = pendingTxs.filter((local) => !isApplied(local)).map((local) => ({
    id: -Number(local.id ?? Date.now()), // Negative ids never collide with server ids
    amount: Number(local.amount),
    timestamp: local.timestamp,
    type: local.type,
    category: (local.category as TransactionResponse["category"]) ?? null,
    description: local.description ?? null,
    senderAccountNumber: local.type === "CREDIT" ? null : local.senderAccountNumber ?? account ?? null,
    recipientAccountNumber: local.type === "CREDIT" ? account ?? null : local.recipientAccountNumber ?? null,
    pendingSync: true,
  }));
  if (pending.length === 0) return serverTxs;
  return [...pending, ...serverTxs].sort((a, b) => toTime(b.timestamp) - toTime(a.timestamp));
}

export default function DashboardPage() {
  const { user, wallet, loading: sessionLoading, logout, refreshUserData } = useAuth();
  const { t, language } = useLanguage();
  const tr = useTr();
  const { monthlyBudget, alertThreshold, currency, categories, discreetMode } = usePreferences();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState<TransactionResponse[]>([]);
  const [txLoading, setTxLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [dashboardStats, setDashboardStats] = useState<DashboardStatsResponse | null>(null);
  const [chartData, setChartData] = useState<ChartDataPoint[]>([]);
  const [analyticsFailed, setAnalyticsFailed] = useState(false);
  const [pendingUndoTx, setPendingUndoTx] = useState<TransactionResponse | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<{ open: boolean; mode: QuickActionMode }>({ open: false, mode: "deposit" });
  const openAction = (mode: QuickActionMode) => setActionModal({ open: true, mode });
  const closeAction = () => setActionModal({ open: false, mode: "deposit" });
  // Offline entries stored in IndexedDB and not yet synchronised (reactive)
  const ownerId = getCurrentOwnerId();
  const pendingRows = useLiveQuery(
    () => db.transactions.where("ownerId").equals(ownerId).filter((tx) => tx.syncStatus !== "synced").toArray(),
    [ownerId],
    [] as LocalTransaction[]
  );
  const displayedTransactions = useMemo(() => {
    // useLiveQuery keeps its previous result while re-querying, so re-check the owner here
    const own = pendingRows.filter((tx) => tx.ownerId === ownerId);
    return mergeWithPending(transactions, own, wallet?.accountNumber);
  }, [transactions, pendingRows, ownerId, wallet?.accountNumber]);
  // Global quick-action event (e.g. from the BottomNav center button)
  useEffect(() => {
    const handleQuickAction = (e: Event) => {
      const { detail } = e as CustomEvent<{ mode?: QuickActionMode }>;
      setActionModal({ open: true, mode: detail?.mode || "expense" });
    };
    window.addEventListener("open-quick-action", handleQuickAction);
    return () => window.removeEventListener("open-quick-action", handleQuickAction);
  }, []);
  // Quick action requested from another page through router state: open it once, then clear it
  useEffect(() => {
    const quickAction = (location.state as { quickAction?: QuickActionMode } | null)?.quickAction;
    if (!quickAction) return;
    queueMicrotask(() => {
      setActionModal({ open: true, mode: quickAction });
      const { pathname, search, hash } = location;
      navigate({ pathname, search, hash }, { replace: true, state: null });
    });
  }, [location, navigate]);
  // Publish this month's spending for the Sidebar progress bar
  useEffect(() => {
    if (!dashboardStats) return;
    window.dispatchEvent(new CustomEvent("vaultis-stats-updated", { detail: { monthlySpent: dashboardStats.totalExpenses ?? 0 } }));
  }, [dashboardStats]);

  const firstName = user?.fullName?.trim().split(" ")[0] || user?.username || "";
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
    try {
      const txData = await getTransactionHistory();
      setTransactions(Array.isArray(txData) ? txData : []);
    } catch (err: unknown) {
      // Keep the last known history on network failure (offline); local pending entries are merged on top
      if (axios.isAxiosError(err) && !err.response) return;
      setTransactions([]);
      if (axios.isAxiosError(err) && err.response?.status === 401 && !isDemoToken()) logout();
    } finally {
      setTxLoading(false);
    }
  }, [logout]);
  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    setAnalyticsFailed(false);
    try {
      const [statsData, chartSeries] = await Promise.all([getDashboardStats(), getDashboardChart()]);
      setDashboardStats(statsData);
      setChartData(Array.isArray(chartSeries) ? chartSeries : []);
    } catch (err: unknown) {
      if (isDemoToken()) return;
      if (axios.isAxiosError(err) && err.response?.status === 401) logout();
      else setAnalyticsFailed(true);
    } finally {
      setAnalyticsLoading(false);
    }
  }, [logout]);
  const reloadAll = useCallback(() => {
    void loadData();
    void loadAnalytics();
    void refreshUserData().catch(() => undefined);
  }, [loadData, loadAnalytics, refreshUserData]);
  useEffect(() => queueMicrotask(() => { void loadData(); void loadAnalytics(); }), [loadData, loadAnalytics]);
  // Real-time updates (Supabase Realtime or a transfer made in another tab)
  useEffect(() => {
    window.addEventListener("vaultis-tx-updated", reloadAll);
    return () => window.removeEventListener("vaultis-tx-updated", reloadAll);
  }, [reloadAll]);
  const handleTransactionSuccess = useCallback((tx?: TransactionResponse) => {
    reloadAll();
    if (tx?.id) setPendingUndoTx(tx);
    if (actionModal.open) setTimeout(() => setActionModal({ open: false, mode: "deposit" }), 900);
  }, [reloadAll, actionModal.open]);
  const handleUndo = useCallback(async (tx: TransactionResponse) => {
    await undoTransaction(tx.id);
    await loadData();
    await loadAnalytics();
    await refreshUserData().catch(() => undefined);
    showToast({ type: "success", message: tr("undo_success", { fr: "Opération annulée.", ar: "تم إلغاء العملية.", en: "Transaction undone." }) });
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
      return isTransactionInflow(tx, wallet?.accountNumber) ? addMoney(sum, amt, decimals) : subMoney(sum, amt, decimals);
    }, 0);
    return chartData.map((p, i) => {
      const balance = Number(p.amount) || 0;
      const delta = i > 0 ? subMoney(balance, Number(chartData[i - 1].amount) || 0, decimals) : firstDayNet;
      const net = p.dailyNet ?? delta;
      const inflow = p.dailyInflow ?? Math.max(0, net);
      const outflow = p.dailyOutflow ?? Math.max(0, -net);
      return { date: p.date || p.label || "", balance, net, inflow, outflow };
    });
  }, [chartData, transactions, wallet, currency]);
  // Outflows only: incoming Spring P2P transfers are DEBIT rows but are not spending.
  const { spendingBreakdown, topCategory } = useMemo(() => {
    const decimals = getCurrencyDecimals(currency);
    const now = new Date();
    const totalsByLabel = (rows: TransactionResponse[]) => {
      const totals = new Map<string, number>();
      let total = 0;
      rows.forEach((tx) => {
        const amt = Math.abs(Number(tx.amount) || 0);
        // "REVENUS" is an income tag; on an outflow it only means "uncategorised"
        const id = !tx.category || tx.category === "REVENUS" ? "AUTRE" : tx.category;
        const label = resolveCategoryLabel(id, categories, t, language);
        totals.set(label, addMoney(totals.get(label) ?? 0, amt, decimals));
        total = addMoney(total, amt, decimals);
      });
      const share = (amount: number) => (total > 0 ? Math.round((amount / total) * 100) : 0);
      return Array.from(totals, ([label, amount]) => ({ label, amount, share: share(amount) }))
        .filter((c) => c.amount > 0)
        .sort((a, b) => b.amount - a.amount);
    };
    const outflows = transactions.filter((tx) => !isTransactionInflow(tx, wallet?.accountNumber));
    const thisMonth = outflows.filter((tx) => {
      const d = new Date(tx.timestamp);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    });
    return { spendingBreakdown: totalsByLabel(outflows), topCategory: totalsByLabel(thisMonth)[0] ?? null };
  }, [transactions, wallet, categories, language, currency, t]);
  // Stat items with real values, trends and daily sparkline curves
  const statItems = useMemo(() => {
    const series = (key: "inflow" | "outflow" | "net") => (dailySeries.length >= 2 ? dailySeries.map((d) => d[key]) : [0, 0]);
    const s = dashboardStats;
    return [
      { key: "income", label: t("revenues_month"), value: s?.totalRevenues ?? 0, delta: s?.revenuesTrend ?? 0, trend: series("inflow") },
      { key: "spending", label: t("spending"), value: s?.totalExpenses ?? 0, delta: s?.expensesTrend ?? 0, trend: series("outflow") },
      { key: "savings", label: t("savings"), value: s?.totalSavings ?? 0, delta: s?.savingsTrend ?? 0, trend: series("net") },
    ];
  }, [dashboardStats, dailySeries, t]);
  const quickContacts = useMemo(() => extractQuickContacts(transactions, wallet?.accountNumber), [transactions, wallet?.accountNumber]);
  // Full-page spinner until the first load has something to show
  if (sessionLoading || ((txLoading || analyticsLoading) && displayedTransactions.length === 0 && !dashboardStats)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-[var(--accent-light)]">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-[var(--accent-20)] border-t-[var(--accent)]" />
        <p className="eyebrow !text-xs tracking-[0.3em] text-[var(--muted)]">
          {tr("dashboard_init", { fr: "Initialisation de votre espace Elite...", ar: "جارٍ تجهيز فضائك...", en: "Setting up your Elite space..." })}
        </p>
      </div>
    );
  }
  const monthlySpent = dashboardStats?.totalExpenses ?? 0;
  const quickTransferProps = { balance: wallet?.balance, contacts: quickContacts, onTransferSuccess: handleTransactionSuccess };
  const modalTitleKey = actionModal.mode === "deposit" ? "confirm_deposit" : actionModal.mode === "expense" ? "confirm_expense" : "confirm_transfer";
  const pills = [
    { mode: "expense" as const, Icon: Minus, label: tr("pill_expense", { fr: "Saisir Dépense", ar: "إضافة مصروف", en: "Add Expense" }),
      tone: "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15" },
    { mode: "deposit" as const, Icon: Plus, label: tr("pill_income", { fr: "Saisir Entrée", ar: "إضافة دخل", en: "Add Income" }),
      tone: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15" },
  ];
  return (
    <div className="relative text-[var(--text)]">
      {isDemoSession() && (
        <Alert variant="warning" role="status" title={t("demo_banner_title")} className="mb-5"
          action={<Link to="/settings" className="text-xs font-semibold underline underline-offset-2">{t("nav_settings")}</Link>}>
          {t("demo_banner_subtitle")}
        </Alert>
      )}
      {analyticsFailed && (
        <Alert variant="danger" className="mb-5" onDismiss={() => setAnalyticsFailed(false)}>
          {tr("analytics_load_failed", { fr: "Impossible de charger les analyses financières.", ar: "تعذر تحميل التحليلات المالية.", en: "Could not load your financial analytics." })}
        </Alert>
      )}
      {/* Period header + desktop action buttons */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-[26px]">{t("nav_dashboard")}</h1>
          <p className="tabular mt-1 text-xs text-[var(--muted)]">{periodLabel}{firstName ? ` · ${firstName}` : ""}</p>
        </div>
        <div className="hidden sm:flex gap-2.5">
          <Button variant="outline" onClick={() => openAction("deposit")}><ArrowDownLeft className="h-4 w-4" /> {t("deposit")}</Button>
          <Button onClick={() => openAction("p2p")}><Send className="h-4 w-4" /> {t("mode_p2p")}</Button>
        </div>
      </div>
      {/* Mobile action pills */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:hidden">
        {pills.map(({ mode, Icon, label, tone }) => (
          <button key={mode} type="button" onClick={() => openAction(mode)} className={`${PILL} ${tone}`}>
            <Icon className="h-3.5 w-3.5" aria-hidden />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="mt-6 sm:mt-8 grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          <section id="cards" className="scroll-mt-28">
            <BalancePanel wallet={wallet} holder={firstName} monthlyLimit={monthlyBudget} monthlySpent={monthlySpent}
              onDepositClick={() => openAction("deposit")} onWithdrawClick={() => openAction("expense")}
              onSettingsClick={() => navigate("/cards")} />
          </section>
          <section><StatCards stats={statItems} /></section>
          <section id="analytics" className="scroll-mt-28">
            <ErrorBoundary>
              <FlowAnalytics dailyFlow={dailySeries} breakdown={spendingBreakdown} currency={currency}
                onRecordTransaction={() => openAction("expense")} onSelectDate={setSelectedDay} onViewReport={() => navigate("/analytics")}
                insight={{ title: tr("flow_insight_title", { fr: "Insight Elite", ar: "رؤية مالية", en: "Elite Insight" }), spendingChange: dashboardStats?.expensesTrend ?? 0 }} />
            </ErrorBoundary>
          </section>
        </div>
        <aside className="min-w-0 space-y-6 lg:col-span-4"
          aria-label={tr("aside_label", { fr: "Actions rapides et flux", ar: "الإجراءات السريعة والنشاط", en: "Quick actions and activity" })}>
          <section>
            <BudgetHealthCard monthlySpent={monthlySpent} monthlyBudget={monthlyBudget} alertThreshold={alertThreshold}
              currency={currency} topCategory={topCategory} discreetMode={discreetMode} />
          </section>
          <section id="virement" className="hidden lg:block">
            <QuickTransfer {...quickTransferProps} />
          </section>
          <section id="transactions" className="scroll-mt-28">
            <RecentActivity items={displayedTransactions} currentAccountNumber={wallet?.accountNumber}
              onViewAll={() => navigate("/transactions")} maxItems={5} />
          </section>
        </aside>
      </div>
      {/* Quick action: bottom sheet on mobile, modal on desktop */}
      <BottomSheet isOpen={actionModal.open} onClose={closeAction} title={t(modalTitleKey)}>
        <QuickTransfer {...quickTransferProps} initialMode={actionModal.mode} standalone />
      </BottomSheet>
      {/* Day details on chart point click */}
      <DayDetailsModal isOpen={Boolean(selectedDay)} onClose={() => setSelectedDay(null)} dateStr={selectedDay}
        transactions={displayedTransactions} currentAccountNumber={wallet?.accountNumber}
        onUndoTransaction={async (tx) => {
          try {
            await handleUndo(tx);
            setSelectedDay(null);
          } catch (err) {
            console.error("Failed to undo transaction:", err);
            showToast({ type: "error", message: tr("undo_failed", { fr: "Impossible d'annuler l'opération.", ar: "تعذر إلغاء العملية.", en: "Could not undo the transaction." }) });
          }
        }} />
      {pendingUndoTx && (
        <TransactionUndoToast transaction={pendingUndoTx} durationSeconds={7} onUndo={handleUndo} onDismiss={() => setPendingUndoTx(null)} />
      )}
    </div>
  );
}
