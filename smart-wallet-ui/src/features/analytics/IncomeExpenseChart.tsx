import { useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";
import type { TransactionResponse } from "../../api/types";
import { Card, CardHeader } from "../../components/ui";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { isTransactionInflow } from "../../core/repository";
import { cn } from "../../lib/cn";
import { formatMoney } from "../../lib/format";
import { addMoney, getCurrencyDecimals, subMoney } from "../../lib/money";

export interface IncomeExpenseChartProps {
  transactions: TransactionResponse[];
  currentAccountNumber?: string | null;
  currency?: string;
  dateRange?: { start: Date; end: Date };
  discreetMode?: boolean;
}

interface MonthBucket {
  key: string;
  label: string;
  fullLabel: string;
  income: number;
  expenses: number;
  net: number;
}

function toMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

function buildMonthKeys(dateRange?: { start: Date; end: Date }): { year: number; month: number }[] {
  const result: { year: number; month: number }[] = [];

  if (dateRange) {
    const startYear = dateRange.start.getFullYear();
    const startMonth = dateRange.start.getMonth();
    const endYear = dateRange.end.getFullYear();
    const endMonth = dateRange.end.getMonth();

    let y = startYear;
    let m = startMonth;
    while (y < endYear || (y === endYear && m <= endMonth)) {
      result.push({ year: y, month: m });
      m += 1;
      if (m > 11) {
        m = 0;
        y += 1;
      }
      if (result.length >= 24) break;
    }
    return result.slice(-12);
  }

  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    result.push({ year: d.getFullYear(), month: d.getMonth() });
  }
  return result;
}

