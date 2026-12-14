import { createElement, isValidElement, useContext, type ComponentType, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import LanguageContext from "../../context/LanguageContext";
import { cn } from "../../lib/cn";
import Button from "./Button";

export interface SkeletonProps {
  className?: string;
  "aria-hidden"?: boolean;
}

/** Pulsing placeholder block; size it with `className`. */
export function Skeleton({ className, "aria-hidden": ariaHidden = true }: SkeletonProps) {
  return (
    <div
      aria-hidden={ariaHidden}
      className={cn("animate-pulse rounded-lg bg-[var(--surface-3)] motion-reduce:animate-none", className)}
    />
  );
}

type IconType = ComponentType<{ className?: string }>;

export interface EmptyStateProps {
  /** A rendered node, or an icon component such as a lucide icon. */
  icon?: ReactNode | IconType;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

function renderIcon(icon: ReactNode | IconType): ReactNode {
  // Lucide icons are forwardRef objects rather than functions
  const isComponent =
    typeof icon === "function" ||
    (typeof icon === "object" && icon !== null && "$$typeof" in icon && !isValidElement(icon));
  return isComponent ? createElement(icon as IconType, { className: "h-6 w-6" }) : (icon as ReactNode);
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-4 py-8 text-center", className)}>
      {icon && (
        <span className="text-[var(--muted)]" aria-hidden>
          {renderIcon(icon)}
        </span>
      )}
      <p className="text-sm font-semibold text-[var(--text)]">{title}</p>
      {description && <p className="max-w-sm text-xs text-[var(--muted)]">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  title: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({ title, message, onRetry, retryLabel, className }: ErrorStateProps) {
  const language = useContext(LanguageContext);

  return (
    <div role="alert" className={cn("flex flex-col items-center gap-2 px-4 py-8 text-center", className)}>
      <AlertTriangle className="h-6 w-6 text-[var(--negative)]" aria-hidden />
      <p className="text-sm font-semibold text-[var(--text)]">{title}</p>
      {message && <p className="max-w-sm text-xs text-[var(--muted)]">{message}</p>}
      {onRetry && (
        <Button type="button" variant="subtle" size="sm" className="mt-2" onClick={onRetry}>
          {retryLabel ?? language?.t("retry") ?? "Réessayer"}
        </Button>
      )}
    </div>
  );
}

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}

/** Page title block. Renders the page's `<h1>`, so use it once per page. */
export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="min-w-0 text-start">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text)] sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-[var(--muted)]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
