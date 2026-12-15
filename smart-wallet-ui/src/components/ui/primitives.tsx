import type { ComponentType, ReactNode } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { cn } from "../../lib/cn";
import { formatMoneyParts } from "../../lib/format";

export type Tone = "accent" | "negative" | "neutral";
export type Size = "sm" | "md" | "lg";

export interface IconTileProps {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  tone?: Tone;
  size?: Size;
  className?: string;
}

/** Subtle neutral hairline square holding an icon. tone: accent | negative | neutral */
export function IconTile({ icon: Icon, tone = "accent", size = "md", className }: IconTileProps) {
  const tones: Record<Tone, string> = {
    accent: "bg-[var(--surface-2)] text-[var(--accent-text)] border-[var(--line)]",
    negative: "bg-[var(--surface-2)] text-[var(--negative)] border-[var(--line)]",
    neutral: "bg-[var(--surface-2)] text-[var(--muted)] border-[var(--line)]",
  };
  const sizes: Record<Size, string> = {
    sm: "h-8 w-8 rounded-lg",
    md: "h-9 w-9 rounded-lg",
    lg: "h-11 w-11 rounded-lg",
  };
  return (
    <span className={cn("grid shrink-0 place-items-center border", tones[tone], sizes[size], className)}>
      <Icon className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden />
    </span>
  );
}

export interface PillProps {
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  children: ReactNode;
  className?: string;
}

/** Clean pill used for small labels. */
export function Pill({ icon: Icon, children, className }: PillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)]",
        className
      )}
    >
      {Icon && <Icon className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden />}
      {children}
    </span>
  );
}

export interface MoneyValueProps {
  value: number;
  currency?: string;
  locale?: string;
  signed?: boolean;
  className?: string;
  integerClassName?: string;
  fractionClassName?: string;
  compact?: boolean;
}

/** Split-decimal money rendering for crisp scanability (TND millimes). */
export function MoneyValue({
  value,
  currency,
  locale,
  signed = false,
  className,
  integerClassName,
  fractionClassName,
  compact = false,
}: MoneyValueProps) {
  const parts = formatMoneyParts(value, currency, locale, { signed });
  const fraction = `${parts.decimalSeparator}${parts.decimal}`;
  return (
    <span dir="ltr" className={cn("tabular inline-flex items-baseline whitespace-nowrap", className)}>
      {parts.sign ? <span className="me-[0.1em]">{parts.sign}</span> : null}
      {parts.currencyBefore && parts.currency ? (
        <span className={cn("me-[0.25em] text-[0.68em] font-semibold opacity-75", fractionClassName)}>
          {parts.currency}
        </span>
      ) : null}
      <span className={cn("font-bold tracking-[-0.025em]", integerClassName)}>{parts.integer}</span>
      <span className={cn(compact ? "ms-[0.02em] text-[0.62em] font-semibold opacity-72" : "ms-[0.04em] text-[0.68em] font-semibold opacity-75", fractionClassName)}>
        {fraction}
        {!parts.currencyBefore && parts.currency ? ` ${parts.currency}` : ""}
      </span>
    </span>
  );
}

export interface DeltaProps {
  value: number;
  good?: boolean;
  className?: string;
}

/**
 * Quiet inline directional indicator (arrow + sign + colour for redundancy). No border, no pill.
 */
export function Delta({ value, good = value >= 0, className }: DeltaProps) {
  const { language } = useLanguage();
  const locale = language === "en" ? "en-US" : language === "ar" ? "ar-TN" : "fr-FR";
  const up = value >= 0;
  const isNeutral = Math.abs(value) < 0.05;
  return (
    <span
      className={cn(
        "tabular inline-flex items-center gap-1 text-[11px] font-semibold",
        isNeutral ? "text-[var(--muted)]" : good ? "text-[var(--positive)]" : "text-[var(--negative)]",
        className
      )}
    >
      <span aria-hidden>{isNeutral ? "·" : up ? "↗" : "↘"}</span>
      <span>{up ? "+" : "−"}{Math.abs(value).toLocaleString(locale, { maximumFractionDigits: 1 })} %</span>
    </span>
  );
}

export type ProgressTone = "accent" | "positive" | "warning" | "negative";

export interface ProgressBarProps {
  value: number;
  label?: string;
  className?: string;
  tone?: ProgressTone;
}

/** Flat meter: solid fill, no gradient or glow. */
export function ProgressBar({ value, label, className, tone = "accent" }: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, value));
  const tones: Record<ProgressTone, string> = {
    accent: "bg-[var(--accent)]",
    positive: "bg-[var(--positive)]",
    warning: "bg-[var(--warning)]",
    negative: "bg-[var(--negative)]",
  };
  return (
    <div
      className={cn("h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]", className)}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-500", tones[tone])}
        style={{ width: pct + "%" }}
      />
    </div>
  );
}

export interface AvatarProps {
  name: string;
  size?: number;
  className?: string;
}

/** Crisp solid initials avatar. */
export function Avatar({ name, size = 32, className }: AvatarProps) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full border border-[var(--line-strong)] bg-[var(--surface-3)] font-semibold text-[var(--text)]",
        className
      )}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden
    >
      {initials || "SW"}
    </span>
  );
}

export interface SegmentOption<T extends string | number = string> {
  value: T;
  label: string;
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}

export interface SegmentedProps<T extends string | number = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
  className?: string;
}

