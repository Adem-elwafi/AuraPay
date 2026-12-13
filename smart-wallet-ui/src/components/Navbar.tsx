import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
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
} from "lucide-react";
import Logo from "./brand/Logo";
import { Avatar, Badge, Kbd } from "./ui/primitives";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useTheme } from "../theme/ThemeProvider";
import { useSyncEngine } from "../services/syncEngine";
import { isDemoSession, openCommandPalette, openSyncCenter } from "./appEvents";
import { useTr } from "./useTr";
import { cn } from "../lib/cn";

export interface NavbarProps {
  onOpenMobileSidebar?: () => void;
}

const iconBtn =
  "relative grid h-9 w-9 place-items-center rounded-xl border border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] transition-colors duration-200 hover:text-[var(--text)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-3)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";

export function Navbar({ onOpenMobileSidebar }: NavbarProps) {
  const location = useLocation();
  const { t } = useLanguage();
  const { theme } = useTheme();
  const tr = useTr();
  const { simulatedOffline } = useSyncEngine();
  const {
    user,
    notifications,
    unreadCount,
    markAllAsRead,
    clearNotifications,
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

  const navigate = useNavigate();
  const displayName = user?.fullName || user?.username || "Membre";

  const isDemo = isDemoSession();
  const notificationsLabel = t("nav_notifications");
  const searchLabel = tr("search", { fr: "Rechercher", en: "Search", ar: "بحث" });
  const demoLabel = tr("demo_sandbox", { fr: "Bac à sable démo", en: "Demo Sandbox", ar: "بيئة تجريبية" });
  const offlineLabel = tr("offline_simulated", { fr: "Hors-ligne simulé", en: "Offline Simulated", ar: "عدم اتصال محاكى" });
  const unreadLabel = tr("unread", { fr: "non lues", en: "unread", ar: "غير مقروءة" });

  const getPageTitle = () => {
    if (location.pathname === "/settings") return t("nav_settings");
    if (location.pathname === "/profile") return t("nav_profile");
    if (location.hash === "#transactions") return t("nav_transactions");
    if (location.hash === "#cards") return t("nav_cards");
    if (location.hash === "#analytics") return t("nav_analytics");
    return t("nav_dashboard");
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "success":
        return <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />;
      case "warning":
        return <AlertTriangle className="h-4 w-4 text-amber-400" />;
      case "danger":
        return <XCircle className="h-4 w-4 text-rose-400" />;
      default:
        return <Clock className="h-4 w-4 text-[var(--accent)]" />;
    }
  };

  return (
    <header
      className={cn(
        // Full-width island; the sidebar island floats below it (insets match Sidebar)
        "fixed inset-x-0 top-0 z-[var(--z-header)] pointer-events-none px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]",
        "md:px-4 md:pt-[calc(env(safe-area-inset-top)+1rem)]"
      )}
    >
      <div className="pointer-events-auto flex h-[3.75rem] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)]/95 ps-3 pe-2.5 shadow-xs backdrop-blur-md md:ps-4">
        {/* Left Section: brand, page title */}
        <div className="flex min-w-0 items-center gap-3">
          {/* Compact mark on mobile (BottomNav is the primary nav; the avatar opens the drawer) */}
          <span className="md:hidden">
            <Logo to="/dashboard" compact />
          </span>
          <span className="hidden shrink-0 md:block">
            <Logo to="/dashboard" theme={theme === "dark" ? "dark" : "light"} />
          </span>

          {/* Desktop page title */}
          <span aria-hidden className="hidden h-5 w-px bg-[var(--line)] md:block" />
          <h1 className="hidden truncate text-sm font-semibold tracking-tight text-[var(--text)] md:block">
            {getPageTitle()}
          </h1>
        </div>

        {/* Right Section: status pills, Global Search, Notifications & Profile */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {isDemo && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-25)] bg-[var(--accent-soft)] px-2 py-1 text-[10px] font-bold text-[var(--accent-text)]"
              title={demoLabel}
            >
              <FlaskConical className="h-3 w-3 shrink-0" aria-hidden />
              <span className="lg:hidden">Demo</span>
              <span className="hidden whitespace-nowrap lg:inline">{demoLabel}</span>
            </span>
          )}
          {simulatedOffline && (
            <button
              type="button"
              onClick={openSyncCenter}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-700 hover:bg-amber-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:text-amber-300"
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
            className="hidden h-9 w-44 cursor-pointer items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 text-[var(--muted)] transition hover:border-[var(--line-strong)] hover:text-[var(--text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:flex lg:w-64"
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
                <span className="absolute end-2 top-2 h-2 w-2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg)] animate-pulse" />
              )}
            </button>

            {/* Notification Popover Dropdown */}
            {showNotifications && (
              <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+5rem)] rounded-3xl border border-[var(--line-strong)] bg-[var(--surface)] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-2xl animate-in fade-in slide-in-from-top-2 duration-200 z-50 text-[var(--text)] sm:absolute sm:inset-x-auto sm:top-auto sm:end-0 sm:mt-3 sm:w-84">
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
                      className="text-[11px] font-medium text-[var(--muted)] hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      {tr("clear_all", { fr: "Effacer tout", en: "Clear all", ar: "مسح الكل" })}
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto space-y-2.5 pe-1">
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
                          "flex gap-3 rounded-2xl p-3 border transition-all duration-200",
                          notif.read
                            ? "border-[var(--line)] bg-[var(--surface-2)] opacity-80"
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
                          <span className="mt-1 block text-[10px] text-[var(--muted)] opacity-75">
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

          {/* Desktop User Profile Pill (Quixotic style) */}
          <button
            type="button"
            onClick={() => navigate("/profile")}
            className="hidden md:flex items-center gap-2 ps-1 pe-3 py-1 rounded-full border border-[var(--line)] bg-[var(--surface-2)] hover:border-[var(--accent)] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            title={t("nav_profile")}
          >
            <Avatar name={displayName} size={28} />
            <span className="text-xs font-semibold text-[var(--text)] max-w-[100px] truncate">{displayName}</span>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--muted)]" />
          </button>

          {/* Quick Avatar pill on mobile: opens the sidebar drawer (account, preferences, logout) */}
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="md:hidden grid h-10 w-10 place-items-center rounded-full border border-[var(--line)] bg-[var(--surface-2)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
