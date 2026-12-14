import { useUiStore, type QuickActionMode } from "../core/store";

export type { QuickActionMode };

/** The quick-action sheet lives on the dashboard: go there first if needed. */
export function openQuickAction(
  mode: QuickActionMode,
  pathname: string,
  navigate: (to: string, options?: { state?: unknown }) => void
) {
  useUiStore.getState().openQuickAction(mode);
  if (pathname !== "/dashboard") {
    // The dashboard reads this state once it has mounted.
    navigate("/dashboard", { state: { quickAction: mode } });
  }
}

export function openSyncCenter() {
  useUiStore.getState().openSyncDrawer();
}

export function openCommandPalette() {
  useUiStore.getState().openCommandPalette();
}

export function isDemoSession(): boolean {
  return (
    localStorage.getItem("token") === "sw-demo-session" ||
    new URLSearchParams(window.location.search).get("demo") === "true"
  );
}
