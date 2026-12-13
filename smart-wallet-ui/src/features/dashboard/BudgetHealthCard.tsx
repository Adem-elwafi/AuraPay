import { ArrowRight, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, CardHeader } from "../../components/ui/Card";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { cn } from "../../lib/cn";
import { formatMoney } from "../../lib/format";
import { getCurrencyDecimals, subMoney } from "../../lib/money";

export interface BudgetHealthCardProps {
  monthlySpent: number;
  monthlyBudget: number;
  alertThreshold: number;
  currency: string;
  topCategory?: { label: string; amount: number; share: number } | null;
  discreetMode?: boolean;
  onManageBudget?: () => void;
}

const TONES = {
  healthy: {
    key: "budget_healthy_state",
    text: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
  },
  warning: {
    key: "budget_warning_state",
    text: "text-amber-600 dark:text-amber-400",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
  },
  exceeded: {
    key: "budget_exceeded",
    text: "text-rose-600 dark:text-rose-400",
    dot: "bg-rose-500",
    bar: "bg-rose-500",
  },
} as const;

const ACTION_CLASS =
  "mt-5 flex w-full items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--accent)] cursor-pointer";

export default function BudgetHealthCard({
  monthlySpent,
  monthlyBudget,
  alertThreshold,
  currency,
  topCategory,
  discreetMode = false,
  onManageBudget,
}: BudgetHealthCardProps) {
  const { t } = useLanguage();
  const tr = useTr();

  const usedPct = monthlyBudget > 0 ? (monthlySpent / monthlyBudget) * 100 : 0;
  const state = usedPct >= 100 ? "exceeded" : usedPct >= alertThreshold ? "warning" : "healthy";
  const tone = TONES[state];
  const decimals = getCurrencyDecimals(currency);
  const remaining = subMoney(monthlyBudget, monthlySpent, decimals);
  const money = (value: number) => (discreetMode ? "••••" : formatMoney(value, currency));

  const action = (
    <>
      <span>{tr("budget_manage", { fr: "Ajuster budget et catégories", ar: "تعديل الميزانية والتصنيفات", en: "Adjust budget & categories" })}</span>
      <ArrowRight className="h-4 w-4 text-[var(--accent)] rtl:rotate-180" aria-hidden />
    </>
  );

  return (
    <Card className="!p-5 sm:!p-6">
      <CardHeader title={t("budget_health_title")} icon={Wallet} />

      <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium">
        <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} aria-hidden />
        <span className={tone.text}>{t(tone.key)}</span>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-3 text-xs text-[var(--muted)]">
        <span>
          {t("budget_spent")}: <span className="tabular font-semibold text-[var(--text)]">{money(monthlySpent)}</span>
        </span>
        <span className="tabular font-semibold text-[var(--text)]">{Math.floor(usedPct)} %</span>
      </div>
      <div
        role="progressbar"
        aria-label={t("budget_health_title")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, Math.floor(usedPct))}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]"
      >
        <div
          className={cn("h-full rounded-full transition-all duration-500", tone.bar)}
          style={{ width: `${Math.min(100, Math.max(0, usedPct))}%` }}
        />
      </div>
      <p className="mt-2 text-[12px] text-[var(--muted)]">
        {t("budget_monthly_target")}: <span className="tabular">{money(monthlyBudget)}</span>
      </p>

      <dl className="mt-4 space-y-2 border-t border-[var(--line)] pt-4 text-xs">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[var(--muted)]">{remaining < 0 ? t("budget_exceeded") : t("budget_remaining")}</dt>
          <dd className={cn("tabular text-sm font-bold", remaining < 0 ? "text-[var(--negative)]" : "text-[var(--text)]")}>
            {money(Math.abs(remaining))}
          </dd>
        </div>
        {topCategory && (
          <div className="flex items-center justify-between gap-3">
            <dt className="min-w-0 text-[var(--muted)]">
              {tr("budget_top_category", { fr: "Poste principal", ar: "أكبر تصنيف", en: "Top category" })}
              <span className="block truncate font-semibold text-[var(--text)]">{topCategory.label}</span>
            </dt>
            <dd className="shrink-0 text-end">
              <span className="tabular block font-semibold text-[var(--text)]">{money(topCategory.amount)}</span>
              <span className="tabular text-[var(--muted)]">{topCategory.share} %</span>
            </dd>
          </div>
        )}
      </dl>

      {onManageBudget ? (
        <button type="button" onClick={onManageBudget} className={ACTION_CLASS}>
          {action}
        </button>
      ) : (
        <Link to="/settings" className={ACTION_CLASS}>
          {action}
        </Link>
      )}
    </Card>
  );
}

export { BudgetHealthCard };
