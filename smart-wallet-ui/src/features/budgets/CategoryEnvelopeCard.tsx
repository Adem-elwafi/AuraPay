import { Pencil, RefreshCw, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import type { CategoryBudget } from "../../api/types";
import { Button, Card } from "../../components/ui";
import { ProgressBar } from "../../components/ui/primitives";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { cn } from "../../lib/cn";
import { formatMoney } from "../../lib/format";
import { addMoney, getCurrencyDecimals, subMoney } from "../../lib/money";

export interface CategoryEnvelopeCardProps {
  budget: CategoryBudget;
  spent: number;
  prevLimit?: number;
  prevSpent?: number;
  categoryLabel: string;
  categoryColor: string;
  currency: string;
  discreetMode: boolean;
  onEdit: (budget: CategoryBudget) => void;
  onDelete: (budget: CategoryBudget) => void;
}

type ThresholdState = "onTrack" | "halfway" | "alert" | "exceeded";

interface ThresholdMeta {
  badgeClass: string;
  barClass: string;
  dotClass: string;
}

const THRESHOLD_STYLES: Record<ThresholdState, ThresholdMeta> = {
  onTrack: {
    badgeClass:
      "border-emerald-600/25 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
    barClass: "[&>div]:bg-emerald-600 dark:[&>div]:bg-emerald-500",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
  },
  halfway: {
    badgeClass:
      "border-sky-600/25 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300",
    barClass: "[&>div]:bg-sky-600 dark:[&>div]:bg-sky-500",
    dotClass: "bg-sky-600 dark:bg-sky-400",
  },
  alert: {
    badgeClass:
      "border-amber-600/30 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
    barClass: "[&>div]:bg-amber-600 dark:[&>div]:bg-amber-500",
    dotClass: "bg-amber-600 dark:bg-amber-400",
  },
  exceeded: {
    badgeClass:
      "border-rose-600/30 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300",
    barClass: "[&>div]:bg-rose-600 dark:[&>div]:bg-rose-500",
    dotClass: "bg-rose-600 dark:bg-rose-400",
  },
};

function resolveThreshold(pct: number): ThresholdState {
  if (pct >= 100) return "exceeded";
  if (pct >= 80) return "alert";
  if (pct >= 50) return "halfway";
  return "onTrack";
}

export function CategoryEnvelopeCard({
  budget,
  spent,
  prevLimit = 0,
  prevSpent = 0,
  categoryLabel,
  categoryColor,
  currency,
  discreetMode,
  onEdit,
  onDelete,
}: CategoryEnvelopeCardProps) {
  const { language } = useLanguage();
  const tr = useTr();
  const decimals = getCurrencyDecimals(currency);
  const locale = language === "ar" ? "ar-TN" : language === "en" ? "en-US" : "fr-FR";

  const rolloverExtra = budget.rollover ? Math.max(0, subMoney(prevLimit, prevSpent, decimals)) : 0;
  const effectiveLimit = addMoney(budget.monthlyLimit, rolloverExtra, decimals);
  const remaining = subMoney(effectiveLimit, spent, decimals);
  const rawPct = effectiveLimit > 0 ? (spent / effectiveLimit) * 100 : spent > 0 ? 100 : 0;
  const displayPct = Math.round(rawPct);

  const threshold = resolveThreshold(rawPct);
  const style = THRESHOLD_STYLES[threshold];

  const statusLabel =
    threshold === "exceeded"
      ? tr("envelope_status_exceeded", { fr: "Dépassé", en: "100%+ Exceeded", ar: "تم تجاوز الحد" })
      : threshold === "alert"
        ? tr("envelope_status_alert", { fr: "Alerte 80%", en: "80%+ Alert", ar: "تنبيه 80%" })
        : threshold === "halfway"
          ? tr("envelope_status_halfway", { fr: "Mi-parcours", en: "50%+ Halfway", ar: "منتصف الحد" })
          : tr("envelope_status_on_track", { fr: "En bonne voie", en: "On track", ar: "على المسار" });

  const money = (amount: number) => (discreetMode ? "••••" : formatMoney(amount, currency));

  const hasPrevSpending = prevSpent > 0;
  const momDelta = subMoney(spent, prevSpent, decimals);
  const momPct = hasPrevSpending ? Math.round(((spent - prevSpent) / prevSpent) * 1000) / 10 : 0;
  const momFavorable = momDelta <= 0;

  return (
    <Card
      data-testid={`envelope-card-${budget.category}`}
      className="flex min-w-0 flex-col justify-between gap-3.5 !p-4 sm:!p-5"
    >
      {/* Header: category swatch + title + action buttons */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-[var(--surface)]"
            style={{ backgroundColor: categoryColor }}
            aria-hidden
          />
          <div className="min-w-0">
            <h3 className="truncate text-start text-sm font-bold text-[var(--text)]" dir="auto" title={categoryLabel}>
              {categoryLabel}
            </h3>
            <p className="mt-0.5 text-start text-[11px] text-[var(--muted)]">
              {tr("envelope_base_limit", { fr: "Plafond", en: "Limit", ar: "الحد" })}:{" "}
              <span className="tabular font-medium text-[var(--text)]" dir="ltr">
                {money(effectiveLimit)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg"
            data-testid={`envelope-edit-${budget.category}`}
            aria-label={`${tr("edit", { fr: "Modifier", en: "Edit", ar: "تعديل" })} ${categoryLabel}`}
            onClick={() => onEdit(budget)}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg hover:text-[var(--negative)]"
            data-testid={`envelope-delete-${budget.category}`}
            aria-label={`${tr("delete", { fr: "Supprimer", en: "Delete", ar: "حذف" })} ${categoryLabel}`}
            onClick={() => onDelete(budget)}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </div>
      </div>

      {/* Status badge & rollover pill */}
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
            style.badgeClass
          )}
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", style.dotClass)} aria-hidden />
          {statusLabel}
        </span>

        {budget.rollover && (
          <span
            className="inline-flex items-center gap-1 rounded-full border border-[var(--line-strong)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text)]"
            title={tr("envelope_rollover_tooltip", {
              fr: "Report du solde non dépensé activé",
              en: "Unused balance rollover enabled",
              ar: "تفعيل ترحيل الرصيد غير المنفق",
            })}
          >
            <RefreshCw className="h-3 w-3 text-[var(--accent-text)]" aria-hidden />
            <span>{tr("envelope_rollover_tag", { fr: "Report", en: "Rollover", ar: "ترحيل" })}</span>
            {rolloverExtra > 0 && (
              <span className="tabular font-semibold text-[var(--positive)]" dir="ltr">
                +{discreetMode ? "••••" : formatMoney(rolloverExtra, currency)}
              </span>
            )}
          </span>
        )}
      </div>

      {/* Progress & spent/remaining figures */}
      <div>
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-[var(--muted)]">
            {tr("budget_spent", { fr: "Dépensé", en: "Spent", ar: "المصروف" })}:{" "}
            <span className="tabular font-bold text-[var(--text)]" dir="ltr">
              {money(spent)}
            </span>
          </span>
          <span className="tabular font-semibold text-[var(--text)]" dir="ltr">
            {displayPct} %
          </span>
        </div>

        <ProgressBar value={rawPct} label={categoryLabel} className={cn("mt-2 h-2", style.barClass)} />

        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--muted)]">
            {remaining < 0
              ? tr("envelope_over_by", { fr: "Dépassement", en: "Over by", ar: "تجاوز بـ" })
              : tr("budget_remaining", { fr: "Restant", en: "Remaining", ar: "المتبقي" })}
          </span>
          <span
            dir="ltr"
            className={cn(
              "tabular font-semibold",
              remaining < 0 ? "text-rose-700 dark:text-rose-400" : "text-[var(--text)]"
            )}
          >
            {money(Math.abs(remaining))}
          </span>
        </div>
      </div>

      {/* Month-over-Month comparison */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5 text-[11px]">
        <span className="text-start text-[var(--muted)]">
          {tr("envelope_vs_prev_month", {
            fr: "vs mois précédent",
            en: "vs previous month",
            ar: "مقارنة بالشهر السابق",
          })}
        </span>
        {hasPrevSpending ? (
          <span
            dir="ltr"
            className={cn(
              "tabular inline-flex items-center gap-1 font-semibold",
              momDelta === 0
                ? "text-[var(--muted)]"
                : momFavorable
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-rose-700 dark:text-rose-400"
            )}
          >
            {momDelta > 0 ? (
              <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden />
            ) : (
              <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden />
            )}
            <span>
              {momPct >= 0 ? "+" : "−"}
              {Math.abs(momPct).toLocaleString(locale, { maximumFractionDigits: 1 })} %
            </span>
          </span>
        ) : (
          <span className="text-[var(--muted)]">
            {tr("envelope_no_prev_data", {
              fr: "Aucune dépense préc.",
              en: "No prior spend",
              ar: "لا مصاريف سابقة",
            })}
          </span>
        )}
      </div>
    </Card>
  );
}

export default CategoryEnvelopeCard;
