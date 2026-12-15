import { useCallback, useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import axios from "axios";
import { ChevronLeft, ChevronRight, PieChart, Plus, SlidersHorizontal, Tags, Wallet } from "lucide-react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import type { CategoryBudget, DisplayTransaction } from "../api/types";
import { Alert, Button, Card, CardHeader, EmptyState, PageHeader, Skeleton, TextField } from "../components/ui";
import { ProgressBar } from "../components/ui/primitives";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences, type TunisianCategory } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { resolveCategoryLabel } from "../core/categories";
import {
  useCategoryBudgetsQuery,
  useDashboardAnalyticsQuery,
  useDeleteBudgetMutation,
  useTransactionHistoryQuery,
} from "../core/query";
import { isTransactionInflow } from "../core/repository";
import { createBudgetLimitSchema, translateValidation, type BudgetLimitValues } from "../core/validation";
import { CategoryEnvelopeCard } from "../features/budgets/CategoryEnvelopeCard";
import { EnvelopeEditorModal } from "../features/budgets/EnvelopeEditorModal";
import { BudgetHealthCard } from "../features/dashboard";
import { formatMoney } from "../lib/format";
import type { Language } from "../lib/i18n";
import { addMoney, getCurrencyDecimals, parseLocalizedAmount } from "../lib/money";

const FALLBACK_CATEGORY_COLORS: Record<string, string> = {
  ALIMENTATION: "var(--positive)",
  CAFE: "var(--warning)",
  LOGEMENT: "var(--info)",
  FACTURES: "var(--accent)",
  TRANSPORT: "var(--accent-light)",
  SANTE: "var(--negative)",
  LOISIRS: "var(--info)",
  SHOPPING: "var(--warning)",
  AUTRE: "var(--muted)",
};

function toMonthYear(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function parseMonthYear(monthYear: string): { year: number; monthIndex: number } {
  const [yStr, mStr] = monthYear.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  if (Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12) {
    return { year, monthIndex: month - 1 };
  }
  const now = new Date();
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
}

function shiftMonthYear(monthYear: string, delta: number): string {
  const { year, monthIndex } = parseMonthYear(monthYear);
  return toMonthYear(new Date(year, monthIndex + delta, 1));
}

function formatMonthLabel(monthYear: string, language: Language): string {
  const { year, monthIndex } = parseMonthYear(monthYear);
  const locale = language === "ar" ? "ar-TN" : language === "en" ? "en-US" : "fr-FR";
  const raw = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
    new Date(year, monthIndex, 1)
  );
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : monthYear;
}

function resolveCategoryColor(categoryId: string, categories: TunisianCategory[]): string {
  return (
    categories.find((c) => c.id === categoryId)?.color ??
    FALLBACK_CATEGORY_COLORS[categoryId] ??
    "var(--muted)"
  );
}

function computeSpentByCategory(
  transactions: DisplayTransaction[],
  monthYear: string,
  accountNumber: string | undefined,
  decimals: number
): Map<string, number> {
  const { year, monthIndex } = parseMonthYear(monthYear);
  const totals = new Map<string, number>();

  for (const tx of transactions) {
    const date = new Date(tx.timestamp);
    if (Number.isNaN(date.getTime())) continue;
    if (date.getFullYear() !== year || date.getMonth() !== monthIndex) continue;
    if (isTransactionInflow(tx, accountNumber)) continue;

    if (Array.isArray(tx.splits) && tx.splits.length > 0) {
      for (const split of tx.splits) {
        const rawCat = split.category;
        const id = !rawCat || rawCat === "REVENUS" ? "AUTRE" : rawCat;
        const amt = Math.abs(Number(split.amount) || 0);
        if (amt > 0) {
          totals.set(id, addMoney(totals.get(id) ?? 0, amt, decimals));
        }
      }
      continue;
    }

    // "REVENUS" is an income tag; on an outflow it only means "uncategorised"
    const id = !tx.category || tx.category === "REVENUS" ? "AUTRE" : tx.category;
    const amt = Math.abs(Number(tx.amount) || 0);
    if (amt > 0) {
      totals.set(id, addMoney(totals.get(id) ?? 0, amt, decimals));
    }
  }

  return totals;
}

