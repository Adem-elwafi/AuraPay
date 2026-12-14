import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ArrowRight, Calendar, Download, FileText, FileUp } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { DisplayTransaction, TransactionResponse } from "../api/types";
import { Alert, Button, ErrorBoundary, PageHeader, Skeleton } from "../components/ui";
import { TransactionUndoToast } from "../components/ui/TransactionUndoToast";
import { DayDetailsModal } from "../components/DayDetailsModal";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { resolveCategoryLabel } from "../core/categories";
import { useDashboardAnalyticsQuery, useTransactionHistoryQuery, useUndoTransactionMutation } from "../core/query";
import { isTransactionInflow } from "../core/repository";
import { CategorizationRulesPanel } from "../features/analytics/CategorizationRulesPanel";
import { IncomeExpenseChart } from "../features/analytics/IncomeExpenseChart";
import { StatementImportModal } from "../features/analytics/StatementImportModal";
import { FlowAnalytics, StatCards, type FlowPoint, type SpendingCategory, type StatItem } from "../features/dashboard";
import { cn } from "../lib/cn";
import { buildCsv } from "../lib/csv";
import { addMoney, subMoney, getCurrencyDecimals } from "../lib/money";
import { downloadStatementReport } from "../lib/pdfStatement";

type DateRangePreset = "MTD" | "QTD" | "YTD" | "12M" | "CUSTOM";

const RANGE_PRESETS: DateRangePreset[] = ["MTD", "QTD", "YTD", "12M", "CUSTOM"];

function toLocalYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseLocalDate(ymd: string, endOfDay: boolean): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return endOfDay
    ? new Date(year, month, day, 23, 59, 59, 999)
    : new Date(year, month, day, 0, 0, 0, 0);
}

