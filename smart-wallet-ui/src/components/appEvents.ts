/** Window events and session checks shared by the app chrome. */

export type QuickActionMode = "expense" | "deposit" | "p2p";

/** The quick-action sheet lives on the dashboard: go there first if needed. */
export function openQuickAction(mode: QuickActionMode, pathname: string, navigate: (to: string) => void) {
  const open = () => window.dispatchEvent(new CustomEvent("open-quick-action", { detail: { mode } }));
  if (pathname === "/dashboard") {
    open();
  } else {
    navigate("/dashboard");
    window.setTimeout(open, 120);
  }
}

export function openSyncCenter() {
  window.dispatchEvent(new CustomEvent("open-sync-center"));
}

export function openCommandPalette() {
  window.dispatchEvent(new CustomEvent("open-command-palette"));
}

export function isDemoSession(): boolean {
  return (
    localStorage.getItem("token") === "sw-demo-session" ||
    new URLSearchParams(window.location.search).get("demo") === "true"
  );
}