/** Crisp flat segmented control (container-safe: tabs shrink and truncate inside the well). */
export function Segmented<T extends string | number = string>({
  options,
  value,
  onChange,
  label,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "@container/seg flex w-full max-w-full min-w-0 items-stretch gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-1",
        className
      )}
    >
      {options.map(({ value: v, label: l, icon: Icon }) => {
        const active = v === value;
        return (
          <button
            key={String(v)}
            type="button"
            role="tab"
            aria-selected={active}
            title={l}
            onClick={() => onChange(v)}
            className={cn(
              "flex min-w-0 flex-1 items-center justify-center gap-1 @[300px]/seg:gap-1.5 rounded-md px-1.5 py-1.5 text-[11px] @[300px]/seg:px-3 @[300px]/seg:text-[12px] font-medium transition-[color,background-color,border-color] duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--surface-2)]",
              active
                ? "bg-[var(--surface)] text-[var(--text)] font-semibold border border-[var(--line)]"
                : "border border-transparent text-[var(--muted)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"
            )}
          >
            {Icon && (
              <Icon
                className={cn(
                  "h-3 w-3 @[300px]/seg:h-3.5 @[300px]/seg:w-3.5 shrink-0",
                  active ? "text-[var(--accent-text)]" : "text-[var(--muted)]"
                )}
                aria-hidden
              />
            )}
            <span className="min-w-0 truncate">{l}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface StatProps {
  label: ReactNode;
  value: ReactNode;
  subtext?: ReactNode;
  delta?: number;
  good?: boolean;
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  className?: string;
}

/** Stat display metric with optional inline delta. */
export function Stat({ label, value, subtext, delta, good, icon: Icon, className }: StatProps) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--muted)]">{label}</span>
        {Icon && <Icon className="h-4 w-4 text-[var(--muted)]" aria-hidden />}
      </div>
      <div className="flex items-baseline gap-2.5">
        <span className="tabular text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl">
          {value}
        </span>
        {typeof delta === "number" && <Delta value={delta} good={good} />}
      </div>
      {subtext && <p className="text-xs text-[var(--muted)]">{subtext}</p>}
    </div>
  );
}

export type BadgeVariant = "default" | "accent" | "outline" | "positive" | "negative";

export interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

/** Subtle bordered tag. */
export function Badge({ variant = "default", children, className }: BadgeProps) {
  const variants: Record<BadgeVariant, string> = {
    default: "bg-[var(--surface-2)] text-[var(--muted)] border border-[var(--line)]",
    accent: "bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-20)]",
    outline: "border border-[var(--line)] text-[var(--muted)] bg-transparent",
    positive: "bg-[var(--positive-soft)] text-[var(--positive)] border border-[var(--positive-soft)]",
    negative: "bg-[var(--negative-soft)] text-[var(--negative)] border border-[var(--negative-soft)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium",
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export interface KbdProps {
  children: ReactNode;
  className?: string;
}

/** Keyboard shortcut badge. */
export function Kbd({ children, className }: KbdProps) {
  return (
    <kbd
      className={cn(
        "inline-flex items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-3)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--muted)] font-mono",
        className
      )}
    >
      {children}
    </kbd>
  );
}

export type GaugeTone = "positive" | "warning" | "negative" | "accent";

export interface ArcGaugeProps {
  value: number;
  max?: number;
  label?: string;
  statusLabel?: string;
  statusTone?: GaugeTone;
  size?: number;
  className?: string;
}

const GAUGE_STROKE: Record<GaugeTone, string> = {
  positive: "var(--positive)",
  warning: "var(--warning)",
  negative: "var(--negative)",
  accent: "var(--accent)",
};

const GAUGE_TEXT: Record<GaugeTone, string> = {
  positive: "text-[var(--positive)]",
  warning: "text-[var(--warning)]",
  negative: "text-[var(--negative)]",
  accent: "text-[var(--accent-text)]",
};

/** FinBank semi-circular gauge: flat track, solid stroke, percentage centred in the arc. */
export function ArcGauge({
  value,
  max = 100,
  label,
  statusLabel,
  statusTone = "accent",
  size = 176,
  className,
}: ArcGaugeProps) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const pct = Math.round(ratio * 100);
  const arc = "M 18 90 A 72 72 0 0 1 162 90";
  return (
    <div
      className={cn("flex min-w-0 max-w-full flex-col items-center", className)}
      role="meter"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      aria-valuetext={statusLabel ? `${pct}% - ${statusLabel}` : `${pct}%`}
    >
      <div className="relative max-w-full" style={{ width: size, aspectRatio: "180 / 100" }}>
        <svg viewBox="0 0 180 100" className="h-full w-full" aria-hidden>
          <path d={arc} fill="none" strokeWidth={16} strokeLinecap="butt" stroke="var(--surface-3)" />
          {ratio > 0 && (
            <path
              d={arc}
              fill="none"
              strokeWidth={16}
              strokeLinecap="butt"
              stroke={GAUGE_STROKE[statusTone]}
              pathLength={100}
              strokeDasharray={`${ratio * 100} 100`}
            />
          )}
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center leading-none">
          <span className="tabular text-2xl font-bold text-[var(--text)]">{pct}%</span>
          {label && <span className="mt-1 max-w-full truncate px-4 text-[11px] text-[var(--muted)]">{label}</span>}
        </div>
      </div>
      {statusLabel && (
        <span className={cn("mt-2 text-xs font-semibold", GAUGE_TEXT[statusTone])}>{statusLabel}</span>
      )}
    </div>
  );
}

export type StatusTone = "positive" | "warning" | "negative" | "info" | "neutral";

export interface StatusDotProps {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}

const DOT_BG: Record<StatusTone, string> = {
  positive: "bg-[var(--positive)]",
  warning: "bg-[var(--warning)]",
  negative: "bg-[var(--negative)]",
  info: "bg-[var(--info)]",
  neutral: "bg-[var(--subtle)]",
};

/** Quiet inline status: small dot + label (no pill, no border). */
export function StatusDot({ tone = "neutral", children, className }: StatusDotProps) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]", className)}>
      <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT_BG[tone])} />
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}
