import type { ComponentType, ElementType, HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export type CardVariant = "default" | "hero" | "tinted";

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  className?: string;
  children?: ReactNode;
  variant?: CardVariant;
}

/** Flat hairline surface panel (1px border, no shadow, no gradients). */
export function Card({ as: Tag = "section", className, children, variant = "default", ...props }: CardProps) {
  return (
    <Tag
      className={cn(
        "relative min-w-0 overflow-hidden rounded-xl border border-[var(--line)] p-5 shadow-none sm:p-6",
        "bg-[var(--surface)] text-[var(--text)]",
        variant === "hero" && "bg-[var(--surface)]",
        variant === "tinted" && "bg-[var(--surface-2)]",
        className
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}

export interface CardHeaderProps {
  eyebrow?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  action?: ReactNode;
  className?: string;
  titleAs?: ElementType;
  children?: ReactNode;
}

/** Eyebrow + title (+ optional icon, description and right-side action). */
export function CardHeader({
  eyebrow,
  title,
  description,
  icon: Icon,
  action,
  className,
  titleAs: H = "h2",
  children,
}: CardHeaderProps) {
  if (children && !title && !eyebrow) {
    return <div className={cn("flex items-start justify-between gap-4 mb-4", className)}>{children}</div>;
  }

  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 sm:gap-4", className)}>
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        {title && (
          <H className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[var(--text)] sm:text-[16px]">
            {Icon && <Icon className="h-4 w-4 shrink-0 text-[var(--muted)]" aria-hidden />}
            <span className="min-w-0">{title}</span>
          </H>
        )}
        {description && <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">{description}</p>}
        {children}
      </div>
      {action && <div className="min-w-0 max-w-full shrink-0">{action}</div>}
    </div>
  );
}

export interface CardContentProps extends HTMLAttributes<HTMLDivElement> {
  className?: string;
  children?: ReactNode;
}

export function CardContent({ className, children, ...props }: CardContentProps) {
  return (
    <div className={cn("mt-4", className)} {...props}>
      {children}
    </div>
  );
}

export interface CardFooterProps extends HTMLAttributes<HTMLDivElement> {
  className?: string;
  children?: ReactNode;
}

export function CardFooter({ className, children, ...props }: CardFooterProps) {
  return (
    <div
      className={cn("mt-6 flex items-center justify-between border-t border-[var(--line)] pt-4", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export interface CardActionProps extends HTMLAttributes<HTMLButtonElement> {
  children?: ReactNode;
  className?: string;
}

/** Quiet text action link ("Manage", "View all"). */
export function CardAction({ children, className, ...props }: CardActionProps) {
  return (
    <button
      className={cn(
        "rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--muted)] transition-[color,background-color] duration-200 hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export default Card;
