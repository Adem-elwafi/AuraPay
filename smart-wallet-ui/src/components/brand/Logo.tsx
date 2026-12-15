import { Link, type LinkProps } from "react-router-dom";
import { cn } from "../../lib/cn";

export interface LogoProps {
  to?: LinkProps["to"];
  compact?: boolean;
  className?: string;
  theme?: "light" | "dark";
}

const VMark = (
  <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className="h-6 w-6">
    <path
      d="M7.5 8.5L16 24.5L24.5 8.5"
      stroke="currentColor"
      strokeWidth="3.6"
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
  </svg>
);

export default function Logo({ to = "/", compact = false, className, theme = "light" }: LogoProps) {
  const isDark = theme === "dark";

  return (
    <Link
      to={to}
      className={cn("flex select-none items-center gap-3", className)}
      aria-label="Vaultis SmartWallet - Accueil"
    >
      <span
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-lg",
          isDark
            ? "bg-[var(--frame-active-bg)] text-[var(--frame-active-ink)]"
            : "bg-[var(--accent)] text-[var(--accent-ink)]"
        )}
      >
        {VMark}
      </span>

      {!compact && (
        <div className="flex flex-col">
          <span
            className={cn(
              "font-display text-[17px] font-extrabold leading-none tracking-tight",
              isDark ? "text-[var(--frame-text)]" : "text-[var(--text)]"
            )}
          >
            VAULTIS
          </span>
          <span
            className={cn(
              "mt-1 text-[9px] font-semibold uppercase tracking-[0.2em]",
              isDark ? "text-[var(--frame-muted)]" : "text-[var(--accent-text)]"
            )}
          >
            Smart Wallet
          </span>
        </div>
      )}
    </Link>
  );
}

export { Logo };
