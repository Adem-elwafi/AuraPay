import { useMemo } from "react";
import { CalendarClock, Receipt, ShieldCheck, Wallet } from "lucide-react";
import type { RecurringBill } from "../../api/types";
import { Card, CardHeader, Skeleton } from "../../components/ui";
import { Badge, ProgressBar } from "../../components/ui/primitives";
import { useTr } from "../../components/useTr";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { cn } from "../../lib/cn";
import { formatMoney } from "../../lib/format";
import { computeSafeToSpend } from "../../lib/safeToSpend";

export interface SafeToSpendCardProps {
  bills: RecurringBill[];
  loading?: boolean;
  referenceDate?: Date | string;
  className?: string;
}

type MarginStatus = "comfortable" | "tight" | "exceeded";

const STATUS_STYLES: Record<
  MarginStatus,
  { badgeClass: string; barClass: string; dotClass: string }
> = {
  comfortable: {
    badgeClass:
      "border-emerald-600/25 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
    barClass: "[&>div]:bg-emerald-600 dark:[&>div]:bg-emerald-500",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
  },
  tight: {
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

export function SafeToSpendCard({
  bills,
  loading = false,
  referenceDate,
  className,
}: SafeToSpendCardProps) {
  const { wallet } = useAuth();
  const { t } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode } = usePreferences();

  const safeToSpend = useMemo(
    () =>
      computeSafeToSpend({
        availableBalance: wallet?.balance ?? 0,
        bills,
        referenceDate,
        currency,
      }),
    [wallet?.balance, bills, referenceDate, currency]
  );

  const money = (value: number) => (discreetMode ? "••••" : formatMoney(value, currency));

  const reservedPct = useMemo(() => {
    if (safeToSpend.availableBalance <= 0) {
      return safeToSpend.upcomingBillsTotal > 0 ? 100 : 0;
    }
    return Math.min(100, Math.round((safeToSpend.upcomingBillsTotal / safeToSpend.availableBalance) * 100));
  }, [safeToSpend.availableBalance, safeToSpend.upcomingBillsTotal]);

  const status: MarginStatus =
    safeToSpend.upcomingBillsTotal > safeToSpend.availableBalance
      ? "exceeded"
      : reservedPct >= 60
        ? "tight"
        : "comfortable";

  const statusStyle = STATUS_STYLES[status];

  const statusLabel =
    status === "exceeded"
      ? tr("safe_status_exceeded", {
          fr: "Échéances supérieures au solde",
          en: "Bills exceed balance",
          ar: "الفواتير تتجاوز الرصيد",
        })
      : status === "tight"
        ? tr("safe_status_tight", {
            fr: "Marge serrée",
            en: "Tight margin",
            ar: "هامش ضيق",
          })
        : tr("safe_status_comfortable", {
            fr: "Solde confortable",
            en: "Comfortable margin",
            ar: "رصيد مريح",
          });

  const daysLabel = tr("safe_remaining_days", {
    fr: `${safeToSpend.remainingDays} j restants ce mois`,
    en: `${safeToSpend.remainingDays} days left this month`,
    ar: `${safeToSpend.remainingDays} أيام متبقية هذا الشهر`,
  });

  const billsCountLabel = tr("safe_upcoming_bills_count", {
    fr: `${safeToSpend.upcomingBillsCount} échéance(s) active(s)`,
    en: `${safeToSpend.upcomingBillsCount} active bill(s)`,
    ar: `${safeToSpend.upcomingBillsCount} فاتورة نشطة`,
  });

  if (loading) {
    return (
      <Card className={className} data-testid="safe-to-spend-card">
        <div role="status" aria-label={t("loading")}>
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      </Card>
    );
  }

  return (
    <Card className={cn("overflow-hidden", className)} data-testid="safe-to-spend-card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <CardHeader
          eyebrow={tr("safe_to_spend_eyebrow", {
            fr: "Reste à dépenser",
            en: "Safe to Spend",
            ar: "المتاح للإنفاق بأمان",
          })}
          title={tr("safe_daily_allowance_title", {
            fr: "Budget quotidien sûr",
            en: "Safe daily allowance",
            ar: "الميزانية اليومية الآمنة",
          })}
          description={tr("safe_daily_allowance_desc", {
            fr: "Calculé après réserve de vos factures récurrentes jusqu'à la fin du mois.",
            en: "Calculated after reserving upcoming active bills through month end.",
            ar: "محسوب بعد حجز الفواتير النشطة المستحقة حتى نهاية الشهر.",
          })}
          icon={ShieldCheck}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1.5 px-2.5 py-1">
            <CalendarClock className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden />
            <span>{daysLabel}</span>
          </Badge>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
              statusStyle.badgeClass
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", statusStyle.dotClass)} aria-hidden />
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Primary KPI + 3 Breakdown Metrics */}
      <div className="mt-5 grid gap-4 lg:grid-cols-12 lg:items-center">
        <div className="rounded-2xl border border-[var(--accent-25)] bg-[var(--accent-soft)] p-4 lg:col-span-5">
          <p className="text-xs font-semibold text-[var(--accent-text)]">
            {tr("safe_daily_kpi_label", {
              fr: "Allocation quotidienne sûre",
              en: "Daily safe allowance",
              ar: "المسموح اليومي الآمن",
            })}
          </p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              data-testid="safe-daily-allowance"
              className="tabular text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl"
            >
              <bdi dir="ltr">{money(safeToSpend.dailyAllowance)}</bdi>
            </span>
            <span className="text-xs font-medium text-[var(--muted)]">
              / {tr("safe_per_day", { fr: "jour", en: "day", ar: "يوم" })}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[var(--muted)]">{daysLabel}</p>
        </div>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-7">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 text-start">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
              <Wallet className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" aria-hidden />
              <span>
                {tr("safe_available_balance", {
                  fr: "Solde disponible",
                  en: "Available balance",
                  ar: "الرصيد المتاح",
                })}
              </span>
            </dt>
            <dd className="tabular mt-1.5 text-base font-bold text-[var(--text)]" data-testid="safe-available-balance">
              <bdi dir="ltr">{money(safeToSpend.availableBalance)}</bdi>
            </dd>
          </div>

          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 text-start">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
              <Receipt className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" aria-hidden />
              <span>
                {tr("safe_upcoming_bills", {
                  fr: "Factures à venir",
                  en: "Upcoming bills",
                  ar: "الفواتير القادمة",
                })}
              </span>
            </dt>
            <dd className="tabular mt-1.5 text-base font-bold text-[var(--text)]" data-testid="safe-upcoming-bills">
              <bdi dir="ltr">{money(safeToSpend.upcomingBillsTotal)}</bdi>
            </dd>
            <dd className="mt-0.5 text-[11px] font-normal text-[var(--muted)]">{billsCountLabel}</dd>
          </div>

          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 text-start">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden />
              <span>
                {tr("safe_free_balance", {
                  fr: "Solde libre",
                  en: "Free balance",
                  ar: "الرصيد الحر",
                })}
              </span>
            </dt>
            <dd
              className={cn(
                "tabular mt-1.5 text-base font-bold",
                safeToSpend.freeBalance === 0 && safeToSpend.upcomingBillsTotal > 0
                  ? "text-[var(--negative)]"
                  : "text-[var(--positive)]"
              )}
              data-testid="safe-free-balance"
            >
              <bdi dir="ltr">{money(safeToSpend.freeBalance)}</bdi>
            </dd>
          </div>
        </dl>
      </div>

      {/* Reserved Bills vs Balance Ratio Bar */}
      <div className="mt-5 border-t border-[var(--line)] pt-4">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs">
          <span className="text-start font-medium text-[var(--muted)]">
            {tr("safe_reserved_ratio", {
              fr: "Part du solde réservée aux échéances du mois",
              en: "Share of balance reserved for this month's bills",
              ar: "نسبة الرصيد المحجوزة لفواتير هذا الشهر",
            })}
          </span>
          <span className="tabular shrink-0 font-semibold text-[var(--text)]">
            <bdi dir="ltr">{reservedPct} %</bdi>
          </span>
        </div>
        <ProgressBar
          value={reservedPct}
          label={tr("safe_reserved_ratio", {
            fr: "Part du solde réservée aux échéances du mois",
            en: "Share of balance reserved for this month's bills",
            ar: "نسبة الرصيد المحجوزة لفواتير هذا الشهر",
          })}
          className={cn("h-2", statusStyle.barClass)}
        />
      </div>
    </Card>
  );
}

export default SafeToSpendCard;
