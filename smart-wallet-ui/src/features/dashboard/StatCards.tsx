import type { LucideIcon } from "lucide-react";
import { Delta } from "../../components/ui/primitives";
import { formatMoney } from "../../lib/format";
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

/** For spending, a decrease is good news — flip the delta's sentiment. */
const GOOD_WHEN_DOWN = new Set(["spending", "expenses"]);

/**
 * Unified asymmetric KPI panel: 1 primary hero metric + 2 compact secondary metrics
 * separated by crisp 1px hairlines (no decorative icon boxes, pill badges, or shadows).
 */
export default function StatCards({ stats, className }: StatCardsProps) {
  const { currency, discreetMode } = usePreferences();
  const [hero, ...secondary] = stats;

  if (!hero) return null;

  const isGood = (s: StatItem) => (GOOD_WHEN_DOWN.has(s.key) ? s.delta <= 0 : s.delta >= 0);

  return (
    <section
      aria-label="Key metrics"
      className={cn(
        "grid overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] md:grid-cols-12",
        className
      )}
    >
      {/* Primary Hero Metric */}
      <article className="flex flex-col justify-between p-5 sm:p-6 md:col-span-7 border-b md:border-b-0 md:border-e border-[var(--line)]">
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--muted)]">{hero.label}</p>
            <Delta value={hero.delta} good={isGood(hero)} />
          </div>
          <p className="tabular mt-2 text-3xl sm:text-[34px] font-semibold tracking-tight text-[var(--text)]">
            {discreetMode ? "••••" : formatMoney(hero.value, currency)}
          </p>
        </div>

        <Sparkline
          data={hero.trend}
          className="mt-5 w-full"
          strokeColor={hero.key === "spending" ? "var(--negative)" : "var(--accent)"}
        />
      </article>

      {/* Secondary Stacked Metrics */}
      {secondary.length > 0 && (
        <div className="flex flex-col justify-center divide-y divide-[var(--line)] md:col-span-5">
          {secondary.map((s) => (
            <article key={s.key} className="flex flex-1 flex-col justify-center p-4 sm:px-5 sm:py-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--muted)]">{s.label}</p>
                <Delta value={s.delta} good={isGood(s)} />
              </div>
              <p className="tabular mt-1.5 text-xl font-semibold tracking-tight text-[var(--text)]">
                {discreetMode ? "••••" : formatMoney(s.value, currency)}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export { StatCards };
