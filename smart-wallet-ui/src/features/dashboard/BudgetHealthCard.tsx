import { ArrowRight, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, CardHeader } from "../../components/ui/Card";
import { ArcGauge, ProgressBar, StatusDot } from "../../components/ui/primitives";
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
  healthy: { key: "budget_healthy_state", tone: "positive" as const },
  warning: { key: "budget_warning_state", tone: "warning" as const },
  exceeded: { key: "budget_exceeded", tone: "negative" as const },
} as const;

const ACTION_CLASS =
  "mt-5 flex w-full items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-xs font-semibold text-[var(--text)] transition-[background-color,border-color,color] duration-200 hover:bg-[var(--surface-3)] hover:border-[var(--line-strong)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";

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
      <span className="min-w-0 truncate">
        {tr("budget_manage", { fr: "Ajuster budget et catégories", ar: "تعديل الميزانية والتصنيفات", en: "Adjust budget & categories" })}
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-text)] rtl:rotate-180" aria-hidden />
    </>
  );

  return (
    <Card className="!p-5 sm:!p-6">
      <CardHeader title={t("budget_health_title")} icon={Wallet} />

      <div className="mt-5">
        <ArcGauge
          value={monthlySpent}
          max={monthlyBudget}
          label={t("budget_spent")}
          statusTone={tone.tone}
          statusLabel={t(tone.key)}
        />
      </div>

      <div className="mt-5 border-t border-[var(--line)] pt-4">
        <div className="flex items-baseline justify-between gap-3 text-xs text-[var(--muted)]">
          <span>
            {t("budget_spent")}: <span className="tabular font-semibold text-[var(--text)]">{money(monthlySpent)}</span>
          </span>
          <span className="tabular font-semibold text-[var(--text-secondary)]">{Math.floor(usedPct)} %</span>
        </div>
        <div className="mt-2">
          <ProgressBar
            value={Math.min(100, Math.max(0, usedPct))}
            label={t("budget_health_title")}
            tone={tone.tone}
            className="h-1.5"
          />
        </div>
        <p className="mt-2 text-[12px] text-[var(--muted)]">
          {t("budget_monthly_target")}: <span className="tabular">{money(monthlyBudget)}</span>
        </p>
      </div>

      <dl className="mt-4 space-y-3 border-t border-[var(--line)] pt-4 text-xs">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[var(--muted)]">{remaining < 0 ? t("budget_exceeded") : t("budget_remaining")}</dt>
          <dd className={cn("tabular text-sm font-semibold", remaining < 0 ? "text-[var(--negative)]" : "text-[var(--positive)]")}>
            {money(Math.abs(remaining))}
          </dd>
        </div>
        {topCategory && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5">
            <dt className="min-w-0 text-[var(--muted)]">
              <span className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--muted)]">
                {tr("budget_top_category", { fr: "Poste principal", ar: "أكبر تصنيف", en: "Top category" })}
              </span>
              <span className="mt-0.5 block truncate text-[13px] font-semibold text-[var(--text)]">{topCategory.label}</span>
            </dt>
            <dd className="shrink-0 text-end">
              <span className="tabular block font-semibold text-[var(--text)]">{money(topCategory.amount)}</span>
              <span className="tabular text-[var(--muted)]">{topCategory.share} %</span>
            </dd>
          </div>
        )}
        <div className="pt-0.5">
          <StatusDot tone={tone.tone}>{t(tone.key)}</StatusDot>
        </div>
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
