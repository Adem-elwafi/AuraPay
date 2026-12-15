import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/cn";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  label?: string;
  ariaLabel: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  id?: string;
  className?: string;
  disabled?: boolean;
}

/** Native select styled like TextField. */
export function Select({ label, ariaLabel, options, value, onChange, id, className, disabled }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;

  return (
    <div className={className}>
      {label && (
        <label htmlFor={selectId} className="mb-1 block text-xs font-semibold text-[var(--muted)]">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          aria-label={ariaLabel}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            "h-11 w-full min-w-0 cursor-pointer appearance-none rounded-xl border border-[var(--control-border)] bg-[var(--control-bg)] ps-3.5 pe-10 text-[15px] text-[var(--text)] shadow-none transition-[color,background-color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
            "focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none focus:ring-3 focus:ring-[var(--accent-15)]",
            "disabled:cursor-not-allowed disabled:opacity-50"
          )}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute end-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
          aria-hidden
        />
      </div>
    </div>
  );
}

export default Select;
