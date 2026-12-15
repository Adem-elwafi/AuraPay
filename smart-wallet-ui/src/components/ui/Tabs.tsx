import { useRef, type ComponentType, type KeyboardEvent } from "react";
import { cn } from "../../lib/cn";

export interface TabItem {
  id: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
  badge?: string | number;
}

export interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

/** Tab list with roving focus: arrows (mirrored in RTL), Home and End select a tab. */
export function Tabs({ tabs, activeTab, onChange, ariaLabel, className }: TabsProps) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  // Keeps the list reachable by keyboard when `activeTab` matches no tab
  const focusableId = tabs.some((tab) => tab.id === activeTab) ? activeTab : tabs[0]?.id;

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const rtl = e.currentTarget.closest("[dir]")?.getAttribute("dir") === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const backward = rtl ? "ArrowRight" : "ArrowLeft";

    let next: number;
    if (e.key === forward) next = (index + 1) % tabs.length;
    else if (e.key === backward) next = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    else return;

    e.preventDefault();
    buttons.current[next]?.focus();
    onChange(tabs[next].id);
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "flex w-full max-w-full min-w-0 flex-wrap gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-1 sm:flex-nowrap sm:overflow-x-auto",
        className
      )}
    >
      {tabs.map(({ id, label, icon: Icon, badge }, index) => {
        const isActive = id === activeTab;
        return (
          <button
            key={id}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={id === focusableId ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={cn(
              "flex min-w-0 flex-1 basis-[calc(50%-0.25rem)] sm:basis-auto cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-[color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] sm:px-3",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset",
              isActive
                ? "bg-[var(--accent)] font-semibold text-[var(--accent-ink)] shadow-none focus-visible:ring-[var(--accent-ink)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-3)] hover:text-[var(--text)] focus-visible:ring-[var(--accent)]"
            )}
          >
            {Icon && (
              <span className="inline-flex shrink-0" aria-hidden>
                <Icon className="h-3.5 w-3.5" />
              </span>
            )}
            <span className="truncate">{label}</span>
            {badge !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 text-[10px] font-semibold",
                  isActive ? "bg-[var(--accent-ink)] text-[var(--accent)]" : "bg-[var(--surface-3)] text-[var(--text)]"
                )}
              >
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default Tabs;
