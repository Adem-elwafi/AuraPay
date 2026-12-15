import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  Clock,
  Search,
  XCircle,
  AlertTriangle,
  FlaskConical,
  WifiOff,
  LogOut,
  Moon,
  RefreshCw,
  Settings,
  Sun,
  User as UserIcon,
} from "lucide-react";
import Logo from "./brand/Logo";
import { Avatar, Badge, Kbd } from "./ui/primitives";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useTheme } from "../theme/ThemeProvider";
import { useSyncEngine } from "../services/syncEngine";
import { isDemoSession } from "./appEvents";
import { useUiStore } from "../core/store";
import { useTr } from "./useTr";
import { cn } from "../lib/cn";

export interface NavbarProps {
  onOpenMobileSidebar?: () => void;
}

const menuItem =
  "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-start text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface-2)] focus:outline-none focus-visible:bg-[var(--surface-2)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]";

const iconBtn =
  "relative grid h-9 w-9 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] transition-[color,background-color,border-color] duration-200 hover:text-[var(--text)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-2)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]";

export function Navbar({ onOpenMobileSidebar }: NavbarProps) {
  const location = useLocation();
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const tr = useTr();
  const openCommandPalette = useUiStore((s) => s.openCommandPalette);
  const openSyncDrawer = useUiStore((s) => s.openSyncDrawer);
  const { simulatedOffline } = useSyncEngine();
  const {
    user,
    notifications,
    unreadCount,
    markAllAsRead,
    clearNotifications,
    logout,
  } = useAuth();

  const [showNotifications, setShowNotifications] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  // Close notifications dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    if (showNotifications) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showNotifications]);

  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const closeAccountMenu = () => setShowAccountMenu(false);

  // Account menu: focus the first item, close on Escape or a press outside
  useEffect(() => {
    if (!showAccountMenu) return;
    accountRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!accountRef.current?.contains(e.target as Node)) setShowAccountMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setShowAccountMenu(false);
      accountTriggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showAccountMenu]);

  // Arrow keys move between menu items; Tab leaves the menu and closes it
  const handleMenuKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Tab") {
      closeAccountMenu();
      accountTriggerRef.current?.focus();
      return;
    }
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next: Record<string, number> = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    if (!(e.key in next)) return;
    e.preventDefault();
    items[next[e.key]]?.focus();
  };

  const displayName = user?.fullName || user?.username || "Membre";

  const isDemo = isDemoSession();
  const notificationsLabel = t("nav_notifications");
  const searchLabel = tr("search", { fr: "Rechercher", en: "Search", ar: "بحث" });
  const demoLabel = tr("demo_sandbox", { fr: "Bac à sable démo", en: "Demo Sandbox", ar: "بيئة تجريبية" });
  const offlineLabel = tr("offline_simulated", { fr: "Hors-ligne simulé", en: "Offline Simulated", ar: "عدم اتصال محاكى" });
  const unreadLabel = tr("unread", { fr: "non lues", en: "unread", ar: "غير مقروءة" });

  const syncCenterLabel = tr("sync_center", { fr: "Centre de synchro", en: "Sync Center", ar: "مركز المزامنة" });
  const accountMenuLabel = tr("account_menu", { fr: "Menu du compte", en: "Account menu", ar: "قائمة الحساب" });

  const getPageTitle = () => {
    switch (location.pathname) {
      case "/transactions":
        return t("nav_transactions");
      case "/transfers":
        return t("mode_p2p");
      case "/cards":
        return t("nav_cards");
      case "/budgets":
        return tr("nav_budgets", { fr: "Budgets", en: "Budgets", ar: "الميزانيات" });
      case "/analytics":
        return t("nav_analytics");
      case "/settings":
        return t("nav_settings");
      case "/profile":
        return t("nav_profile");
      default:
        return t("nav_dashboard");
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "success":
        return <CheckCircle2 className="h-4 w-4 text-[var(--positive)]" />;
      case "warning":
        return <AlertTriangle className="h-4 w-4 text-[var(--warning)]" />;
      case "danger":
        return <XCircle className="h-4 w-4 text-[var(--negative)]" />;
      default:
        return <Clock className="h-4 w-4 text-[var(--accent-text)]" />;
    }
  };

  return (
    <header
      className={cn(
        // Integrated flat workspace header (sticks inside the rounded canvas, no floating island)
        "sticky top-0 z-[var(--z-header)] border-b border-[var(--line)] bg-[var(--bg)] pt-[env(safe-area-inset-top)] md:rounded-t-[18px]"
      )}
    >
      <div className="flex h-14 w-full items-center justify-between gap-3 px-4 sm:px-6 md:h-16 lg:px-8">
        {/* Left Section: compact brand on mobile, page title */}
        <div className="flex min-w-0 items-center gap-2 md:gap-3">
          {/* Compact mark on mobile (BottomNav is the primary nav; the avatar opens the drawer). On md+ the brand lives in the frame rail. */}
          <span className="shrink-0 md:hidden">
            <Logo to="/dashboard" compact />
          </span>
          <span className="min-w-0 truncate text-base font-semibold tracking-tight text-[var(--text)] md:text-lg">
            {getPageTitle()}
          </span>
        </div>

        {/* Right Section: status pills, Global Search, Notifications & Profile */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {isDemo && (
            <span
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--warning-soft)] bg-[var(--warning-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--warning)]"
              title={demoLabel}
            >
              <FlaskConical className="h-3 w-3 shrink-0" aria-hidden />
              <span className="lg:hidden">Demo</span>
              <span className="hidden max-w-[180px] truncate whitespace-nowrap lg:inline">{demoLabel}</span>
            </span>
          )}
          {simulatedOffline && (
            <button
              type="button"
              onClick={openSyncDrawer}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--warning-soft)] bg-[var(--warning-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--warning)] transition-[background-color,border-color,color] duration-200 hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--warning)]"
              aria-label={offlineLabel}
              title={offlineLabel}
            >
              <WifiOff className="h-3 w-3 shrink-0" aria-hidden />
              <span className="hidden whitespace-nowrap lg:inline">{offlineLabel}</span>
            </button>
          )}

          {/* Command palette triggers (⌘K is handled by CommandPalette) */}
          <button
            type="button"
            onClick={openCommandPalette}
            className="hidden h-9 w-44 cursor-pointer items-center gap-2 rounded-lg border border-[var(--control-border)] bg-[var(--control-bg)] px-3 text-[var(--muted)] transition-[color,background-color,border-color] duration-200 hover:border-[var(--line-strong)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:flex lg:w-60"
            aria-label={`${searchLabel} (⌘K)`}
            aria-haspopup="dialog"
          >
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-start text-xs">{searchLabel}…</span>
            <Kbd className="text-[10px]">⌘K</Kbd>
          </button>
          <button
            type="button"
            onClick={openCommandPalette}
            className={cn(iconBtn, "sm:hidden")}
            aria-label={searchLabel}
            aria-haspopup="dialog"
          >
            <Search className="h-4 w-4" aria-hidden />
          </button>

          {/* Notifications Bell & Popover */}
          <div className="relative" ref={notifRef}>
            <button
              className={iconBtn}
              onClick={() => {
                setShowNotifications((prev) => !prev);
                if (!showNotifications && unreadCount > 0) {
                  markAllAsRead();
                }
              }}
              aria-label={`${notificationsLabel} (${unreadCount} ${unreadLabel})`}
              aria-expanded={showNotifications}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute end-2 top-2 h-2 w-2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg)]" />
              )}
            </button>

            {/* Notification Popover Dropdown */}
            {showNotifications && (
              <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4rem)] rounded-xl border border-[var(--line-strong)] bg-[var(--surface-overlay)] p-4 shadow-[var(--shadow-elevated)] animate-in fade-in slide-in-from-top-2 duration-200 z-50 text-[var(--text)] sm:absolute sm:inset-x-auto sm:top-auto sm:end-0 sm:mt-3 sm:w-84">
                <div className="mb-3 flex items-center justify-between border-b border-[var(--line)] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--text)]">
                      {notificationsLabel}
                    </span>
                    {unreadCount > 0 ? (
                      <Badge variant="accent" className="text-[10px] px-1.5 py-0.2">
                        {unreadCount} {tr("new_count", { fr: "nouv.", en: "new", ar: "جديد" })}
                      </Badge>
                    ) : (
                      <Badge variant="default" className="text-[10px] px-1.5 py-0.2">
                        {notifications.length}
                      </Badge>
                    )}
                  </div>
                  {notifications.length > 0 && (
                    <button
                      onClick={clearNotifications}
                      className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--negative)] transition-colors cursor-pointer"
                    >
                      {tr("clear_all", { fr: "Effacer tout", en: "Clear all", ar: "مسح الكل" })}
                    </button>
                  )}
                </div>

                <div className="max-h-[min(18rem,calc(100dvh-9rem))] overflow-y-auto space-y-2.5 pe-1">
                  {notifications.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[var(--muted)] font-light select-none">
                      {tr("no_notifications", {
                        fr: "Aucune notification pour le moment.",
                        en: "No notifications yet.",
                        ar: "لا توجد إشعارات حاليًا.",
                      })}
                    </div>
                  ) : (
                    notifications.map((notif) => (
                      <div
                        key={notif.id}
                        className={cn(
                          "flex gap-3 rounded-lg p-3 border transition-[color,background-color,border-color] duration-200",
                          notif.read
                            ? "border-[var(--line)] bg-[var(--surface-2)]"
                            : "border-[var(--accent-25)] bg-[var(--accent-10)]"
                        )}
                      >
                        <span className="mt-0.5 shrink-0">
                          {getNotificationIcon(notif.type)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[var(--text)] truncate">
                            {notif.title}
                          </p>
                          <p className="text-[11px] text-[var(--muted)] leading-relaxed mt-0.5">
                            {notif.message}
                          </p>
                          <span className="mt-1 block text-[10px] text-[var(--muted)]">
                            {new Date(notif.timestamp).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Desktop account menu */}
          <div className="relative hidden md:block" ref={accountRef}>
            <button
              ref={accountTriggerRef}
              type="button"
              onClick={() => setShowAccountMenu((prev) => !prev)}
              className="flex items-center gap-2 ps-1 pe-3 py-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] transition-[border-color,background-color,color] duration-200 hover:border-[var(--line-strong)] hover:bg-[var(--surface-2)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              title={accountMenuLabel}
              aria-haspopup="menu"
              aria-expanded={showAccountMenu}
            >
              <Avatar name={displayName} size={28} />
              <span className="text-xs font-semibold text-[var(--text)] max-w-[100px] truncate">{displayName}</span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 text-[var(--muted)] transition-transform duration-200 motion-reduce:transition-none",
                  showAccountMenu && "rotate-180"
                )}
                aria-hidden
              />
            </button>

            {showAccountMenu && (
              <div className="absolute end-0 top-full z-50 mt-3 w-60 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-xl border border-[var(--line-strong)] bg-[var(--surface-overlay)] p-1.5 text-[var(--text)] shadow-[var(--shadow-elevated)]">
                <div className="mb-1.5 border-b border-[var(--line)] px-3 pb-2.5 pt-1.5">
                  <p className="truncate text-xs font-semibold">{displayName}</p>
                  {user?.email && <p className="truncate text-[11px] text-[var(--muted)]">{user.email}</p>}
                </div>
                <div role="menu" aria-label={accountMenuLabel} onKeyDown={handleMenuKeyDown}>
                  <Link to="/profile" role="menuitem" onClick={closeAccountMenu} className={menuItem}>
                    <UserIcon className="h-4 w-4 text-[var(--muted)]" aria-hidden />
                    {t("nav_profile")}
                  </Link>
                  <Link to="/settings" role="menuitem" onClick={closeAccountMenu} className={menuItem}>
                    <Settings className="h-4 w-4 text-[var(--muted)]" aria-hidden />
                    {t("nav_settings")}
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeAccountMenu();
                      openSyncDrawer();
                    }}
                    className={menuItem}
                  >
                    <RefreshCw className="h-4 w-4 text-[var(--muted)]" aria-hidden />
                    {syncCenterLabel}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeAccountMenu();
                      toggleTheme();
                    }}
                    className={menuItem}
                  >
                    {theme === "dark" ? (
                      <Sun className="h-4 w-4 text-[var(--muted)]" aria-hidden />
                    ) : (
                      <Moon className="h-4 w-4 text-[var(--muted)]" aria-hidden />
                    )}
                    {theme === "dark" ? t("settings_theme_light") : t("settings_theme_dark")}
                  </button>
                  <div role="separator" className="my-1.5 h-px bg-[var(--line)]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeAccountMenu();
                      logout();
                    }}
                    className={cn(menuItem, "hover:bg-[var(--negative-15)] hover:text-[var(--negative)]")}
                  >
                    <LogOut className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
                    {t("nav_logout")}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick Avatar pill on mobile: opens the sidebar drawer (account, preferences, logout) */}
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="md:hidden grid h-10 w-10 place-items-center rounded-full border border-[var(--line)] bg-[var(--surface)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            aria-label={t("nav_open_menu")}
            aria-haspopup="dialog"
          >
            <Avatar name={displayName} className="h-8 w-8 text-xs font-bold" />
          </button>
        </div>
      </div>
    </header>
  );
}

export { Navbar as AppHeader };
export default Navbar;
