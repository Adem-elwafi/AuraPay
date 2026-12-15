import { useContext, type ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import LanguageContext from "../../context/LanguageContext";
import { cn } from "../../lib/cn";

export type AlertVariant = "info" | "success" | "warning" | "danger";

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  role?: "status" | "alert";
  className?: string;
}

const VARIANTS = {
  info: { icon: Info, role: "status", classes: "border-[var(--line-strong)] bg-[var(--surface-2)] text-[var(--text)]" },
  success: {
    icon: CheckCircle2,
    role: "status",
    classes: "border-[var(--positive-soft)] bg-[var(--positive-soft)] text-[var(--positive)]",
  },
  warning: {
    icon: AlertTriangle,
    role: "alert",
    classes: "border-[var(--warning-soft)] bg-[var(--warning-soft)] text-[var(--warning)]",
  },
  danger: { icon: AlertCircle, role: "alert", classes: "border-[var(--negative-soft)] bg-[var(--negative-soft)] text-[var(--negative)]" },
} as const;

/** Inline banner. Warnings and errors are announced immediately, the rest politely. */
export function Alert({ variant = "info", title, children, action, onDismiss, role, className }: AlertProps) {
  const language = useContext(LanguageContext);
  const { icon: Icon, role: defaultRole, classes } = VARIANTS[variant];

  return (
    <div role={role ?? defaultRole} className={cn("flex items-start gap-3 rounded-xl border px-4 py-3", classes, className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 text-start">
        {title && <p className="text-sm font-semibold">{title}</p>}
        <div className="text-xs">{children}</div>
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={language?.t("close") ?? "Fermer"}
          className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg transition-[background-color,color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[var(--surface-3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

export default Alert;
