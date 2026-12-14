import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ArrowRight, Download } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { ChartDataPoint, DashboardStatsResponse, DisplayTransaction, TransactionResponse } from "../api/types";
import { Alert, Button, ErrorBoundary, PageHeader, Skeleton } from "../components/ui";
import { TransactionUndoToast } from "../components/ui/TransactionUndoToast";
import { DayDetailsModal } from "../components/DayDetailsModal";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { FlowAnalytics, StatCards, type FlowPoint, type StatItem } from "../features/dashboard";
import { buildCsv } from "../lib/csv";
import { addMoney, subMoney, getCurrencyDecimals } from "../lib/money";
import { getDashboardChart, getDashboardStats, isTransactionInflow } from "../services/analytics.service";
import { getTransactionHistory, undoTransaction } from "../services/transaction.service";

export default function AnalyticsPage() {
  const { wallet, logout, refreshUserData } = useAuth();
  const { t } = useLanguage();
  const tr = useTr();
  const { currency } = usePreferences();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [transactions, setTransactions] = useState<TransactionResponse[]>([]);
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [chart, setChart] = useState<ChartDataPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [undoable, setUndoable] = useState<TransactionResponse | null>(null);

  const load = useCallback(async () => {
    try {
      const [history, monthStats, series] = await Promise.all([getTransactionHistory(), getDashboardStats(), getDashboardChart()]);
      setTransactions(Array.isArray(history) ? history : []);
      setStats(monthStats);
      setChart(Array.isArray(series) ? series : []);
      setFailed(false);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 401 && localStorage.getItem("token") !== "sw-demo-session") {
        logout();
        return;
      }
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [logout]);

  const reload = useCallback(async () => {
    await Promise.all([load(), refreshUserData().catch(() => undefined)]);
  }, [load, refreshUserData]);

  useEffect(() => {
    queueMicrotask(() => void load());
    const onUpdate = () => void reload();
    window.addEventListener("vaultis-tx-updated", onUpdate);
    return () => window.removeEventListener("vaultis-tx-updated", onUpdate);
  }, [load, reload]);

  // When the backend omits the daily fields, the net is derived from the cumulative balance
  const flow = useMemo<(FlowPoint & { inflow: number; outflow: number })[]>(() => {
    const decimals = getCurrencyDecimals(currency);
    return chart.map((p, i) => {
      const balance = Number(p.amount) || 0;
      const net = p.dailyNet ?? (i > 0 ? subMoney(balance, Number(chart[i - 1].amount) || 0, decimals) : 0);
      return { date: p.date || p.label, balance, net, inflow: p.dailyInflow ?? Math.max(0, net), outflow: p.dailyOutflow ?? Math.max(0, -net) };
    });
  }, [chart, currency]);

  const statItems = useMemo<StatItem[]>(() => {
    const trend = (key: "inflow" | "outflow" | "net") => (flow.length >= 2 ? flow.map((p) => p[key]) : [0, 0]);
    return [
      { key: "income", label: t("revenues_month"), value: stats?.totalRevenues ?? 0, delta: stats?.revenuesTrend ?? 0, trend: trend("inflow") },
      { key: "spending", label: t("spending"), value: stats?.totalExpenses ?? 0, delta: stats?.expensesTrend ?? 0, trend: trend("outflow") },
      { key: "savings", label: t("savings"), value: stats?.totalSavings ?? 0, delta: stats?.savingsTrend ?? 0, trend: trend("net") },
    ];
  }, [stats, flow, t]);

  const exportCsv = () => {
    const decimals = getCurrencyDecimals(currency);
    const headers = ["ID", "Date", "Type", "Description", "Category", "Sender", "Recipient", `Amount (${currency})`];
    const rows = transactions.map((tx) => {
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

  const undo = useCallback(async (tx: TransactionResponse) => {
    await undoTransaction(tx.id);
    await reload();
    showToast({ type: "success", message: tr("undo_success", { fr: "Opération annulée.", ar: "تم إلغاء العملية.", en: "Transaction undone." }) });
  }, [reload, showToast, tr]);

  const undoFromDay = async (tx: DisplayTransaction) => {
    try {
      await undo(tx);
      setDay(null);
    } catch {
      showToast({ type: "error", message: tr("undo_failed", { fr: "Impossible d'annuler l'opération.", ar: "تعذر إلغاء العملية.", en: "Could not undo the transaction." }) });
    }
  };

  const dismissUndo = useCallback(() => setUndoable(null), []);

  return (
    <div className="flex min-w-0 flex-col gap-5 text-[var(--text)]">
      <PageHeader
        title={t("nav_analytics")}
        subtitle={tr("analytics_page_subtitle", { fr: "Revenus, dépenses et évolution de votre solde", ar: "المداخيل والمصاريف وتطور رصيدك", en: "Income, expenses and balance trend" })}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={transactions.length === 0}>
              <Download className="h-4 w-4" aria-hidden /> CSV
            </Button>
            <Button variant="outline" size="sm" to="/transactions">
              {t("nav_transactions")} <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
            </Button>
          </>
        }
      />

      {failed && (
        <Alert variant="danger" action={<Button variant="subtle" size="sm" onClick={() => void load()}>{t("retry")}</Button>}>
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
            <FlowAnalytics
              dailyFlow={flow}
              currency={currency}
              insight={{ spendingChange: stats?.expensesTrend ?? 0 }}
              onSelectDate={setDay}
              onViewReport={() => navigate("/transactions")}
              onRecordTransaction={() => navigate("/transfers")}
            />
          </ErrorBoundary>
        </>
      )}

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