export default function BudgetsPage() {
  const { wallet, logout } = useAuth();
  const { t, language, isRtl } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode, monthlyBudget, alertThreshold, categories, setMonthlyBudget } = usePreferences();
  const { showToast, confirm } = useToast();
  const navigate = useNavigate();

  const [selectedMonth, setSelectedMonth] = useState<string>(() => toMonthYear(new Date()));
  const previousMonth = useMemo(() => shiftMonthYear(selectedMonth, -1), [selectedMonth]);
  const selectedMonthLabel = useMemo(() => formatMonthLabel(selectedMonth, language), [selectedMonth, language]);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<CategoryBudget | null>(null);

  const historyQuery = useTransactionHistoryQuery();
  const analyticsQuery = useDashboardAnalyticsQuery();
  const budgetsQuery = useCategoryBudgetsQuery(selectedMonth);
  const prevBudgetsQuery = useCategoryBudgetsQuery(previousMonth);
  const deleteBudget = useDeleteBudgetMutation();

  const isUnauthorized =
    (axios.isAxiosError(historyQuery.error) && historyQuery.error.response?.status === 401) ||
    (axios.isAxiosError(analyticsQuery.error) && analyticsQuery.error.response?.status === 401) ||
    (axios.isAxiosError(budgetsQuery.error) && budgetsQuery.error.response?.status === 401) ||
    (axios.isAxiosError(prevBudgetsQuery.error) && prevBudgetsQuery.error.response?.status === 401);

  useEffect(() => {
    if (isUnauthorized && localStorage.getItem("token") !== "sw-demo-session") {
      logout();
    }
  }, [isUnauthorized, logout]);

  const budgetSchema = useMemo(() => createBudgetLimitSchema(currency), [currency]);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BudgetLimitValues>({
    resolver: zodResolver(budgetSchema),
    defaultValues: { monthlyBudget: String(monthlyBudget) },
  });

  useEffect(() => {
    reset({ monthlyBudget: String(monthlyBudget) });
  }, [monthlyBudget, reset]);

  const onSaveBudget = useCallback(
    (data: BudgetLimitValues) => {
      setMonthlyBudget(parseLocalizedAmount(data.monthlyBudget));
      showToast({ type: "success", message: t("settings_saved") });
    },
    [setMonthlyBudget, showToast, t]
  );

  const transactions = useMemo(
    () => (Array.isArray(historyQuery.data) ? historyQuery.data : []),
    [historyQuery.data]
  );
  const envelopes = useMemo(
    () => (Array.isArray(budgetsQuery.data) ? budgetsQuery.data : []),
    [budgetsQuery.data]
  );
  const prevEnvelopesMap = useMemo(() => {
    const map = new Map<string, CategoryBudget>();
    if (Array.isArray(prevBudgetsQuery.data)) {
      for (const b of prevBudgetsQuery.data) {
        map.set(b.category, b);
      }
    }
    return map;
  }, [prevBudgetsQuery.data]);

  const stats = analyticsQuery.data?.stats ?? null;
  const loading = (historyQuery.isPending && !historyQuery.data) || (analyticsQuery.isPending && !analyticsQuery.data);
  const failed = historyQuery.isError || analyticsQuery.isError;
  const budgetsLoading = budgetsQuery.isPending && !budgetsQuery.data;
  const budgetsFailed = budgetsQuery.isError;
  const symbol = currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : "$";
  const decimals = getCurrencyDecimals(currency);

  const refetchAll = useCallback(() => {
    void Promise.all([
      historyQuery.refetch(),
      analyticsQuery.refetch(),
      budgetsQuery.refetch(),
      prevBudgetsQuery.refetch(),
    ]);
  }, [historyQuery, analyticsQuery, budgetsQuery, prevBudgetsQuery]);

  const selectedSpentByCategory = useMemo(
    () => computeSpentByCategory(transactions, selectedMonth, wallet?.accountNumber, decimals),
    [transactions, selectedMonth, wallet?.accountNumber, decimals]
  );

  const prevSpentByCategory = useMemo(
    () => computeSpentByCategory(transactions, previousMonth, wallet?.accountNumber, decimals),
    [transactions, previousMonth, wallet?.accountNumber, decimals]
  );

  /** Outflows of the selected month, grouped by category, largest first. */
  const breakdown = useMemo(() => {
    return Array.from(selectedSpentByCategory, ([id, amount]) => ({
      id,
      amount,
      label: resolveCategoryLabel(id, categories, t, language),
      color: resolveCategoryColor(id, categories),
      share: monthlyBudget > 0 ? Math.round((amount / monthlyBudget) * 100) : 0,
    }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [selectedSpentByCategory, categories, t, language, monthlyBudget]);

  const spent = stats?.totalExpenses ?? 0;
  const top = breakdown[0];

  const openCreateModal = useCallback(() => {
    setEditingBudget(null);
    setEditorOpen(true);
  }, []);

  const openEditModal = useCallback((budget: CategoryBudget) => {
    setEditingBudget(budget);
    setEditorOpen(true);
  }, []);

  const handleDeleteEnvelope = useCallback(
    async (budget: CategoryBudget) => {
      const label = resolveCategoryLabel(budget.category, categories, t, language);
      const accepted = await confirm({
        title: t("delete"),
        message: `${tr("envelope_delete_confirm", {
          fr: "Supprimer l'enveloppe pour",
          en: "Delete the envelope for",
          ar: "حذف الغلاف الخاص بـ",
        })} « ${label} » (${selectedMonthLabel}) ?`,
        confirmLabel: t("delete"),
        variant: "danger",
      });
      if (!accepted) return;

      try {
        await deleteBudget.mutateAsync(budget.id);
        showToast({
          type: "success",
          message: tr("envelope_deleted_toast", {
            fr: "Enveloppe supprimée.",
            en: "Envelope deleted.",
            ar: "تم حذف الغلاف.",
          }),
        });
      } catch (err) {
        showToast({
          type: "error",
          message:
            err instanceof Error && err.message
              ? err.message
              : tr("envelope_delete_error", {
                  fr: "Impossible de supprimer cette enveloppe.",
                  en: "Could not delete this envelope.",
                  ar: "تعذر حذف هذا الغلاف.",
                }),
        });
      }
    },
    [categories, confirm, deleteBudget, language, selectedMonthLabel, showToast, t, tr]
  );

  const existingEnvelopeCategories = useMemo(() => envelopes.map((e) => e.category), [envelopes]);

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

      {/* Month Selector Bar + New Envelope CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="subtle"
            size="icon"
            className="h-9 w-9 rounded-xl"
            data-testid="budget-prev-month-btn"
            aria-label={tr("budgets_prev_month", {
              fr: "Mois précédent",
              en: "Previous month",
              ar: "الشهر السابق",
            })}
            onClick={() => setSelectedMonth((m) => shiftMonthYear(m, -1))}
          >
            <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
          </Button>

          <span
            data-testid="budget-selected-month"
            className="min-w-0 px-1 text-center text-sm font-bold tracking-tight text-[var(--text)] sm:min-w-[9.5rem]"
          >
            {selectedMonthLabel}
          </span>

          <Button
            type="button"
            variant="subtle"
            size="icon"
            className="h-9 w-9 rounded-xl"
            data-testid="budget-next-month-btn"
            aria-label={tr("budgets_next_month", {
              fr: "Mois suivant",
              en: "Next month",
              ar: "الشهر التالي",
            })}
            onClick={() => setSelectedMonth((m) => shiftMonthYear(m, 1))}
          >
            <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
          </Button>
        </div>

        <Button type="button" size="sm" data-testid="budget-new-btn" onClick={openCreateModal}>
          <Plus className="h-4 w-4" aria-hidden />
          {tr("budgets_new_envelope", {
            fr: "Nouvelle enveloppe",
            en: "New Envelope",
            ar: "غلاف جديد",
          })}
        </Button>
      </div>

      {/* Category Envelopes Grid */}
      {budgetsFailed && (
        <Alert
          variant="danger"
          action={
            <Button variant="subtle" size="sm" onClick={() => void budgetsQuery.refetch()}>
              {t("retry")}
            </Button>
          }
        >
          {tr("budgets_envelopes_error", {
            fr: "Impossible de charger vos enveloppes mensuelles.",
            en: "Could not load your monthly envelopes.",
            ar: "تعذر تحميل أغلفتك الشهرية.",
          })}
        </Alert>
      )}

      {budgetsLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label={t("loading")}>
          <Skeleton className="h-48 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
          <Skeleton className="h-48 rounded-2xl" />
        </div>
      ) : envelopes.length === 0 ? (
        <Card>
          <EmptyState
            icon={Wallet}
            title={tr("budgets_envelopes_empty_title", {
              fr: "Aucune enveloppe pour ce mois",
              en: "No envelopes for this month",
              ar: "لا توجد أغلفة لهذا الشهر",
            })}
            description={tr("budgets_envelopes_empty_desc", {
              fr: "Fixez un plafond par catégorie (alimentation, café, transport…) pour suivre vos seuils en temps réel.",
              en: "Set a spending cap per category (groceries, café, transport…) to track thresholds in real time.",
              ar: "حدد سقف إنفاق لكل تصنيف (التغذية، المقهى، النقل…) لمتابعة حدودك لحظيًا.",
            })}
            action={
              <Button type="button" size="sm" onClick={openCreateModal}>
                <Plus className="h-4 w-4" aria-hidden />
                {tr("budgets_new_envelope", {
                  fr: "Nouvelle enveloppe",
                  en: "New Envelope",
                  ar: "غلاف جديد",
                })}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {envelopes.map((budget) => {
            const prevBudget = prevEnvelopesMap.get(budget.category);
            return (
              <CategoryEnvelopeCard
                key={budget.id}
                budget={budget}
                spent={selectedSpentByCategory.get(budget.category) ?? 0}
                prevLimit={prevBudget?.monthlyLimit ?? 0}
                prevSpent={prevSpentByCategory.get(budget.category) ?? 0}
                categoryLabel={resolveCategoryLabel(budget.category, categories, t, language)}
                categoryColor={resolveCategoryColor(budget.category, categories)}
                currency={currency}
                discreetMode={discreetMode}
                onEdit={openEditModal}
                onDelete={(b) => void handleDeleteEnvelope(b)}
              />
            );
          })}
        </div>
      )}

      {failed && (
        <Alert variant="danger" action={<Button variant="subtle" size="sm" onClick={refetchAll}>{t("retry")}</Button>}>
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
          <div className="min-w-0 space-y-6 lg:col-span-5">
            <BudgetHealthCard
              monthlySpent={spent}
              monthlyBudget={monthlyBudget}
              alertThreshold={alertThreshold}
              currency={currency}
              discreetMode={discreetMode}
              topCategory={top ? { label: top.label, amount: top.amount, share: spent > 0 ? Math.round((top.amount / spent) * 100) : 0 } : null}
              onManageBudget={() => navigate("/settings?tab=general")}
            />

            <Card>
              <CardHeader
                title={t("settings_monthly_budget")}
                description={tr("settings_budget_hint", {
                  fr: "Ce montant définit la jauge de suivi des dépenses sur le tableau de bord.",
                  ar: "يحدد هذا المبلغ مؤشر متابعة المصاريف في لوحة التحكم.",
                  en: "This amount drives the spending gauge on the dashboard.",
                })}
                icon={SlidersHorizontal}
              />
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSubmit(onSaveBudget)(e);
                }}
                className="mt-4 space-y-3"
              >
                <TextField
                  id="budgets-monthly-limit"
                  label={`${t("settings_monthly_budget")} (${symbol})`}
                  inputMode="decimal"
                  placeholder="2000"
                  trailing={<span className="text-xs font-bold text-[var(--muted)]">{symbol}</span>}
                  error={translateValidation(tr, errors.monthlyBudget?.message)}
                  {...register("monthlyBudget")}
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm">
                    {t("save")}
                  </Button>
                </div>
              </form>
            </Card>
          </div>

          <div className="min-w-0 lg:col-span-7">
            <Card>
              <CardHeader
                title={tr("budgets_breakdown", { fr: "Dépenses par catégorie", ar: "المصاريف حسب التصنيف", en: "Spending by category" })}
                description={`${tr("budgets_breakdown_hint", { fr: "Part du budget mensuel utilisée", ar: "الحصة المستعملة من الميزانية", en: "Share of the monthly budget used" })} · ${selectedMonthLabel}`}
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

      <EnvelopeEditorModal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        monthYear={selectedMonth}
        monthLabel={selectedMonthLabel}
        editingBudget={editingBudget}
        existingCategories={existingEnvelopeCategories}
      />
    </div>
  );
}
