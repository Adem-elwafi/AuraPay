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
import { isDemoSession } from "../components/appEvents";
import { isTransactionInflow } from "../core/repository";
import {
  useDashboardAnalyticsQuery,
  useTransactionHistoryQuery,
  useUndoTransactionMutation,
} from "../core/query";
import { useUiStore, type QuickActionMode } from "../core/store";
import type { DisplayTransaction, TransactionResponse } from "../api/types";
import { db, getCurrentOwnerId, type LocalTransaction } from "../lib/db";
import { addMoney, getCurrencyDecimals, subMoney } from "../lib/money";
import { extractQuickContacts, resolveCategoryLabel } from "../core/categories";
import { BalancePanel, BudgetHealthCard, FlowAnalytics, QuickTransfer, RecentActivity, StatCards } from "../features/dashboard";
import OnboardingWizard from "../features/onboarding/OnboardingWizard";

/** A local entry is considered already applied server-side if a matching server transaction exists close in time. */
const DEDUPE_WINDOW_MS = 10 * 60 * 1000;
const toTime = (timestamp: string) => new Date(timestamp).getTime() || 0;
const isDemoToken = () => localStorage.getItem("token") === "sw-demo-session";
const PILL = "flex min-w-0 items-center justify-center gap-2 rounded-lg border py-2.5 px-2.5 sm:px-4 text-xs font-semibold transition cursor-pointer";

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
  const [analyticsDismissed, setAnalyticsDismissed] = useState(false);
  const [pendingUndoTx, setPendingUndoTx] = useState<TransactionResponse | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const hasOnboardingParam = useMemo(
    () => new URLSearchParams(location.search).get("onboarding") === "1",
    [location.search]
  );
  const [prevOnboardingParam, setPrevOnboardingParam] = useState(hasOnboardingParam);
  if (hasOnboardingParam !== prevOnboardingParam) {
    setPrevOnboardingParam(hasOnboardingParam);
    if (hasOnboardingParam) {
      setOnboardingDismissed(false);
    }
  }
  const quickActionOpen = useUiStore((s) => s.quickActionOpen);
  const quickActionMode = useUiStore((s) => s.quickActionMode);
  const openQuickAction = useUiStore((s) => s.openQuickAction);
  const closeQuickAction = useUiStore((s) => s.closeQuickAction);
  const setQuickActionMode = useUiStore((s) => s.setQuickActionMode);

  const historyQuery = useTransactionHistoryQuery();
  const analyticsQuery = useDashboardAnalyticsQuery();
  const undoMutation = useUndoTransactionMutation();

  const transactions = useMemo(
    () => (Array.isArray(historyQuery.data) ? historyQuery.data : []),
    [historyQuery.data]
  );
  const dashboardStats = analyticsQuery.data?.stats ?? null;
  const rawChart = analyticsQuery.data?.chart;
  const chartData = useMemo(
    () => (Array.isArray(rawChart) ? rawChart : []),
    [rawChart]
  );
  const txLoading = historyQuery.isPending;
  const analyticsLoading = analyticsQuery.isPending;
  const analyticsFailed = analyticsQuery.isError && !isDemoToken() && !analyticsDismissed;
  const onboardingOpen =
    !onboardingDismissed &&
    (hasOnboardingParam ||
      (!isDemoSession() &&
        localStorage.getItem("sw_onboarding_done") !== "true" &&
        !txLoading &&
        transactions.length === 0));

  const handleCloseOnboarding = useCallback(() => {
    setOnboardingDismissed(true);
    const params = new URLSearchParams(location.search);
    if (params.has("onboarding")) {
      params.delete("onboarding");
      const nextSearch = params.toString();
      navigate(
        { pathname: location.pathname, search: nextSearch ? `?${nextSearch}` : "" },
        { replace: true }
      );
    }
  }, [location.pathname, location.search, navigate]);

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

  // Quick action requested from another page through router state: open it once, then clear it
  useEffect(() => {
    const stateMode = (location.state as { quickAction?: QuickActionMode } | null)?.quickAction;
    if (!stateMode) return;
    openQuickAction(stateMode);
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [location.state, location.pathname, location.search, openQuickAction, navigate]);

  // Redirect to login if any query rejects with 401 outside demo mode
  useEffect(() => {
    if (isDemoToken()) return;
    const is401 = (err: unknown) => axios.isAxiosError(err) && err.response?.status === 401;
    if (is401(historyQuery.error) || is401(analyticsQuery.error)) {
      logout();
    }
  }, [historyQuery.error, analyticsQuery.error, logout]);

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

  const refreshAll = useCallback(() => {
    setAnalyticsDismissed(false);
    void Promise.all([historyQuery.refetch(), analyticsQuery.refetch()]);
    void refreshUserData().catch(() => undefined);
  }, [historyQuery, analyticsQuery, refreshUserData]);

  const handleTransactionSuccess = useCallback((tx?: TransactionResponse) => {
    void refreshUserData().catch(() => undefined);
    if (tx?.id) setPendingUndoTx(tx);
    if (quickActionOpen) setTimeout(() => closeQuickAction(), 900);
  }, [refreshUserData, quickActionOpen, closeQuickAction]);

  const handleUndo = useCallback(async (tx: TransactionResponse) => {
    await undoMutation.mutateAsync(tx.id);
    await refreshUserData().catch(() => undefined);
    showToast({ type: "success", message: tr("undo_success", { fr: "Opération annulée.", ar: "تم إلغاء العملية.", en: "Transaction undone." }) });
  }, [undoMutation, refreshUserData, showToast, tr]);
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
      <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 text-[var(--accent-light)]">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-[var(--accent-20)] border-t-[var(--accent)]" />
                <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[var(--muted)]">
          {tr("dashboard_init", { fr: "Initialisation de votre espace Elite...", ar: "جارٍ تجهيز مساحتك...", en: "Setting up your Elite space..." })}
        </p>
      </div>
    );
  }
  const monthlySpent = dashboardStats?.totalExpenses ?? 0;
  const quickTransferProps = { balance: wallet?.balance, contacts: quickContacts, onTransferSuccess: handleTransactionSuccess };
  const modalTitleKey = quickActionMode === "deposit" ? "confirm_deposit" : quickActionMode === "expense" ? "confirm_expense" : "confirm_transfer";
  const pills = [
    { mode: "expense" as const, Icon: Minus, label: tr("pill_expense", { fr: "Saisir Dépense", ar: "إضافة مصروف", en: "Add Expense" }),
      tone: "border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)]" },
    { mode: "deposit" as const, Icon: Plus, label: tr("pill_income", { fr: "Saisir Entrée", ar: "إضافة دخل", en: "Add Income" }),
      tone: "border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)]" },
  ];
  return (
    <div className="relative text-[var(--text)]">
      {isDemoSession() && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg border border-[var(--line)] bg-[var(--warning-soft)] px-3.5 py-2 text-xs text-[var(--warning)]"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-semibold">{t("demo_banner_title")}</span>
            <span className="text-[var(--muted)]" aria-hidden>·</span>
            <span className="text-[var(--text-secondary)]">{t("demo_banner_subtitle")}</span>
          </div>
          <Link
            to="/settings"
            className="shrink-0 font-semibold text-[var(--warning)] underline underline-offset-2 hover:opacity-80"
          >
            {t("nav_settings")}
          </Link>
        </div>
      )}
      {analyticsFailed && (
        <Alert
          variant="danger"
          className="mb-5"
          onDismiss={() => setAnalyticsDismissed(true)}
          action={<Button variant="subtle" size="sm" onClick={refreshAll}>{t("retry")}</Button>}
        >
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
          <Button variant="outline" onClick={() => openQuickAction("deposit")}><ArrowDownLeft className="h-4 w-4" aria-hidden /> {t("deposit")}</Button>
          <Button onClick={() => openQuickAction("p2p")}><Send className="h-4 w-4" aria-hidden /> {t("mode_p2p")}</Button>
        </div>
      </div>
      {/* Mobile action pills */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:hidden">
        {pills.map(({ mode, Icon, label, tone }) => (
          <button key={mode} type="button" onClick={() => openQuickAction(mode)} className={`${PILL} ${tone}`}>
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">{label}</span>
          </button>
        ))}
      </div>
      <div className="mt-6 sm:mt-8 grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          <section id="cards" className="scroll-mt-28">
            <BalancePanel wallet={wallet} holder={firstName} monthlyLimit={monthlyBudget} monthlySpent={monthlySpent}
              onDepositClick={() => openQuickAction("deposit")} onWithdrawClick={() => openQuickAction("expense")}
              onSettingsClick={() => navigate("/cards")} />
          </section>
          <section><StatCards stats={statItems} /></section>
          <section id="analytics" className="scroll-mt-28">
            <ErrorBoundary>
              <FlowAnalytics dailyFlow={dailySeries} breakdown={spendingBreakdown} currency={currency}
                onRecordTransaction={() => openQuickAction("expense")} onSelectDate={setSelectedDay} onViewReport={() => navigate("/analytics")}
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
      <BottomSheet isOpen={quickActionOpen} onClose={closeQuickAction} title={t(modalTitleKey)}>
        <QuickTransfer {...quickTransferProps} initialMode={quickActionMode} onModeChange={setQuickActionMode} standalone />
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
      <OnboardingWizard isOpen={onboardingOpen} onClose={handleCloseOnboarding} />
    </div>
  );
}
