import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { PieChart, SlidersHorizontal, Tags } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { DashboardStatsResponse, TransactionResponse } from "../api/types";
import { Alert, Button, Card, CardHeader, EmptyState, PageHeader, Skeleton } from "../components/ui";
import { ProgressBar } from "../components/ui/primitives";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { resolveCategoryLabel } from "../core/categories";
import { BudgetHealthCard } from "../features/dashboard";
import { formatMoney } from "../lib/format";
import { addMoney, getCurrencyDecimals } from "../lib/money";
import { getDashboardStats, isTransactionInflow } from "../services/analytics.service";
import { getTransactionHistory } from "../services/transaction.service";

export default function BudgetsPage() {
  const { wallet, logout } = useAuth();
  const { t, language } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode, monthlyBudget, alertThreshold, categories } = usePreferences();
  const navigate = useNavigate();

  const [transactions, setTransactions] = useState<TransactionResponse[]>([]);
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [history, monthStats] = await Promise.all([getTransactionHistory(), getDashboardStats()]);
      setTransactions(Array.isArray(history) ? history : []);
      setStats(monthStats);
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

  useEffect(() => {
    queueMicrotask(() => void load());
    const onUpdate = () => void load();
    window.addEventListener("vaultis-tx-updated", onUpdate);
    return () => window.removeEventListener("vaultis-tx-updated", onUpdate);
  }, [load]);

  /** Outflows of the current month, grouped by category, largest first. */
  const breakdown = useMemo(() => {
    const decimals = getCurrencyDecimals(currency);
    const now = new Date();
    const totals = new Map<string, number>();

    for (const tx of transactions) {
      const date = new Date(tx.timestamp);
      if (date.getFullYear() !== now.getFullYear() || date.getMonth() !== now.getMonth()) continue;
      if (isTransactionInflow(tx, wallet?.accountNumber)) continue;
      // "REVENUS" is an income tag; on an outflow it only means "uncategorised"
      const id = !tx.category || tx.category === "REVENUS" ? "AUTRE" : tx.category;
      totals.set(id, addMoney(totals.get(id) ?? 0, Math.abs(Number(tx.amount) || 0), decimals));
    }

    return Array.from(totals, ([id, amount]) => ({
      id,
      amount,
      label: resolveCategoryLabel(id, categories, t, language),
      color: categories.find((c) => c.id === id)?.color ?? "#64748b",
      share: monthlyBudget > 0 ? Math.round((amount / monthlyBudget) * 100) : 0,
    }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [transactions, wallet?.accountNumber, currency, categories, t, language, monthlyBudget]);

  const spent = stats?.totalExpenses ?? 0;
  const top = breakdown[0];

  return (
    <div className="flex min-w-0 flex-col gap-5 text-[var(--text)]">
      <PageHeader
        title={tr("budgets_page_title", { fr: "Budgets & Enveloppes", en: "Budgets & Envelopes", ar: "الميزانيات والأغلفة" })}
        subtitle={tr("budgets_page_subtitle", { fr: "Suivi des dépenses du mois en cours", ar: "متابعة مصاريف الشهر الحالي", en: "Track this month's spending" })}
        actions={
          <>
            <Button variant="outline" size="sm" to="/settings?tab=general">
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              {tr("budgets_edit_budget", { fr: "Budget", ar: "الميزانية", en: "Budget" })}
            </Button>
            <Button variant="outline" size="sm" to="/settings?tab=categories">
              <Tags className="h-4 w-4" aria-hidden />
              {tr("settings_tab_categories", { fr: "Catégories", ar: "التصنيفات", en: "Categories" })}
            </Button>
          </>
        }
      />

      <Alert variant="info" title={tr("budgets_local_title", { fr: "Budget configuré sur cet appareil", ar: "الميزانية محفوظة على هذا الجهاز", en: "Budget stored on this device" })}>
        {tr("budgets_local_body", {
          fr: "Votre budget mensuel et vos catégories sont enregistrés localement. La synchronisation multi-enveloppes arrivera dans une prochaine version.",
          ar: "ميزانيتك الشهرية وتصنيفاتك محفوظة محلياً. ستتوفر مزامنة الأغلفة المتعددة في إصدار قادم.",
          en: "Your monthly budget and categories are saved locally. Multi-envelope sync is coming in a future release.",
        })}
      </Alert>

      {failed && (
        <Alert variant="danger" action={<Button variant="subtle" size="sm" onClick={() => void load()}>{t("retry")}</Button>}>
          {tr("budgets_load_error", { fr: "Impossible de charger vos dépenses.", ar: "تعذر تحميل مصاريفك.", en: "Could not load your spending." })}
        </Alert>
      )}

      {loading ? (
        <div className="grid gap-6 lg:grid-cols-12" role="status" aria-label={t("loading")}>
          <Skeleton className="h-80 rounded-2xl lg:col-span-5" />
          <Skeleton className="h-80 rounded-2xl lg:col-span-7" />
        </div>
      ) : failed && !stats ? null : (
        <div className="grid min-w-0 items-start gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-5">
            <BudgetHealthCard
              monthlySpent={spent}
              monthlyBudget={monthlyBudget}
              alertThreshold={alertThreshold}
              currency={currency}
              discreetMode={discreetMode}
              topCategory={top ? { label: top.label, amount: top.amount, share: spent > 0 ? Math.round((top.amount / spent) * 100) : 0 } : null}
              onManageBudget={() => navigate("/settings?tab=general")}
            />
          </div>

          <div className="min-w-0 lg:col-span-7">
            <Card>
              <CardHeader
                title={tr("budgets_breakdown", { fr: "Dépenses par catégorie", ar: "المصاريف حسب التصنيف", en: "Spending by category" })}
                description={tr("budgets_breakdown_hint", { fr: "Part du budget mensuel utilisée ce mois-ci", ar: "الحصة المستعملة من الميزانية هذا الشهر", en: "Share of the monthly budget used this month" })}
                icon={PieChart}
              />
              {breakdown.length === 0 ? (
                <EmptyState
                  icon={PieChart}
                  title={tr("budgets_empty", { fr: "Aucune dépense ce mois-ci", ar: "لا توجد مصاريف هذا الشهر", en: "No spending this month" })}
                  action={<Button size="sm" to="/transactions">{t("nav_transactions")}</Button>}
                />
              ) : (
                <ul className="mt-5 space-y-4">
                  {breakdown.map((c) => (
                    <li key={c.id}>
                      <div className="flex min-w-0 items-center gap-2 text-sm">
                        <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: c.color }} aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-start font-medium" dir="auto">{c.label}</span>
                        <span className="tabular shrink-0 font-semibold" dir="ltr">{discreetMode ? "••••" : formatMoney(c.amount, currency)}</span>
                        <span className="tabular w-12 shrink-0 text-end text-xs text-[var(--muted)]" dir="ltr">{c.share} %</span>
                      </div>
                      <ProgressBar className="mt-1.5" value={c.share} label={c.label} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
