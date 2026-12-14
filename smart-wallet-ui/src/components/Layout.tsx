import { useCallback, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import Sidebar from "./layout/Sidebar";
import BottomNav from "./layout/BottomNav";
import AuraBackground from "./backgrounds/AuraBackground";
import PwaInstallPrompt from "./PwaInstallPrompt";
import CommandPalette from "./CommandPalette";
import SyncCenterDrawer from "./SyncCenterDrawer";
import { useTr } from "./useTr";
import { ErrorBoundary } from "./ui";
import { useUiStore } from "../core/store";

export interface LayoutProps {
  children: ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const tr = useTr();
  const { pathname } = useLocation();
  // md+: the sidebar is an icon rail by default and expands as an overlay above the content.
  const sidebarExpanded = useUiStore((s) => s.sidebarExpanded);
  const toggleSidebarExpanded = useUiStore((s) => s.toggleSidebarExpanded);
  const setSidebarExpanded = useUiStore((s) => s.setSidebarExpanded);
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore((s) => s.setMobileSidebarOpen);
  const syncDrawerOpen = useUiStore((s) => s.syncDrawerOpen);
  const closeSyncDrawer = useUiStore((s) => s.closeSyncDrawer);

  const collapseSidebar = useCallback(() => setSidebarExpanded(false), [setSidebarExpanded]);
  const closeMobileSidebar = useCallback(() => setMobileSidebarOpen(false), [setMobileSidebarOpen]);

  return (
    <div className="relative min-h-screen bg-[var(--bg)] text-[var(--text)] selection:bg-[var(--accent-20)] selection:text-[var(--text)]">
      {/* First focusable element. Focus is moved by script so the URL hash is left untouched. */}
      <a
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[var(--z-toast)] focus:rounded-xl focus:border focus:border-[var(--line-strong)] focus:bg-[var(--surface)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--text)] focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
      >
        {tr("skip_to_content", { fr: "Aller au contenu", en: "Skip to content", ar: "تخطَّ إلى المحتوى" })}
      </a>

      {/* Background Aura */}
      <AuraBackground variant="app" />

      {/* Floating sidebar island below the top bar (md+) and mobile drawer */}
      <Sidebar
        collapsed={!sidebarExpanded}
        onToggle={toggleSidebarExpanded}
        onCollapse={collapseSidebar}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={closeMobileSidebar}
      />

      {/* Full-width floating top bar (its own island, detached from the sidebar) */}
      <Navbar onOpenMobileSidebar={() => setMobileSidebarOpen(true)} />

      {/* Main content: fixed offset for the icon rail on md+ (rail 4.5rem + 1rem inset + 1.25rem gutter);
          the expanded sidebar floats above it, so the content never moves. */}
      <main id="main-content" tabIndex={-1} className="min-h-screen focus:outline-none px-4 pb-24 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:px-6 sm:pt-[calc(env(safe-area-inset-top)+5.25rem)] md:pb-16 md:pe-6 md:ps-[6.75rem] md:pt-[calc(env(safe-area-inset-top)+6.25rem)] lg:pe-8">
        <div className="mx-auto max-w-7xl">
          {/* A page crash shows a recovery card and leaves the navigation usable */}
          <ErrorBoundary key={pathname}>{children}</ErrorBoundary>
        </div>
      </main>

      {/* Mobile-First Native Bottom Navigation Bar */}
      <BottomNav />

      {/* Discrete PWA Install Banner */}
      <PwaInstallPrompt />

      {/* Overlays (the palette comes last so it stacks above the drawer) */}
      <SyncCenterDrawer isOpen={syncDrawerOpen} onClose={closeSyncDrawer} />
      <CommandPalette />
    </div>
  );
}
