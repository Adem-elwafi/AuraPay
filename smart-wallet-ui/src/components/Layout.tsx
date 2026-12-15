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
    <div className="relative min-h-dvh bg-[var(--bg)] text-[var(--text)] selection:bg-[var(--accent-20)] selection:text-[var(--text)]">
      {/* First focusable element. Focus is moved by script so the URL hash is left untouched. */}
      <a
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[var(--z-toast)] focus:rounded-lg focus:border focus:border-[var(--line-strong)] focus:bg-[var(--surface)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
      >
        {tr("skip_to_content", { fr: "Aller au contenu", en: "Skip to content", ar: "تخطَّ إلى المحتوى" })}
      </a>

      {/* Background Aura (neutral, no glow) */}
      <AuraBackground variant="app" />

      {/* Wefha hub frame: on md+ the coloured bezel cradles the rail and a rounded workspace canvas */}
      <div className="relative min-h-dvh md:bg-[var(--frame-bg)] md:p-2.5 lg:p-3">
        {/* Start-edge rail / overlay drawer, flush inside the frame */}
        <Sidebar
          collapsed={!sidebarExpanded}
          onToggle={toggleSidebarExpanded}
          onCollapse={collapseSidebar}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={closeMobileSidebar}
        />

        {/* Workspace canvas: reserves the rail width on md+; the expanded sidebar overlays it */}
        <div className="md:ps-[4.5rem]">
          <div className="relative flex min-h-dvh min-w-0 flex-col bg-[var(--bg)] md:min-h-[calc(100dvh-1.25rem)] md:rounded-[18px] lg:min-h-[calc(100dvh-1.5rem)]">
            <Navbar onOpenMobileSidebar={() => setMobileSidebarOpen(true)} />

            <main
              id="main-content"
              tabIndex={-1}
              className="min-w-0 flex-1 px-4 pb-24 pt-4 focus:outline-none sm:px-6 md:pb-10 md:pt-6 lg:px-8"
            >
              <div className="mx-auto max-w-7xl">
                {/* A page crash shows a recovery card and leaves the navigation usable */}
                <ErrorBoundary key={pathname}>{children}</ErrorBoundary>
              </div>
            </main>
          </div>
        </div>
      </div>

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
