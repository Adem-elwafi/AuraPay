import { useMemo, useState } from "react";
import { ArrowRight, BarChart2, PieChart, Plus } from "lucide-react";
import Button from "../../components/ui/Button";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { Card, CardHeader } from "../../components/ui/Card";
import { MoneyValue, ProgressBar, Segmented } from "../../components/ui/primitives";
import { cn } from "../../lib/cn";
import FlowChart, { type FlowPoint } from "./FlowChart";

export interface SpendingCategory {
  label: string;
  share: number;
}

export interface FlowInsight {
  title?: string;
  spendingChange: number;
}

export interface FlowAnalyticsProps {
  dailyFlow: FlowPoint[];
  breakdown?: SpendingCategory[];
  insight?: FlowInsight;
  currency?: string;
  onSelectDate?: (dateStr: string) => void;
  onViewReport?: () => void;
  onRecordTransaction?: () => void;
}

const DEFAULT_INSIGHT: FlowInsight = {
  spendingChange: 0,
};

export default function FlowAnalytics({
  dailyFlow,
  breakdown = [],
  insight = DEFAULT_INSIGHT,
  currency = "TND",
  onSelectDate,
  onViewReport,
  onRecordTransaction,
}: FlowAnalyticsProps) {
  const tr = useTr();
  const { t } = useLanguage();
  const { discreetMode } = usePreferences();
  const [range, setRange] = useState<number>(30);

  const points = useMemo(() => {
    if (!dailyFlow || dailyFlow.length === 0) return [];
    return dailyFlow.slice(-range);
  }, [dailyFlow, range]);

  const net = useMemo(() => {
    const total = points.reduce((sum, p) => sum + (Number.isFinite(p.net) ? p.net : 0), 0);
    // Avoid float drift such as 0.30000000000000004 in the header total.
    return Math.round(total * 1000) / 1000;
  }, [points]);

  const ranges = [
    { value: 7, label: t("period_7d") },
    { value: 30, label: t("period_30d") },
  ];
  const rangeLabel = range === 7 ? t("period_7d") : t("period_30d");
  const change = insight.spendingChange;

  if (points.length === 0) {
    return (
      <Card>
        <CardHeader title={t("flow_analytics_title")} description={t("flow_analytics_subtitle")} />
        <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface-2)] px-4 py-10 text-center">
          <BarChart2 className="h-8 w-8 text-[var(--muted)] opacity-60" aria-hidden />
          <p className="text-sm text-[var(--muted)]">
            {tr("flow_empty", { fr: "Aucune donnée de flux pour le moment.", ar: "لا توجد بيانات تدفق حالياً.", en: "No cash-flow data yet." })}
          </p>
          {onRecordTransaction && (
            <Button size="sm" onClick={onRecordTransaction}>
              <Plus className="h-4 w-4" aria-hidden />
              {tr("flow_record", { fr: "Enregistrer une opération", ar: "تسجيل عملية", en: "Record a transaction" })}
            </Button>
          )}
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title={t("flow_analytics_title")}
        description={`${t("flow_analytics_subtitle")} · ${rangeLabel}`}
        action={
          <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto sm:justify-end sm:gap-5">
            <Segmented
              options={ranges}
              value={range}
              onChange={(v) => setRange(Number(v))}
              label={tr("flow_period", { fr: "Période", ar: "الفترة", en: "Period" })}
              className="w-auto min-w-[140px] sm:min-w-[160px]"
            />
            <div className="min-w-0 text-end">
              <p className="text-[11px] font-medium text-[var(--muted)]">{t("net_balance")} · {rangeLabel}</p>
              <p
                className={cn(
                  "tabular text-xl font-semibold tracking-tight",
                  net >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"
                )}
              >
                {discreetMode ? "••••" : <MoneyValue value={net} currency={currency} signed className="text-xl font-semibold tracking-tight" />}
              </p>
            </div>
          </div>
        }
      />

      <div className="mt-6">
        <FlowChart
          points={points}
          currency={currency}
          onSelectPoint={(p) => onSelectDate?.(p.date)}
        />
      </div>

      <div className="mt-8 grid gap-6 border-t border-[var(--line)] pt-7 md:grid-cols-2">
        {/* Spending breakdown */}
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[var(--text)]">
            <PieChart className="h-4 w-4 text-[var(--accent-text)]" aria-hidden />
            {tr("flow_breakdown", { fr: "Répartition des dépenses", ar: "توزيع المصاريف", en: "Spending breakdown" })}
          </h3>
          {breakdown.length === 0 && (
            <p className="mt-5 rounded-xl border border-dashed border-[var(--line-strong)] px-4 py-6 text-center text-xs text-[var(--muted)]">
              {tr("flow_breakdown_empty", { fr: "Aucune dépense à répartir pour le moment.", ar: "لا توجد مصاريف لتوزيعها حالياً.", en: "No spending to break down yet." })}
            </p>
          )}
          <ul className="mt-5 space-y-4">
            {breakdown.map((b) => (
              <li key={b.label}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text)]">{b.label}</span>
                  <span className="tabular font-semibold text-[var(--muted)]">{b.share} %</span>
                </div>
                <div className="mt-1.5">
                  <ProgressBar value={b.share} label={b.label} className="h-1.5" />
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Insight card */}
        <div className="flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-5">
          <div>
            <p className="text-xs font-medium text-[var(--muted)]">
              {insight.title ?? tr("flow_insight_title", { fr: "Insight", ar: "رؤية مالية", en: "Insight" })}
            </p>
            <p className="mt-2 text-base font-semibold text-[var(--text)]">
              {change === 0
                ? tr("flow_insight_stable_title", { fr: "Stable / Référence", ar: "مستقر / خط الأساس", en: "Stable / Baseline" })
                : change < 0
                ? tr("flow_insight_down_title", { fr: "Optimisation réussie", ar: "تحسن ملحوظ", en: "Nicely optimised" })
                : tr("flow_insight_up_title", { fr: "Dépenses en hausse", ar: "المصاريف في ارتفاع", en: "Spending is up" })}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {change === 0 ? (
                tr("flow_insight_stable_body", {
                  fr: "Aucune variation de vos dépenses à signaler par rapport à la période précédente.",
                  ar: "لا يوجد تغيّر في مصاريفك مقارنة بالفترة السابقة.",
                  en: "No change in your spending to report against the previous period.",
                })
              ) : (
                <>
                  {change < 0
                    ? tr("flow_insight_down_body", { fr: "Baisse des dépenses par rapport à la période précédente :", ar: "انخفاض المصاريف مقارنة بالفترة السابقة:", en: "Spending down versus the previous period:" })
                    : tr("flow_insight_up_body", { fr: "Hausse des dépenses par rapport à la période précédente :", ar: "ارتفاع المصاريف مقارنة بالفترة السابقة:", en: "Spending up versus the previous period:" })}{" "}
                  <bdi className="tabular font-semibold text-[var(--text)]">{Math.abs(change)} %</bdi>
                </>
              )}
            </p>
          </div>
          {onViewReport && (
            <button
              type="button"
              onClick={onViewReport}
              className="mt-5 flex items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-xs font-semibold text-[var(--text)] transition-[background-color,border-color,color] duration-200 hover:bg-[var(--surface-3)] hover:border-[var(--line-strong)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span>{tr("flow_report", { fr: "Voir le rapport financier complet", ar: "عرض التقرير المالي الكامل", en: "View the full financial report" })}</span>
              <ArrowRight className="h-4 w-4 text-[var(--accent-text)] rtl:rotate-180" aria-hidden />
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}

export { FlowAnalytics };
