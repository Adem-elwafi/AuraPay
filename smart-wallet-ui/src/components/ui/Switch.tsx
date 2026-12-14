import { useId } from "react";
import { cn } from "../../lib/cn";

export type SwitchTone = "accent" | "warning";

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name of the switch. */
  label: string;
  /** Visible heading; with it (or `description`) the whole row is clickable. */
  title?: string;
  description?: string;
  disabled?: boolean;
  tone?: SwitchTone;
  id?: string;
  className?: string;
}

/** On/off toggle, mirrored in right-to-left layouts. */
export function Switch({
  checked,
  onChange,
  label,
  title,
  description,
  disabled = false,
  tone = "accent",
  id,
  className,
}: SwitchProps) {
  const descriptionId = useId();
  const hasText = Boolean(title || description);
  const warning = tone === "warning";

  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      aria-describedby={description ? descriptionId : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
        hasText ? "flex w-full items-center justify-between gap-3 text-start" : "inline-flex shrink-0 rounded-full",
        className
      )}
    >
      {hasText && (
        <span className="min-w-0">
          {title && <span className="block text-xs font-semibold">{title}</span>}
          {description && (
            <span id={descriptionId} className="mt-0.5 block text-[11px] text-[var(--muted)]">
              {description}
            </span>
          )}
        </span>
      )}
      <span
        aria-hidden
        className={cn(
          "flex h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors",
          !checked ? "bg-neutral-500 dark:bg-neutral-600" : warning ? "bg-amber-600" : "bg-[var(--accent)]"
        )}
      >
        <span
          className={cn(
            "h-5 w-5 rounded-full shadow transition-transform",
            // The accent is light in dark themes, where a white thumb would fade into it
            checked && !warning ? "bg-[var(--accent-ink)]" : "bg-white",
            checked ? "ltr:translate-x-5 rtl:-translate-x-5" : "translate-x-0"
          )}
        />
      </span>
    </button>
  );
}

export default Switch;
