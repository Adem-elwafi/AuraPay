import { cn } from "../../lib/cn";

export type AuraVariant = "landing" | "auth" | "app";

export interface AuraBackgroundProps {
  variant?: AuraVariant;
  className?: string;
}

/**
 * Flat neutral canvas backdrop for Landing, Auth and App layouts.
 * No radial glows, orbits or grain: the v4 FinBank/Wefha system relies on a solid --bg canvas.
 * `--aura-1` / `--aura-2` resolve to `transparent`, so themes can still opt in to a tint.
 * The `variant` prop is kept for API compatibility with existing call sites.
 */
export default function AuraBackground({ variant = "app", className }: AuraBackgroundProps) {
  return (
    <div
      aria-hidden
      data-variant={variant}
      className={cn("pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[var(--bg)]", className)}
      style={{
        backgroundImage:
          "radial-gradient(60% 40% at 50% 0%, var(--aura-1), transparent 70%), radial-gradient(40% 30% at 90% 90%, var(--aura-2), transparent 70%)",
      }}
    />
  );
}

export { AuraBackground };