export function IncomeExpenseChart({
  transactions,
  currentAccountNumber,
  currency: propCurrency,
  dateRange,
  discreetMode: propDiscreetMode,
}: IncomeExpenseChartProps) {
  const { language } = useLanguage();
  const tr = useTr();
  const prefs = usePreferences();
  const currency = propCurrency ?? prefs.currency;
  const discreetMode = propDiscreetMode ?? prefs.discreetMode;
  const locale = language === "ar" ? "ar-TN" : language === "en" ? "en-US" : "fr-TN";

  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const { buckets, maxValue, totals } = useMemo(() => {
    const decimals = getCurrencyDecimals(currency);
    const monthSlots = buildMonthKeys(dateRange);
    const map = new Map<string, { income: number; expenses: number }>();
    for (const slot of monthSlots) {
      map.set(toMonthKey(slot.year, slot.month), { income: 0, expenses: 0 });
    }

    for (const tx of transactions) {
      const parsed = new Date(tx.timestamp);
      if (Number.isNaN(parsed.getTime())) continue;
      const key = toMonthKey(parsed.getFullYear(), parsed.getMonth());
      const entry = map.get(key);
      if (!entry) continue;
      const amt = Math.abs(Number(tx.amount) || 0);
      if (amt === 0) continue;

      if (isTransactionInflow(tx, currentAccountNumber)) {
        entry.income = addMoney(entry.income, amt, decimals);
      } else {
        entry.expenses = addMoney(entry.expenses, amt, decimals);
      }
    }

    const shortFmt = new Intl.DateTimeFormat(locale, { month: "short" });
    const fullFmt = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });

    const list: MonthBucket[] = monthSlots.map(({ year, month }) => {
      const key = toMonthKey(year, month);
      const d = new Date(year, month, 1);
      const data = map.get(key) ?? { income: 0, expenses: 0 };
      const net = subMoney(data.income, data.expenses, decimals);

      return {
        key,
        label: shortFmt.format(d),
        fullLabel: fullFmt.format(d),
        income: data.income,
        expenses: data.expenses,
        net,
      };
    });

    let maxVal = 0;
    let totalIncome = 0;
    let totalExpenses = 0;
    for (const item of list) {
      if (item.income > maxVal) maxVal = item.income;
      if (item.expenses > maxVal) maxVal = item.expenses;
      totalIncome = addMoney(totalIncome, item.income, decimals);
      totalExpenses = addMoney(totalExpenses, item.expenses, decimals);
    }

    return {
      buckets: list,
      maxValue: maxVal > 0 ? maxVal : 1,
      totals: {
        income: totalIncome,
        expenses: totalExpenses,
        net: subMoney(totalIncome, totalExpenses, decimals),
      },
    };
  }, [transactions, currentAccountNumber, currency, dateRange, locale]);

  const incomeLabel = tr("analytics_income_label", { fr: "Revenus", ar: "المداخيل", en: "Income" });
  const expensesLabel = tr("analytics_expenses_label", { fr: "Dépenses", ar: "المصاريف", en: "Expenses" });
  const netLabel = tr("analytics_net_label", { fr: "Solde net", ar: "الصافي", en: "Net" });

  const money = (value: number, signed = false) =>
    discreetMode ? "••••" : formatMoney(value, currency, locale, { signed });

  const hoveredBucket = buckets.find((b) => b.key === hoveredKey) ?? null;

  return (
    <Card>
      <CardHeader
        title={tr("analytics_income_vs_expenses", {
          fr: "Revenus vs Dépenses",
          ar: "المداخيل مقابل المصاريف",
          en: "Income vs. Expenses",
        })}
        description={
          hoveredBucket
            ? `${hoveredBucket.fullLabel} · ${incomeLabel}: ${money(hoveredBucket.income)} · ${expensesLabel}: ${money(hoveredBucket.expenses)}`
            : tr("analytics_income_vs_expenses_desc", {
                fr: "Flux mensuels regroupés sur la période active",
                ar: "التدفقات الشهرية المجمعة خلال الفترة المحددة",
                en: "Grouped monthly inflows and outflows for the active period",
              })
        }
        action={
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5 text-[var(--text)]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--positive)]" aria-hidden />
              {incomeLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[var(--text)]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--negative)]" aria-hidden />
              {expensesLabel}
            </span>
          </div>
        }
      />

      {transactions.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-2.5 rounded-2xl border border-dashed border-[var(--line-strong)] px-4 py-10 text-center">
          <BarChart3 className="h-8 w-8 text-[var(--muted)] opacity-50" aria-hidden />
          <p className="text-sm text-[var(--muted)]">
            {tr("analytics_chart_empty", {
              fr: "Aucune opération sur la période sélectionnée.",
              ar: "لا توجد عمليات في الفترة المحددة.",
              en: "No transactions in the selected period.",
            })}
          </p>
        </div>
      ) : (
        <>
          <div className="mt-5 overflow-x-auto pb-1">
            <div
              role="img"
              aria-label={`${incomeLabel} vs ${expensesLabel}`}
              className={cn(
                "relative",
                buckets.length > 6 ? "min-w-[540px]" : "min-w-[300px]"
              )}
            >
              {/* Background SVG gridlines */}
              <svg
                aria-hidden
                className="pointer-events-none absolute inset-x-0 top-0 h-44 w-full"
                preserveAspectRatio="none"
              >
                <line x1="0" y1="0%" x2="100%" y2="0%" stroke="var(--line)" strokeDasharray="3 4" />
                <line x1="0" y1="50%" x2="100%" y2="50%" stroke="var(--line)" strokeDasharray="3 4" />
                <line x1="0" y1="99.5%" x2="100%" y2="99.5%" stroke="var(--line-strong)" />
              </svg>

              <div
                className="relative grid items-end gap-2 sm:gap-3"
                style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}
              >
                {buckets.map((bucket) => {
                  const incomePct = bucket.income > 0 ? Math.max(4, Math.round((bucket.income / maxValue) * 100)) : 0;
                  const expensePct =
                    bucket.expenses > 0 ? Math.max(4, Math.round((bucket.expenses / maxValue) * 100)) : 0;
                  const isHovered = hoveredKey === bucket.key;
                  const isEmpty = bucket.income === 0 && bucket.expenses === 0;

                  return (
                    <div
                      key={bucket.key}
                      tabIndex={0}
                      onMouseEnter={() => setHoveredKey(bucket.key)}
                      onMouseLeave={() => setHoveredKey((prev) => (prev === bucket.key ? null : prev))}
                      onFocus={() => setHoveredKey(bucket.key)}
                      onBlur={() => setHoveredKey((prev) => (prev === bucket.key ? null : prev))}
                      aria-label={`${bucket.fullLabel}: ${incomeLabel} ${money(bucket.income)}, ${expensesLabel} ${money(bucket.expenses)}`}
                      className={cn(
                        "group flex flex-col items-center rounded-xl px-1 pt-1 pb-2 transition-[background-color,box-shadow] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] outline-none",
                        "focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                        isHovered ? "bg-[var(--surface-2)]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]" : "hover:bg-[var(--surface-2)]/45"
                      )}
                    >
                      {/* Bars column */}
                      <div className="flex h-44 w-full max-w-[56px] items-end justify-center gap-1.5 px-1">
                        <div className="flex h-full flex-1 items-end">
                          <div
                            className={cn(
                              "w-full rounded-t-md bg-[var(--positive)] transition-[height,opacity,filter] duration-300",
                              isHovered ? "brightness-110 shadow-[0_0_0_1px_var(--line-strong)]" : "",
                              bucket.income === 0 ? "opacity-25" : ""
                            )}
                            style={{ height: `${incomePct}%` }}
                            title={`${incomeLabel}: ${money(bucket.income)}`}
                          />
                        </div>
                        <div className="flex h-full flex-1 items-end">
                          <div
                            className={cn(
                              "w-full rounded-t-md bg-[var(--negative)] transition-[height,opacity,filter] duration-300",
                              isHovered ? "brightness-110 shadow-[0_0_0_1px_var(--line-strong)]" : "",
                              bucket.expenses === 0 ? "opacity-25" : ""
                            )}
                            style={{ height: `${expensePct}%` }}
                            title={`${expensesLabel}: ${money(bucket.expenses)}`}
                          />
                        </div>
                      </div>

                      {/* Month & tabular amounts */}
                      <span className="mt-2 text-xs font-semibold capitalize text-[var(--text)]">
                        {bucket.label}
                      </span>
                      <div className="mt-1 flex min-h-[2.1rem] flex-col items-center justify-start gap-0.5 text-[10px] leading-tight">
                        {isEmpty ? (
                          <span className="tabular font-medium text-[var(--muted)]">—</span>
                        ) : (
                          <>
                            <span className={cn("tabular font-medium", bucket.income > 0 ? "text-[var(--positive)]" : "text-[var(--muted)]")}>
                              {bucket.income > 0 ? money(bucket.income) : "—"}
                            </span>
                            <span className={cn("tabular font-medium", bucket.expenses > 0 ? "text-[var(--negative)]" : "text-[var(--muted)]")}>
                              {bucket.expenses > 0 ? money(bucket.expenses) : "—"}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--line)] pt-4 min-[380px]:grid-cols-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[var(--muted)]">{incomeLabel}</p>
              <p className="tabular mt-0.5 text-sm font-semibold text-[var(--positive)]">
                {money(totals.income)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[var(--muted)]">{expensesLabel}</p>
              <p className="tabular mt-0.5 text-sm font-semibold text-[var(--negative)]">
                {money(totals.expenses)}
              </p>
            </div>
            <div className="min-w-0 min-[380px]:text-end">
              <p className="text-[11px] font-medium text-[var(--muted)]">{netLabel}</p>
              <p
                className={cn(
                  "tabular mt-0.5 text-sm font-semibold",
                  totals.net >= 0 ? "text-[var(--accent-text)]" : "text-[var(--negative)]"
                )}
              >
                {money(totals.net, true)}
              </p>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

export default IncomeExpenseChart;
