import { useCallback, useEffect, useState, type ReactNode } from "react";
import Navbar from "./Navbar";
import Sidebar from "./layout/Sidebar";
import BottomNav from "./layout/BottomNav";
import AuraBackground from "./backgrounds/AuraBackground";
import PwaInstallPrompt from "./PwaInstallPrompt";
import CommandPalette from "./CommandPalette";
import SyncCenterDrawer from "./SyncCenterDrawer";

export interface LayoutProps {
  children: ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  // md+: the sidebar is an icon rail by default and expands as an overlay above the content.
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const toggleSidebar = useCallback(() => setSidebarExpanded((prev) => !prev), []);
  const collapseSidebar = useCallback(() => setSidebarExpanded(false), []);
  const closeMobileSidebar = useCallback(() => setMobileSidebarOpen(false), []);

  const [syncOpen, setSyncOpen] = useState(false);
  const closeSync = useCallback(() => setSyncOpen(false), []);
  useEffect(() => {
    const openSync = () => setSyncOpen(true);
    window.addEventListener("open-sync-center", openSync);
    return () => window.removeEventListener("open-sync-center", openSync);
  }, []);

  return (
    <div className="relative min-h-screen bg-[var(--bg)] text-[var(--text)] selection:bg-[var(--accent-20)] selection:text-[var(--accent-light)]">
      {/* Background Aura */}
      <AuraBackground variant="app" />

      {/* Floating sidebar island below the top bar (md+) and mobile drawer */}
      <Sidebar
        collapsed={!sidebarExpanded}
        onToggle={toggleSidebar}
        onCollapse={collapseSidebar}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={closeMobileSidebar}
      />

      {/* Full-width floating top bar (its own island, detached from the sidebar) */}
      <Navbar onOpenMobileSidebar={() => setMobileSidebarOpen(true)} />

      {/* Main content: fixed offset for the icon rail on md+ (rail 4.5rem + 1rem inset + 1.25rem gutter);
          the expanded sidebar floats above it, so the content never moves. */}
      <main className="min-h-screen px-4 pb-24 pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:px-6 sm:pt-[calc(env(safe-area-inset-top)+5.25rem)] md:pb-16 md:pe-6 md:ps-[6.75rem] md:pt-[calc(env(safe-area-inset-top)+6.25rem)] lg:pe-8">
        <div className="mx-auto max-w-7xl">
          {children}
        </div>
      </main>

      {/* Mobile-First Native Bottom Navigation Bar */}
      <BottomNav />

      {/* Discrete PWA Install Banner */}
      <PwaInstallPrompt />

      {/* Overlays (the palette comes last so it stacks above the drawer) */}
      <SyncCenterDrawer isOpen={syncOpen} onClose={closeSync} />
      <CommandPalette />
    </div>
  );
}
