import { useEffect, useId, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { formatMoney, formatShortDate } from "../../lib/format";
import { usePreferences } from "../../context/PreferencesContext";
import { useLanguage } from "../../context/LanguageContext";
import { useTr } from "../../components/useTr";

export interface FlowPoint {
  date: string;
  /** Net change for that day (inflows - outflows). */
  net: number;
  /** End-of-day balance when the source already provides it; otherwise nets are accumulated. */
  balance?: number;
}

export interface FlowChartProps {
  points: FlowPoint[];
  currency?: string;
  onSelectPoint?: (point: FlowPoint) => void;
}

const DEFAULT_H = 240;
const PAD = { top: 16, right: 12, bottom: 28, left: 60 };

/** "Nice" tick step for a 0->max axis with ~3 intervals. */
function niceStep(max: number): number {
  const raw = max / 3;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  const candidate = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw);
  return candidate || 50;
}

/**
 * Single-series chart of the end-of-day balance (or accumulated net flow when no balance is given).
 * Crosshair + tooltip on hover/touch, and click to inspect day calculation details.
 */
export default function FlowChart({ points, currency = "TND", onSelectPoint }: FlowChartProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: DEFAULT_H });
  const width = size.width;
  const H = size.height > 0 ? size.height : DEFAULT_H;
  const padLeft = width > 0 && width < 360 ? 58 : PAD.left;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      setSize({
        width: el.clientWidth,
        height: el.clientHeight || DEFAULT_H,
      });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      setSize({
        width: Math.round(entry.contentRect.width),
        height: Math.round(entry.contentRect.height) || DEFAULT_H,
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [hover, setHover] = useState<number | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const { discreetMode } = usePreferences();
  const { isRtl } = useLanguage();
  const tr = useTr();
  const symbol = currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : currency === "USD" ? "$" : currency;
  const money = (value: number) =>
    discreetMode ? "••••" : formatMoney(value, currency, undefined, { signed: true });
  const gid = `flow-${useId().replace(/:/g, "")}`;

  const { series, x, y, ticks, line, area } = useMemo(() => {
    if (!points || points.length === 0) {
      return {
        series: [],
        x: () => 0,
        y: () => 0,
        ticks: [0, 50, 100],
        line: "",
        area: "",
      };
    }

    let run = 0;
    const series: (FlowPoint & { cum: number })[] = [];
    for (const p of points) {
      const net = Number.isFinite(p.net) ? p.net : 0;
      const balance = typeof p.balance === "number" && Number.isFinite(p.balance) ? p.balance : undefined;
      if (balance === undefined) run += net;
      series.push({ ...p, net, cum: balance ?? run });
    }
    const lo = Math.min(0, ...series.map((s) => s.cum));
    const hiRaw = Math.max(10, ...series.map((s) => s.cum));
    const step = niceStep(hiRaw - lo);
    const hi = Math.ceil(hiRaw / step) * step;
    const ticks: number[] = [];
    for (let t = Math.floor(lo / step) * step; t <= hi + 1e-6; t += step) ticks.push(t);

    const innerW = Math.max(10, width - padLeft - PAD.right);
    const innerH = Math.max(40, H - PAD.top - PAD.bottom);
    const x = (i: number) =>
      padLeft + (series.length <= 1 ? innerW / 2 : (i / (series.length - 1)) * innerW);
    const yRange = hi - ticks[0] || 1;
    const y = (v: number) => PAD.top + (1 - (v - ticks[0]) / yRange) * innerH;

    const line = series
      .map((s, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(s.cum).toFixed(1)}`)
      .join(" ");
    const area = `${line} L${x(series.length - 1)},${y(ticks[0])} L${x(0)},${y(ticks[0])} Z`;

    return { series, x, y, ticks, line, area };
  }, [points, width, H, padLeft]);

  const indexAt = (clientX: number, rect: DOMRect) => {
    const innerW = Math.max(10, width - padLeft - PAD.right);
    const i = Math.round(((clientX - rect.left - padLeft) / innerW) * (series.length - 1));
    return Math.max(0, Math.min(series.length - 1, i));
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (series.length === 0) return;
    if (tooltipRef.current?.contains(e.target as Node)) return;
    setHover(indexAt(e.clientX, e.currentTarget.getBoundingClientRect()));
  };

  // On touch, pointerleave fires right after pointerup - before click - so hiding there would
  // null `hover` and swallow the tap. Touch keeps the tooltip until the next tap instead.
  const onLeave = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "touch") setHover(null);
  };

  const select = (i: number | null) => {
    if (i != null && series[i]) onSelectPoint?.(series[i]);
  };

  // SVG click resolves the day from the click position itself, so it never depends on hover state.
  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    if (series.length === 0) return;
    select(indexAt(e.clientX, e.currentTarget.getBoundingClientRect()));
  };

  const labelEvery = Math.max(1, Math.ceil(series.length / (width < 520 ? 3 : 6)));
  const h = hover != null && series[hover] ? series[hover] : null;
  const last = series[series.length - 1];

  return (
    <div
      ref={ref}
      className="relative h-[clamp(180px,30dvh,240px)] w-full min-w-0 select-none"
      onPointerMove={onMove}
      onPointerDown={onMove}
      onPointerLeave={onLeave}
    >
      {width > 0 && series.length > 0 && last && (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`${tr("flow_cumulative", { fr: "Solde cumulé", ar: "الرصيد التراكمي", en: "Cumulative balance" })} : ${money(last.cum)} · ${series.length} ${tr("flow_days", { fr: "jours", ar: "يوم", en: "days" })}`}
          style={{ direction: "ltr" }}
          onClick={handleSvgClick}
          className="block touch-pan-y cursor-pointer"
        >
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.12" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={padLeft}
                x2={width - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke={t === 0 ? "var(--line-strong)" : "var(--line)"}
                strokeDasharray={t === 0 ? undefined : "3 4"}
              />
              <text
                x={padLeft - 8}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
                fontSize={width < 360 ? "10" : "11"}
                fill="var(--muted)"
                className="tabular"
              >
                {discreetMode ? "••••" : `${t.toLocaleString("fr-FR")} ${symbol}`}
              </text>
            </g>
          ))}

          {series.map((s, i) =>
            i % labelEvery === 0 || i === series.length - 1 ? (
              <text
                key={`${s.date}-${i}`}
                x={x(i)}
                y={H - 8}
                textAnchor={i === 0 ? "start" : i === series.length - 1 ? "end" : "middle"}
                fontSize="11"
                fill="var(--muted)"
              >
                {formatShortDate(s.date)}
              </text>
            ) : null
          )}

          <path d={area} fill={`url(#${gid})`} />
          <path
            d={line}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.75"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          <circle
            cx={x(series.length - 1)}
            cy={y(last.cum)}
            r="3.5"
            fill="var(--accent)"
            stroke="var(--surface)"
            strokeWidth="1.5"
          />

          {h && (
            <g pointerEvents="none">
              <line
                x1={x(hover!)}
                x2={x(hover!)}
                y1={PAD.top}
                y2={H - PAD.bottom}
                stroke="var(--line-strong)"
              />
              <circle
                cx={x(hover!)}
                cy={y(h.cum)}
                r="4.5"
                fill="var(--accent)"
                stroke="var(--surface)"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
      )}

      {h && width > 0 && (
        <div
          ref={tooltipRef}
          role="button"
          tabIndex={0}
          onClick={() => select(hover)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              select(hover);
            }
          }}
          className="absolute top-2 z-10 w-[200px] max-w-[calc(100%-0.5rem)] cursor-pointer rounded-xl border border-[var(--line-strong)] bg-[var(--surface-overlay)] px-3.5 py-2.5 text-[12px] text-[var(--text)] shadow-[var(--shadow-elevated)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          style={{
            left: Math.max(4, Math.min(x(hover!) - 100, width - Math.min(200, width - 8) - 4)),
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-[var(--text)]">{formatShortDate(h.date)}</p>
            <span className="text-[10px] font-medium text-[var(--accent-text)]">{tr("flow_details", { fr: "Détails", ar: "التفاصيل", en: "Details" })}</span>
          </div>
          <div className="mt-1.5 flex justify-between gap-4 text-[var(--muted)]">
            <span>{tr("flow_day_net", { fr: "Flux du jour", ar: "تدفق اليوم", en: "Day's flow" })}</span>
            <span className="tabular font-semibold text-[var(--text)]">
              {money(h.net)}
            </span>
          </div>
          <div className="mt-0.5 flex justify-between gap-4 text-[var(--muted)]">
            <span>{tr("flow_cumulative", { fr: "Solde cumulé", ar: "الرصيد التراكمي", en: "Cumulative balance" })}</span>
            <span className="tabular font-semibold text-[var(--accent-text)]">
              {money(h.cum)}
            </span>
          </div>
          <div className="mt-1 border-t border-[var(--line)] pt-1 text-center text-[10px] text-[var(--muted)]">
            {tr("flow_click_hint", { fr: "Cliquer pour le calcul détaillé", ar: "انقر لعرض تفاصيل الحساب", en: "Click for the detailed breakdown" })}
          </div>
        </div>
      )}
    </div>
  );
}

export { FlowChart };
