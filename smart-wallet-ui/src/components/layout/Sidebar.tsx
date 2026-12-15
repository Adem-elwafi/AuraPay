import { useEffect, useRef, useState, type ComponentType, type MouseEvent, type TouchEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  CreditCard,
  History,
  BarChart3,
  ArrowLeftRight,
  PiggyBank,
  Target,
  ChevronRight,
  Settings,
  User as UserIcon,
  LogOut,
  Plus,
  Sun,
  Moon,
  X,
} from "lucide-react";
import Logo from "../brand/Logo";
import Button from "../ui/Button";
import { Avatar, ProgressBar, Segmented } from "../ui/primitives";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { useTheme } from "../../theme/ThemeProvider";
import { formatMoney } from "../../lib/format";
import type { Language } from "../../lib/i18n";
import { cn } from "../../lib/cn";
import SyncStatusBadge from "../SyncStatusBadge";
import { useDashboardAnalyticsQuery } from "../../core/query";
import { useUiStore } from "../../core/store";
import { useTr } from "../useTr";

const getScrollBehavior = (): ScrollBehavior =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
import { usePreferences } from "../../context/PreferencesContext";

export interface SidebarProps {
  /** Icon-only rail on md+; when false the sidebar expands as an overlay above the content. */
  collapsed: boolean;
  onToggle: () => void;
  onCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavEntry {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}

// Same easing as .sw-rise so the rail, header and content move together.
const EASE = "ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:transition-none";
const FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-[var(--sidebar-text)]";
const ICON_BTN = cn(
  "grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] text-[var(--sidebar-muted)] transition-[color,background-color,border-color] duration-200 hover:border-[var(--sidebar-text)] hover:bg-[var(--sidebar-surface-hover)] hover:text-[var(--sidebar-text)] cursor-pointer",
  FOCUS
);
const SWIPE_CLOSE_PX = 70;
const LANGUAGES:{ value: Language; label: string }[] = [
  { value: "fr", label: "FR" },
  { value: "ar", label: "عربي" },
  { value: "en", label: "EN" },
];

export default function Sidebar({ collapsed, onToggle, onCollapse, mobileOpen, onCloseMobile }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, wallet, logout } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const tr = useTr();
  const { currency, monthlyBudget, discreetMode } = usePreferences();
  const asideRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);

  // Drawer swipe: `sign` points toward the start edge (left in LTR, right in RTL)
  const swipeRef = useRef<{ x: number; y: number; sign: number; axis: "x" | "y" | null; distance: number } | null>(null);
  const [dragX, setDragX] = useState(0);

  const openQuickAction = useUiStore((s) => s.openQuickAction);
  const openSyncDrawer = useUiStore((s) => s.openSyncDrawer);
  const analyticsQuery = useDashboardAnalyticsQuery({ enabled: Boolean(user) });
  const monthlySpent = analyticsQuery.data?.stats.totalExpenses ?? 0;

  // Mobile drawer: close on Escape and lock background scroll (same behaviour as BottomSheet)
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen, onCloseMobile]);

  // Expanded overlay (md+): Escape or a press anywhere outside the island folds it back into the rail.
  // The backdrop alone isn't enough: the top bar shares its z-index and is painted above it.
  useEffect(() => {
    if (collapsed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCollapse();
    };
    const onPointerDown = (e: PointerEvent) => {
      // The backdrop handles its own click, so the press is consumed instead of reaching the content.
      if (e.target === backdropRef.current) return;
      if (asideRef.current && !asideRef.current.contains(e.target as Node)) onCollapse();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [collapsed, onCollapse]);

  // Any navigation (links elsewhere, back/forward) closes the overlay and the drawer.
  useEffect(() => {
    onCollapse();
    onCloseMobile();
  }, [location.pathname, location.hash, onCollapse, onCloseMobile]);

  const handleNavClick = (e: MouseEvent, to: string) => {
    onCloseMobile();
    onCollapse();
    // Modified clicks (new tab, new window) keep the browser's behaviour
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (to === location.pathname) window.scrollTo({ top: 0, behavior: getScrollBehavior() });
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const { clientX, clientY } = e.touches[0];
    const sign = getComputedStyle(e.currentTarget).direction === "rtl" ? 1 : -1;
    swipeRef.current = e.touches.length === 1 ? { x: clientX, y: clientY, sign, axis: null, distance: 0 } : null;
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    if (!swipe) return;
    const dx = e.touches[0].clientX - swipe.x;
    const dy = e.touches[0].clientY - swipe.y;
    // Lock the axis on the first clear movement so vertical scrolling never drags the drawer
    if (!swipe.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      swipe.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (swipe.axis !== "x") return;
    swipe.distance = Math.max(0, dx * swipe.sign);
    setDragX(swipe.distance * swipe.sign);
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const shouldClose = e.type === "touchend" && (swipeRef.current?.distance ?? 0) > SWIPE_CLOSE_PX;
    swipeRef.current = null;
    setDragX(0);
    if (shouldClose) onCloseMobile();
  };

  const handleQuickAddExpense = () => {
    onCloseMobile();
    onCollapse();
    openQuickAction("expense");
    if (location.pathname !== "/dashboard") {
      navigate("/dashboard", { state: { quickAction: "expense" } });
    }
  };

  const handleOpenSyncCenter = () => {
    onCloseMobile();
    onCollapse();
    openSyncDrawer();
  };

  const cycleLanguage = () => {
    const i = LANGUAGES.findIndex((l) => l.value === language);
    setLanguage(LANGUAGES[(i + 1) % LANGUAGES.length].value);
  };

  const mainNavItems: NavEntry[] = [
    { to: "/dashboard", label: t("nav_dashboard"), icon: LayoutDashboard },
    { to: "/transactions", label: t("nav_transactions"), icon: History },
    { to: "/transfers", label: t("mode_p2p"), icon: ArrowLeftRight },
    { to: "/cards", label: t("nav_cards"), icon: CreditCard },
    { to: "/budgets", label: tr("nav_budgets", { fr: "Budgets", en: "Budgets", ar: "الميزانيات" }), icon: Target },
    { to: "/goals", label: tr("nav_goals", { fr: "Objectifs & Factures", en: "Goals & Bills", ar: "الأهداف والفواتير" }), icon: PiggyBank },
    { to: "/analytics", label: t("nav_analytics"), icon: BarChart3 },
  ];

  const secondaryNavItems: NavEntry[] = [
    { to: "/settings", label: t("nav_settings"), icon: Settings },
    { to: "/profile", label: t("nav_profile"), icon: UserIcon },
  ];

  const displayName = user?.fullName || user?.username || "Membre";

  const budgetRatio = monthlyBudget > 0 ? Math.min(100, Math.round((monthlySpent / monthlyBudget) * 100)) : 0;
  const money = (value: number) => (discreetMode ? "••••" : formatMoney(value, currency));

  const renderNavItem = ({ to, label, icon: Icon }: NavEntry, rail: boolean) => {
    const active = location.pathname === to;
    return (
      <li key={to}>
        <Link
          to={to}
          replace={active}
          onClick={(e) => handleNavClick(e, to)}
          aria-current={active ? "page" : undefined}
          aria-label={rail ? label : undefined}
          title={rail ? label : undefined}
          className={cn(
            "group relative flex h-10 items-center gap-3 rounded-lg text-[13px] font-medium transition-[color,background-color] duration-200",
            FOCUS,
            rail ? "mx-auto w-10 justify-center" : "px-3",
            active
              ? "bg-[var(--sidebar-accent-soft)] text-[var(--sidebar-accent)] font-semibold"
              : "text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-surface-hover)] hover:text-[var(--sidebar-text)]"
          )}
        >
          <Icon
            className={cn(
              "h-[18px] w-[18px] shrink-0 transition-colors duration-200",
              active ? "text-[var(--sidebar-accent)]" : "text-[var(--sidebar-muted)] group-hover:text-[var(--sidebar-text)]"
            )}
            aria-hidden
          />
          {!rail && <span className="truncate">{label}</span>}
        </Link>
      </li>
    );
  };

  const renderContent = (rail: boolean, inDrawer: boolean) => (
    <div className="flex h-full min-h-0 flex-col">
      {/* Brand row inside the coloured frame (compact monogram on the rail) */}
      <div
        className={cn(
          "flex h-16 shrink-0 items-center",
          inDrawer ? "justify-between border-b border-[var(--sidebar-border)] px-4" : rail ? "justify-center" : "px-4"
        )}
      >
        <Logo to="/dashboard" theme="dark" compact={rail} />
        {inDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            className={cn(
              "grid h-8 w-8 place-items-center rounded-lg border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] text-[var(--sidebar-muted)] transition hover:border-[var(--sidebar-text)] hover:text-[var(--sidebar-text)] cursor-pointer",
              FOCUS
            )}
            aria-label={t("close")}
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>

      <div className={cn("sidebar-scrollbar sidebar-scroll flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto py-4", rail ? "px-2" : "px-3")}>
        {/* Balance + monthly limit */}
        {!rail && (
          <div className="rounded-xl border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] p-3.5 text-[var(--sidebar-text)]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--sidebar-muted)]">{t("balance_main")}</span>
              <span className="text-[10px] font-semibold text-[var(--sidebar-muted)]">{currency}</span>
            </div>
            <p className="tabular mt-1.5 text-lg font-semibold tracking-tight text-[var(--sidebar-text)]">
              {money(wallet?.balance ?? 0)}
            </p>
            <ProgressBar value={budgetRatio} label={t("monthly_limit")} className="mt-3 !bg-[var(--sidebar-surface-hover)] !ring-[var(--sidebar-border)]" />
            <p className="tabular mt-1.5 truncate text-[10px] text-[var(--sidebar-muted)]">
              {money(monthlySpent)} {t("limit_spent_of")} {money(monthlyBudget)}
            </p>
          </div>
        )}

        {/* Quick action */}
        <Button
          variant="primary"
          size={rail ? "icon" : "md"}
          block={!rail}
          onClick={handleQuickAddExpense}
          aria-label={rail ? t("mode_expense") : undefined}
          title={rail ? t("mode_expense") : undefined}
          className={cn("rounded-lg !bg-[var(--frame-active-bg)] !text-[var(--frame-active-ink)]", rail && "mx-auto")}
        >
          <Plus className="h-4 w-4" aria-hidden />
          {!rail && <span>{t("mode_expense")}</span>}
        </Button>

        <nav aria-label={t("nav_section_main")} className="sidebar-nav flex flex-col gap-5">
          <div>
            {!rail && <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--sidebar-muted)]">{t("nav_section_main")}</p>}
            <ul className="space-y-1">{mainNavItems.map((item) => renderNavItem(item, rail))}</ul>
          </div>

          {rail && <span aria-hidden className="mx-auto h-px w-6 bg-[var(--sidebar-border)]" />}

          <div>
            {!rail && <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--sidebar-muted)]">{t("nav_section_manage")}</p>}
            <ul className="space-y-1">{secondaryNavItems.map((item) => renderNavItem(item, rail))}</ul>
          </div>
        </nav>
      </div>

      {/* Footer: sync, preferences, account */}
      <div
        className={cn(
          "sidebar-footer shrink-0 space-y-3 border-t border-[var(--sidebar-border)] py-3",
          rail ? "px-2" : "px-3",
          inDrawer && "pb-[max(env(safe-area-inset-bottom),0.75rem)]"
        )}
      >
        <div className={cn("flex", rail && "justify-center")}>
          <button
            type="button"
            onClick={handleOpenSyncCenter}
            className={cn("cursor-pointer rounded-lg", FOCUS)}
            aria-haspopup="dialog"
          >
            <SyncStatusBadge compact={rail} interactive={false} />
          </button>
        </div>

        <div className={cn("flex items-center gap-2", rail ? "flex-col" : "justify-between")}>
          {rail ? (
            <button
              type="button"
              onClick={cycleLanguage}
              className={cn(ICON_BTN, "text-[11px] font-semibold")}
              aria-label={`${t("nav_language")} : ${language.toUpperCase()}`}
              title={t("nav_language")}
            >
              {language.toUpperCase()}
            </button>
          ) : (
            <Segmented
              options={LANGUAGES}
              value={language}
              onChange={setLanguage}
              label={t("nav_language")}
              className="flex-1 !border-[var(--sidebar-border)] !bg-[var(--sidebar-surface)] [&_[role=tab]]:text-[var(--sidebar-muted)] [&_[role=tab][aria-selected=true]]:!bg-[var(--sidebar-accent-soft)] [&_[role=tab][aria-selected=true]]:!text-[var(--sidebar-accent)] [&_[role=tab][aria-selected=true]]:!border-[var(--sidebar-border)]"
            />
          )}
          <button
            type="button"
            onClick={toggleTheme}
            className={ICON_BTN}
            aria-label={t("nav_theme_toggle")}
            title={t("nav_theme_toggle")}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
          </button>
        </div>

        <div
          className={cn(
            "flex items-center gap-2 rounded-xl border border-[var(--sidebar-border)] bg-[var(--sidebar-surface)] p-1.5",
            rail && "flex-col"
          )}
        >
          <Link
            to="/profile"
            onClick={(e) => handleNavClick(e, "/profile")}
            className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-0.5", FOCUS)}
            aria-label={rail ? t("nav_profile") : undefined}
            title={rail ? displayName : undefined}
          >
            <Avatar name={displayName} size={32} className="!border-[var(--sidebar-border)] !bg-[var(--sidebar-surface-hover)] !text-[var(--sidebar-text)]" />
            {!rail && (
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-[var(--sidebar-text)]">{displayName}</span>
                <span className="block truncate text-[10px] text-[var(--sidebar-muted)]">{user?.email || t("nav_profile")}</span>
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={logout}
            className={cn(
              "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--sidebar-muted)] transition-colors hover:bg-[var(--sidebar-surface-hover)] hover:text-[var(--sidebar-text)] cursor-pointer",
              FOCUS
            )}
            aria-label={t("nav_logout")}
            title={t("nav_logout")}
          >
            <LogOut className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop / tablet: light click-away backdrop while the sidebar floats expanded above the content */}
      <div
        aria-hidden
        ref={backdropRef}
        onClick={onCollapse}
        className={cn(
          "fixed inset-0 hidden bg-black/10 transition-opacity duration-300 md:block",
          EASE,
          collapsed ? "pointer-events-none z-[var(--z-header)] opacity-0" : "z-[var(--z-sidebar)] opacity-100"
        )}
      />

      {/* Desktop / tablet: start-edge rail flush inside the coloured Wefha frame (Layout reserves the rail width).
          Expanding overlays the canvas with the same frame colour. */}
      <aside
        ref={asideRef}
        aria-label="Navigation"
        style={{ background: collapsed ? "transparent" : "var(--sidebar-bg)" }}
        className={cn(
          "sidebar-aside fixed bottom-2.5 start-2.5 top-2.5 hidden md:block lg:bottom-3 lg:start-3 lg:top-3",
          "rounded-[18px] text-[var(--sidebar-text)]",
          "transition-[width,box-shadow,background-color] duration-300",
          EASE,
          collapsed ? "z-[var(--z-header)] w-[4rem]" : "z-[var(--z-sidebar)] w-60 shadow-[var(--shadow-elevated)]"
        )}
      >
        <div className="h-full overflow-hidden rounded-[18px]">{renderContent(collapsed, false)}</div>

        {/* Edge toggle: chevron badge centred on the outer border */}
        <button
          type="button"
          onClick={onToggle}
          className={cn(
            "absolute -end-3.5 top-1/2 z-10 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--muted)] transition-[color,border-color,background-color] duration-200 hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer",
            FOCUS
          )}
          aria-label={collapsed ? t("nav_expand") : t("nav_collapse")}
          aria-expanded={!collapsed}
          title={collapsed ? t("nav_expand") : t("nav_collapse")}
        >
          <ChevronRight
            className={cn("h-4 w-4 transition-transform duration-300 rtl:-scale-x-100", EASE, !collapsed && "rotate-180")}
            aria-hidden
          />
        </button>
      </aside>

      {/* Mobile: off-canvas drawer, styled like BottomSheet (BottomNav stays the primary nav) */}
      <div
        className={cn("fixed inset-0 z-[var(--z-sheet)] md:hidden", !mobileOpen && "pointer-events-none")}
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
      >
        <div
          className={cn(
            "absolute inset-0 bg-black/60 transition-opacity duration-300",
            EASE,
            mobileOpen ? "opacity-100" : "opacity-0"
          )}
          onClick={onCloseMobile}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("nav_section_main")}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          style={{
            background: "var(--sidebar-bg)",
            ...(dragX ? { transform: `translateX(${dragX}px)`, transition: "none" } : undefined),
          }}
          className={cn(
            "absolute inset-y-0 start-0 touch-pan-y w-[18rem] max-w-[85vw] overflow-hidden rounded-e-[18px] border-e border-[var(--sidebar-border)] pt-[env(safe-area-inset-top)] text-[var(--sidebar-text)] shadow-[var(--shadow-elevated)]",
            "transition-transform duration-300",
            EASE,
            mobileOpen ? "translate-x-0" : "-translate-x-full rtl:translate-x-full"
          )}
        >
          {renderContent(false, true)}
        </div>
      </div>
    </>
  );
}
