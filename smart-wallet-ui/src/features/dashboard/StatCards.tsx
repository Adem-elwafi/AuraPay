import { ArrowDownLeft, ArrowUpRight, PiggyBank, type LucideIcon } from "lucide-react";
import { Delta, MoneyValue } from "../../components/ui/primitives";
import { usePreferences } from "../../context/PreferencesContext";
import { cn } from "../../lib/cn";
import Sparkline from "./Sparkline";

export interface StatItem {
  key: string;
  label: string;
  value: number;
  delta: number;
  trend: number[];
  icon?: LucideIcon;
}

export interface StatCardsProps {
  stats: StatItem[];
  className?: string;
}

/** For spending, a decrease is good news - flip the delta's sentiment. */
const GOOD_WHEN_DOWN = new Set(["spending", "expenses"]);

const META: Record<string, { icon: LucideIcon; stroke: string }> = {
  income: { icon: ArrowDownLeft, stroke: "var(--positive)" },
  spending: { icon: ArrowUpRight, stroke: "var(--negative)" },
  savings: { icon: PiggyBank, stroke: "var(--accent)" },
};

/**
 * Unified KPI panel: 1 primary hero metric + 2 compact secondary metrics
 * separated by crisp 1px hairlines (no decorative icon boxes, pills, gradients, or shadows).
 */
export default function StatCards({ stats, className }: StatCardsProps) {
  const { currency, discreetMode } = usePreferences();
  const [hero, ...secondary] = stats;

  if (!hero) return null;

  const isGood = (s: StatItem) => (GOOD_WHEN_DOWN.has(s.key) ? s.delta <= 0 : s.delta >= 0);
  const heroMeta = META[hero.key] ?? META.income;
  const HeroIcon = hero.icon ?? heroMeta.icon;

  return (
    <section
      aria-label="Key metrics"
      className={cn(
        "grid overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] md:grid-cols-12",
        className
      )}
    >
      <article className="flex min-w-0 flex-col justify-between border-b border-[var(--line)] p-5 sm:p-6 md:col-span-7 md:border-b-0 md:border-e">
        <div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <HeroIcon className="h-4 w-4 shrink-0 text-[var(--muted)]" aria-hidden />
              <p className="truncate text-xs font-medium text-[var(--muted)]">{hero.label}</p>
            </div>
            <Delta value={hero.delta} good={isGood(hero)} />
          </div>
          <p className="mt-3 tabular text-3xl font-semibold tracking-tight text-[var(--text)] sm:text-[34px]">
            {discreetMode ? "••••" : <MoneyValue value={hero.value} currency={currency} />}
          </p>
        </div>

        <Sparkline
          data={hero.trend}
          height={56}
          className="mt-5 w-full"
          strokeColor={heroMeta.stroke}
        />
      </article>

      {secondary.length > 0 && (
        <div className="flex min-w-0 flex-col divide-y divide-[var(--line)] md:col-span-5">
          {secondary.map((s) => {
            const meta = META[s.key] ?? { icon: ArrowUpRight, stroke: "var(--accent)" };
            const Icon = s.icon ?? meta.icon;
            return (
              <article key={s.key} className="flex min-w-0 flex-1 flex-col justify-center p-4 sm:px-5 sm:py-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" aria-hidden />
                    <p className="truncate text-xs font-medium text-[var(--muted)]">{s.label}</p>
                  </div>
                  <Delta value={s.delta} good={isGood(s)} />
                </div>
                <p className="mt-2 tabular text-lg font-semibold tracking-tight text-[var(--text)] sm:text-xl">
                  {discreetMode ? "••••" : <MoneyValue value={s.value} currency={currency} compact />}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export { StatCards };
