/** Window events and session checks shared by the app chrome. */
import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { getScrollBehavior } from "../lib/scrollToAnchor";

export type QuickActionMode = "expense" | "deposit" | "p2p";

export type DashboardSection = "dashboard" | "cards" | "transactions" | "analytics";

const SECTIONS: readonly DashboardSection[] = ["dashboard", "cards", "transactions", "analytics"];

type NavigateTo = (to: string, options?: { state?: unknown; replace?: boolean }) => void;

/** The quick-action sheet lives on the dashboard: go there first if needed. */
export function openQuickAction(
  mode: QuickActionMode,
  pathname: string,
  navigate: (to: string, options?: { state?: unknown }) => void
) {
  if (pathname === "/dashboard") {
    window.dispatchEvent(new CustomEvent("open-quick-action", { detail: { mode } }));
  } else {
    // The dashboard reads this state once it has mounted.
    navigate("/dashboard", { state: { quickAction: mode } });
  }
}

export function scrollToDashboardSection(hash: string) {
  window.dispatchEvent(new CustomEvent("vaultis-scroll-to-section", { detail: { hash } }));
}

/** "#cards" → "cards"; no hash (or an unknown one) is the top of the dashboard. */
export function sectionFromHash(hash: string): DashboardSection {
  const id = hash.replace(/^#/, "");
  return SECTIONS.find((section) => section === id) ?? "dashboard";
}

/**
 * For nav items clicked while already on the dashboard. Works even when the URL doesn't change,
 * so re-tapping a tab after scrolling away still brings its section back.
 */
export function jumpToDashboardSection(hash: string, navigate: NavigateTo) {
  navigate(`/dashboard${hash}`, { replace: true });
  scrollToDashboardSection(hash);
  if (!hash) window.scrollTo({ top: 0, behavior: getScrollBehavior() });
}

/**
 * The dashboard section to highlight: follows the URL hash on each navigation,
 * then the dashboard's scroll-spy ("vaultis-active-section").
 */
export function useActiveDashboardSection() {
  const { hash, key } = useLocation();
  const [state, setState] = useState(() => ({ key, section: sectionFromHash(hash) }));

  // Adjusted during render (not in an effect) when the location changes.
  if (state.key !== key) setState({ key, section: sectionFromHash(hash) });

  const setSection = useCallback((section: DashboardSection) => setState((prev) => ({ ...prev, section })), []);

  useEffect(() => {
    const onActiveSection = (e: Event) => {
      const section = (e as CustomEvent<{ section?: DashboardSection }>).detail?.section;
      if (section && SECTIONS.includes(section)) setSection(section);
    };
    window.addEventListener("vaultis-active-section", onActiveSection);
    return () => window.removeEventListener("vaultis-active-section", onActiveSection);
  }, [setSection]);

  return [state.section, setSection] as const;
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