function calcTrendPct(current: number, previous: number): number {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export default function AnalyticsPage() {
  const { user, wallet, logout, refreshUserData } = useAuth();
  const { t, language } = useLanguage();
  const tr = useTr();
  const { currency, categories, discreetMode } = usePreferences();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [day, setDay] = useState<string | null>(null);
  const [undoable, setUndoable] = useState<TransactionResponse | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const [rangePreset, setRangePreset] = useState<DateRangePreset>("12M");
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return toLocalYmd(d);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => toLocalYmd(new Date()));

  const historyQuery = useTransactionHistoryQuery();
  const analyticsQuery = useDashboardAnalyticsQuery();
  const { mutateAsync: undoMutateAsync } = useUndoTransactionMutation();

  const isUnauthorized =
    (axios.isAxiosError(historyQuery.error) && historyQuery.error.response?.status === 401) ||
    (axios.isAxiosError(analyticsQuery.error) && analyticsQuery.error.response?.status === 401);

  useEffect(() => {
    if (isUnauthorized && localStorage.getItem("token") !== "sw-demo-session") {
      logout();
    }
  }, [isUnauthorized, logout]);

  const transactions = useMemo(() => (Array.isArray(historyQuery.data) ? historyQuery.data : []), [historyQuery.data]);
  const stats = analyticsQuery.data?.stats ?? null;
  const chart = useMemo(
    () => (Array.isArray(analyticsQuery.data?.chart) ? analyticsQuery.data.chart : []),
    [analyticsQuery.data]
  );
  const loading = (historyQuery.isPending && !historyQuery.data) || (analyticsQuery.isPending && !analyticsQuery.data);
  const failed = historyQuery.isError || analyticsQuery.isError;

  const refetchAll = useCallback(() => {
    void Promise.all([historyQuery.refetch(), analyticsQuery.refetch()]);
  }, [historyQuery, analyticsQuery]);

  const { rangeStart, rangeEnd, prevStart, prevEnd, periodLabel } = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    const todayEnd = new Date(y, m, d, 23, 59, 59, 999);

    if (rangePreset === "MTD") {
      const start = new Date(y, m, 1, 0, 0, 0, 0);
      return {
        rangeStart: start,
        rangeEnd: todayEnd,
        prevStart: new Date(y, m - 1, 1, 0, 0, 0, 0),
        prevEnd: new Date(y, m, 0, 23, 59, 59, 999),
        periodLabel: `MTD (${toLocalYmd(start)} – ${toLocalYmd(todayEnd)})`,
      };
    }

    if (rangePreset === "QTD") {
      const qMonth = Math.floor(m / 3) * 3;
      const start = new Date(y, qMonth, 1, 0, 0, 0, 0);
      return {
        rangeStart: start,
        rangeEnd: todayEnd,
        prevStart: new Date(y, qMonth - 3, 1, 0, 0, 0, 0),
        prevEnd: new Date(y, qMonth, 0, 23, 59, 59, 999),
        periodLabel: `QTD (${toLocalYmd(start)} – ${toLocalYmd(todayEnd)})`,
      };
    }

    if (rangePreset === "YTD") {
      const start = new Date(y, 0, 1, 0, 0, 0, 0);
      return {
        rangeStart: start,
        rangeEnd: todayEnd,
        prevStart: new Date(y - 1, 0, 1, 0, 0, 0, 0),
        prevEnd: new Date(y - 1, 11, 31, 23, 59, 59, 999),
        periodLabel: `YTD (${toLocalYmd(start)} – ${toLocalYmd(todayEnd)})`,
      };
    }

    if (rangePreset === "CUSTOM") {
      const parsedStart = parseLocalDate(customStart, false) ?? new Date(y, m, d - 29, 0, 0, 0, 0);
      const parsedEnd = parseLocalDate(customEnd, true) ?? todayEnd;
      const start = parsedStart.getTime() <= parsedEnd.getTime() ? parsedStart : parsedEnd;
      const end = parsedStart.getTime() <= parsedEnd.getTime() ? parsedEnd : parsedStart;
      const spanMs = Math.max(86_400_000, end.getTime() - start.getTime() + 1);
      const pEnd = new Date(start.getTime() - 1);
      const pStart = new Date(start.getTime() - spanMs);
      return {
        rangeStart: start,
        rangeEnd: end,
        prevStart: pStart,
        prevEnd: pEnd,
        periodLabel: `${toLocalYmd(start)} – ${toLocalYmd(end)}`,
      };
    }

    // 12M default
    const start = new Date(y, m - 11, 1, 0, 0, 0, 0);
    return {
      rangeStart: start,
      rangeEnd: todayEnd,
      prevStart: new Date(y, m - 23, 1, 0, 0, 0, 0),
      prevEnd: new Date(y, m - 11, 0, 23, 59, 59, 999),
      periodLabel: `12M (${toLocalYmd(start)} – ${toLocalYmd(todayEnd)})`,
    };
  }, [rangePreset, customStart, customEnd]);

  const filteredTransactions = useMemo(() => {
    const startMs = rangeStart.getTime();
    const endMs = rangeEnd.getTime();
    return transactions.filter((tx) => {
      const ms = new Date(tx.timestamp).getTime();
      return Number.isFinite(ms) && ms >= startMs && ms <= endMs;
    });
  }, [transactions, rangeStart, rangeEnd]);

  const accountNumber = wallet?.accountNumber;
  const walletBalance = wallet?.balance;

  const periodTotals = useMemo(() => {
    const decimals = getCurrencyDecimals(currency);
    const startMs = rangeStart.getTime();
    const endMs = rangeEnd.getTime();
    const prevStartMs = prevStart.getTime();
    const prevEndMs = prevEnd.getTime();

    let income = 0;
    let expenses = 0;
    let prevIncome = 0;
    let prevExpenses = 0;
    let netAfterEnd = 0;

    for (const tx of transactions) {
      const ms = new Date(tx.timestamp).getTime();
      if (!Number.isFinite(ms)) continue;
      const amt = Math.abs(Number(tx.amount) || 0);
      if (amt === 0) continue;
      const inflow = isTransactionInflow(tx, accountNumber);

      if (ms >= startMs && ms <= endMs) {
        if (inflow) income = addMoney(income, amt, decimals);
        else expenses = addMoney(expenses, amt, decimals);
      } else if (ms >= prevStartMs && ms <= prevEndMs) {
        if (inflow) prevIncome = addMoney(prevIncome, amt, decimals);
        else prevExpenses = addMoney(prevExpenses, amt, decimals);
      }

      if (ms > endMs) {
        netAfterEnd = inflow ? addMoney(netAfterEnd, amt, decimals) : subMoney(netAfterEnd, amt, decimals);
      }
    }

    const savings = Math.max(0, subMoney(income, expenses, decimals));
    const prevSavings = Math.max(0, subMoney(prevIncome, prevExpenses, decimals));

    const closingBalance =
      walletBalance !== undefined ? subMoney(walletBalance, netAfterEnd, decimals) : subMoney(income, expenses, decimals);
    const periodNet = subMoney(income, expenses, decimals);
    const openingBalance = subMoney(closingBalance, periodNet, decimals);

    return {
      income,
      expenses,
      savings,
      revenuesTrend: calcTrendPct(income, prevIncome),
      expensesTrend: calcTrendPct(expenses, prevExpenses),
      savingsTrend: calcTrendPct(savings, prevSavings),
      openingBalance,
      closingBalance,
    };
  }, [transactions, accountNumber, walletBalance, currency, rangeStart, rangeEnd, prevStart, prevEnd]);

  // Daily flow derived dynamically from filtered transactions (with fallback to precomputed chart if history is empty)
  const flow = useMemo<(FlowPoint & { inflow: number; outflow: number })[]>(() => {
    const decimals = getCurrencyDecimals(currency);
    const startMs = rangeStart.getTime();
    const endMs = rangeEnd.getTime();

    if (transactions.length === 0 && chart.length > 0) {
      return chart
        .filter((p) => {
          if (!p.date) return true;
          const ms = new Date(p.date).getTime();
          return !Number.isFinite(ms) || (ms >= startMs && ms <= endMs);
        })
        .map((p, i, arr) => {
          const balance = Number(p.amount) || 0;
          const net = p.dailyNet ?? (i > 0 ? subMoney(balance, Number(arr[i - 1].amount) || 0, decimals) : 0);
          return {
            date: p.date || p.label,
            balance,
            net,
            inflow: p.dailyInflow ?? Math.max(0, net),
            outflow: p.dailyOutflow ?? Math.max(0, -net),
          };
        });
    }

    if (transactions.length === 0) return [];

    // Cap window to 366 days so large custom ranges remain crisp
    const maxDays = 366;
    const msPerDay = 86_400_000;
    const rawDays = Math.max(1, Math.round((endMs - startMs) / msPerDay));
    const windowDays = Math.min(maxDays, rawDays);
    const windowStart = new Date(
      rangeEnd.getFullYear(),
      rangeEnd.getMonth(),
      rangeEnd.getDate() - (windowDays - 1),
      0,
      0,
      0,
      0
    );
    const windowStartMs = windowStart.getTime();

    const buckets = new Map<string, { inflow: number; outflow: number }>();
    for (let i = 0; i < windowDays; i += 1) {
      const dayDate = new Date(windowStart.getFullYear(), windowStart.getMonth(), windowStart.getDate() + i);
      buckets.set(toLocalYmd(dayDate), { inflow: 0, outflow: 0 });
    }

    let opening = 0;
    for (const tx of transactions) {
      const d = new Date(tx.timestamp);
      const ms = d.getTime();
      if (!Number.isFinite(ms)) continue;
      const amt = Math.abs(Number(tx.amount) || 0);
      if (amt === 0) continue;
      const inflow = isTransactionInflow(tx, wallet?.accountNumber);

      if (ms < windowStartMs) {
        opening = inflow ? addMoney(opening, amt, decimals) : subMoney(opening, amt, decimals);
      } else if (ms <= endMs) {
        const key = toLocalYmd(d);
        const bucket = buckets.get(key);
        if (bucket) {
          if (inflow) bucket.inflow = addMoney(bucket.inflow, amt, decimals);
          else bucket.outflow = addMoney(bucket.outflow, amt, decimals);
        }
      }
    }

    let running = opening;
    const points: (FlowPoint & { inflow: number; outflow: number })[] = [];
    for (const [dateKey, bucket] of buckets) {
      const net = subMoney(bucket.inflow, bucket.outflow, decimals);
      running = addMoney(running, net, decimals);
      points.push({
        date: dateKey,
        balance: running,
        net,
        inflow: bucket.inflow,
        outflow: bucket.outflow,
      });
    }
    return points;
  }, [transactions, chart, wallet?.accountNumber, currency, rangeStart, rangeEnd]);

  const spendingBreakdown = useMemo<SpendingCategory[]>(() => {
    const decimals = getCurrencyDecimals(currency);
    const outflows = filteredTransactions.filter((tx) => !isTransactionInflow(tx, wallet?.accountNumber));
    const totals = new Map<string, number>();
    let total = 0;

    for (const tx of outflows) {
      const amt = Math.abs(Number(tx.amount) || 0);
      // "REVENUS" is an income tag; on an outflow it only means "uncategorised"
      const id = !tx.category || tx.category === "REVENUS" ? "AUTRE" : tx.category;
      const label = resolveCategoryLabel(id, categories, t, language);
      totals.set(label, addMoney(totals.get(label) ?? 0, amt, decimals));
      total = addMoney(total, amt, decimals);
    }

    return Array.from(totals, ([label, amount]) => ({
      label,
      amount,
      share: total > 0 ? Math.round((amount / total) * 100) : 0,
    }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .map(({ label, share }) => ({ label, share }));
  }, [filteredTransactions, wallet?.accountNumber, currency, categories, t, language]);

  const statItems = useMemo<StatItem[]>(() => {
    const trend = (key: "inflow" | "outflow" | "net") => (flow.length >= 2 ? flow.map((p) => p[key]) : [0, 0]);
    const useServerFallback = transactions.length === 0 && stats !== null;
    const incomeLabel =
      rangePreset === "MTD"
        ? t("revenues_month")
        : tr("analytics_income_label", { fr: "Revenus", ar: "المداخيل", en: "Income" });

    return [
      {
        key: "income",
        label: incomeLabel,
        value: useServerFallback ? stats.totalRevenues : periodTotals.income,
        delta: useServerFallback ? stats.revenuesTrend : periodTotals.revenuesTrend,
        trend: trend("inflow"),
      },
      {
        key: "spending",
        label: t("spending"),
        value: useServerFallback ? stats.totalExpenses : periodTotals.expenses,
        delta: useServerFallback ? stats.expensesTrend : periodTotals.expensesTrend,
        trend: trend("outflow"),
      },
      {
        key: "savings",
        label: t("savings"),
        value: useServerFallback ? stats.totalSavings : periodTotals.savings,
        delta: useServerFallback ? stats.savingsTrend : periodTotals.savingsTrend,
        trend: trend("net"),
      },
    ];
  }, [transactions.length, stats, periodTotals, flow, rangePreset, t, tr]);

  const exportCsv = () => {
    const decimals = getCurrencyDecimals(currency);
    const headers = ["ID", "Date", "Type", "Description", "Category", "Sender", "Recipient", `Amount (${currency})`];
    const rows = filteredTransactions.map((tx) => {
      const incoming = isTransactionInflow(tx, wallet?.accountNumber);
      const amount = Math.abs(Number(tx.amount) || 0);
      return [
        tx.id, tx.timestamp, incoming ? "CREDIT" : "DEBIT", tx.description || "", tx.category || "",
        tx.senderAccountNumber || "", tx.recipientAccountNumber || "",
        incoming ? addMoney(0, amount, decimals) : subMoney(0, amount, decimals),
      ];
    });
    // The BOM lets spreadsheet software read Arabic and accented text as UTF-8
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), buildCsv(headers, rows)], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `releve_smartwallet_${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const handleDownloadPdfStatement = () => {
    const locale = language === "ar" ? "ar-TN" : language === "en" ? "en-US" : "fr-TN";
    downloadStatementReport({
      holderName: user?.fullName || user?.username || "Client Vaultis",
      accountNumber: wallet?.accountNumber || "SW-0000",
      currency,
      periodLabel,
      openingBalance: periodTotals.openingBalance,
      closingBalance: periodTotals.closingBalance,
      totalInflow: periodTotals.income,
      totalOutflow: periodTotals.expenses,
      transactions: filteredTransactions,
      locale,
    });
    showToast({
      type: "success",
      message: tr("pdf_statement_ready", {
        fr: "Relevé bancaire téléchargé (prêt pour impression PDF).",
        ar: "تم تنزيل كشف الحساب البنكي (جاهز للطباعة PDF).",
        en: "Bank statement downloaded (print-ready PDF).",
      }),
    });
  };

  const undo = useCallback(async (tx: TransactionResponse) => {
    await undoMutateAsync(tx.id);
    await refreshUserData().catch(() => undefined);
    showToast({ type: "success", message: tr("undo_success", { fr: "Opération annulée.", ar: "تم إلغاء العملية.", en: "Transaction undone." }) });
  }, [undoMutateAsync, refreshUserData, showToast, tr]);

  const undoFromDay = async (tx: DisplayTransaction) => {
    try {
      await undo(tx);
      setDay(null);
    } catch {
      showToast({ type: "error", message: tr("undo_failed", { fr: "Impossible d'annuler l'opération.", ar: "تعذر إلغاء العملية.", en: "Could not undo the transaction." }) });
    }
  };

  const dismissUndo = useCallback(() => setUndoable(null), []);

  const rangeLabels: Record<DateRangePreset, string> = {
    MTD: "MTD",
    QTD: "QTD",
    YTD: "YTD",
    "12M": "12M",
    CUSTOM: tr("analytics_range_custom", { fr: "Personnalisé", ar: "مخصص", en: "Custom" }),
  };

  return (
    <div className="flex min-w-0 flex-col gap-5 text-[var(--text)]">
      <PageHeader
        title={t("nav_analytics")}
        subtitle={tr("analytics_page_subtitle", { fr: "Revenus, dépenses et évolution de votre solde", ar: "المداخيل والمصاريف وتطور رصيدك", en: "Income, expenses and balance trend" })}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              data-testid="analytics-import-btn"
              onClick={() => setImportOpen(true)}
            >
              <FileUp className="h-4 w-4" aria-hidden />
              {tr("analytics_import_btn", { fr: "Importer CSV / OFX", ar: "استيراد CSV / OFX", en: "Import CSV / OFX" })}
            </Button>
            <Button
              variant="outline"
              size="sm"
              data-testid="analytics-pdf-btn"
              onClick={handleDownloadPdfStatement}
            >
              <FileText className="h-4 w-4" aria-hidden />
              {tr("analytics_pdf_btn", { fr: "PDF Relevé bancaire", ar: "كشف حساب PDF", en: "PDF Statement" })}
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={filteredTransactions.length === 0}>
              <Download className="h-4 w-4" aria-hidden /> CSV
            </Button>
            <Button variant="outline" size="sm" to="/transactions">
              {t("nav_transactions")} <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
            </Button>
          </>
        }
      />

      {/* Date range selector pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
        <div
          role="group"
          aria-label={tr("analytics_date_range", { fr: "Période d'analyse", ar: "فترة التحليل", en: "Analysis period" })}
          className="flex flex-wrap items-center gap-1.5"
        >
          {RANGE_PRESETS.map((preset) => {
            const active = rangePreset === preset;
            return (
              <button
                key={preset}
                type="button"
                data-testid={`analytics-range-${preset}`}
                aria-pressed={active}
                onClick={() => setRangePreset(preset)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer",
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                    : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--text)]"
                )}
              >
                {rangeLabels[preset]}
              </button>
            );
          })}
        </div>

        {rangePreset === "CUSTOM" ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
              <Calendar className="h-3.5 w-3.5" aria-hidden />
              <span className="sr-only">{t("from_date")}</span>
              <input
                type="date"
                aria-label={t("from_date")}
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <span className="text-xs text-[var(--muted)]">–</span>
            <label className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
              <span className="sr-only">{t("to_date")}</span>
              <input
                type="date"
                aria-label={t("to_date")}
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>
        ) : (
          <span className="tabular text-xs font-medium text-[var(--muted)]">{periodLabel}</span>
        )}
      </div>

      {failed && (
        <Alert variant="danger" action={<Button variant="subtle" size="sm" onClick={refetchAll}>{t("retry")}</Button>}>
          {tr("analytics_load_failed", { fr: "Impossible de charger les analyses financières.", ar: "تعذر تحميل التحليلات المالية.", en: "Could not load your financial analytics." })}
        </Alert>
      )}

      {loading ? (
        <div className="space-y-5" role="status" aria-label={t("loading")}>
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      ) : failed && !stats ? null : (
        <>
          <StatCards stats={statItems} />
          <ErrorBoundary>
            <IncomeExpenseChart
              transactions={filteredTransactions}
              currentAccountNumber={wallet?.accountNumber}
              currency={currency}
              dateRange={{ start: rangeStart, end: rangeEnd }}
              discreetMode={discreetMode}
            />
          </ErrorBoundary>
          <ErrorBoundary>
            <FlowAnalytics
              dailyFlow={flow}
              breakdown={spendingBreakdown}
              currency={currency}
              insight={{
                spendingChange:
                  transactions.length === 0 && stats ? stats.expensesTrend : periodTotals.expensesTrend,
              }}
              onSelectDate={setDay}
              onViewReport={() => navigate("/transactions")}
              onRecordTransaction={() => navigate("/transfers")}
            />
          </ErrorBoundary>
          <ErrorBoundary>
            <CategorizationRulesPanel />
          </ErrorBoundary>
        </>
      )}

      <StatementImportModal isOpen={importOpen} onClose={() => setImportOpen(false)} />

      <DayDetailsModal
        isOpen={day !== null}
        onClose={() => setDay(null)}
        dateStr={day}
        transactions={transactions}
        currentAccountNumber={wallet?.accountNumber}
        onUndoTransaction={undoFromDay}
      />

      {undoable && <TransactionUndoToast key={undoable.id} transaction={undoable} onUndo={undo} onDismiss={dismissUndo} />}
    </div>
  );
}
