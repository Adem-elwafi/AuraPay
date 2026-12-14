import type { ComponentType, ReactNode } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { cn } from "../../lib/cn";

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
    lg: "h-11 w-11 rounded-xl",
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
        "inline-flex items-center gap-2 rounded-full border border-[var(--line-strong)] bg-[var(--surface-2)] px-3 py-1 text-[12px] font-medium text-[var(--text)]",
        className
      )}
    >
      {Icon && <Icon className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden />}
      {children}
    </span>
  );
}

export interface DeltaProps {
  value: number;
  good?: boolean;
  className?: string;
}

/**
 * Quiet inline up/down delta typography (no pill box or neon glow).
 * Never relies on color alone.
 */
export function Delta({ value, good = value >= 0, className }: DeltaProps) {
  const { language } = useLanguage();
  const locale = language === "en" ? "en-US" : language === "ar" ? "ar-TN" : "fr-FR";
  const up = value >= 0;
  const isNeutral = Math.abs(value) < 0.05;
  return (
    <span
      className={cn(
        "tabular inline-flex items-center gap-0.5 text-xs font-medium",
        isNeutral ? "text-[var(--muted)]" : good ? "text-[var(--positive)]" : "text-[var(--negative)]",
        className
      )}
    >
      {up ? "↗" : "↘"} {up ? "+" : "−"}
      {Math.abs(value).toLocaleString(locale, { maximumFractionDigits: 1 })} %
    </span>
  );
}

export interface ProgressBarProps {
  value: number;
  label?: string;
  className?: string;
}

/** Thin horizontal meter without gradient or glow. */
export function ProgressBar({ value, label, className }: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, value));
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
        className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
        style={{ width: `${pct}%` }}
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

/** Architectural segmented control. */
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
      className={cn("flex gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-1", className)}
    >
      {options.map(({ value: v, label: l, icon: Icon }) => {
        const active = v === value;
        return (
          <button
            key={String(v)}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(v)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-medium transition cursor-pointer",
              active
                ? "bg-[var(--surface)] text-[var(--text)] font-semibold border border-[var(--line)]"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            )}
          >
            {Icon && <Icon className={cn("h-3.5 w-3.5", active ? "text-[var(--accent-text)]" : "text-[var(--muted)]")} aria-hidden />}
            {l}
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
    accent: "bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-25)]",
    outline: "border border-[var(--line)] text-[var(--muted)] bg-transparent",
    positive: "bg-[var(--accent-soft)] text-[var(--positive)] border border-[var(--accent-25)]",
    negative: "bg-[var(--negative-15)] text-[var(--negative)] border border-rose-500/25",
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
