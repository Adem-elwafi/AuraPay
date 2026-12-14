import { useState, type ComponentType } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeftRight,
  BarChart3,
  CreditCard,
  History,
  LayoutDashboard,
  LayoutGrid,
  PiggyBank,
  Plus,
  Settings,
  Target,
  User,
} from "lucide-react";
import { cn } from "../../lib/cn";
import { useLanguage } from "../../context/LanguageContext";
import { useUiStore } from "../../core/store";
import BottomSheet from "../ui/BottomSheet";
import { useTr } from "../useTr";

const getScrollBehavior = (): ScrollBehavior =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

export interface BottomNavProps {
  onQuickAction?: () => void;
}

interface NavEntry {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";
const TAB = cn(
  "relative flex min-h-[44px] flex-1 flex-col items-center justify-center rounded-xl py-1 transition-colors duration-200 cursor-pointer select-none",
  FOCUS
);
const tabColor = (active: boolean) =>
  active ? "text-[var(--accent-text)] font-semibold" : "text-[var(--muted)] hover:text-[var(--text)]";

function TabContent({ label, icon: Icon, active }: Omit<NavEntry, "to"> & { active: boolean }) {
  return (
    <>
      {active && <span aria-hidden className="absolute -top-2 h-[3px] w-6 rounded-full bg-[var(--accent)]" />}
      <Icon className="h-5 w-5 mb-1" aria-hidden />
      <span className="text-[10px] tracking-tight truncate max-w-[64px]">{label}</span>
    </>
  );
}

export default function BottomNav({ onQuickAction }: BottomNavProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLanguage();
  const tr = useTr();
  const openQuickAction = useUiStore((s) => s.openQuickAction);
  const [moreOpen, setMoreOpen] = useState(false);

  // Any navigation (including back/forward) closes the sheet. Adjusted during render, not in an effect.
  const [locationKey, setLocationKey] = useState(location.key);
  if (locationKey !== location.key) {
    setLocationKey(location.key);
    setMoreOpen(false);
  }

  const moreItems: NavEntry[] = [
    { to: "/transfers", label: t("mode_p2p"), icon: ArrowLeftRight },
    { to: "/cards", label: t("nav_cards"), icon: CreditCard },
    { to: "/goals", label: tr("nav_goals", { fr: "Objectifs & Factures", en: "Goals & Bills", ar: "الأهداف والفواتير" }), icon: PiggyBank },
    { to: "/analytics", label: t("nav_analytics"), icon: BarChart3 },
    { to: "/profile", label: t("nav_profile"), icon: User },
    { to: "/settings", label: t("nav_settings"), icon: Settings },
  ];
  const moreActive = moreItems.some((item) => item.to === location.pathname);
  const moreLabel = tr("nav_more", { fr: "Explorer", en: "More", ar: "المزيد" });

  /** Re-tapping the current page brings it back to the top. */
  const scrollTopIfCurrent = (to: string) => {
    if (location.pathname === to) window.scrollTo({ top: 0, behavior: getScrollBehavior() });
  };

  const renderTab = ({ to, label, icon }: NavEntry) => {
    const active = location.pathname === to;
    return (
      <Link
        to={to}
        replace={active}
        onClick={() => scrollTopIfCurrent(to)}
        aria-current={active ? "page" : undefined}
        className={cn(TAB, tabColor(active))}
      >
        <TabContent label={label} icon={icon} active={active} />
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label={tr("nav_mobile", { fr: "Navigation mobile", en: "Mobile navigation", ar: "التنقل" })}
        className="md:hidden fixed bottom-0 inset-x-0 z-[var(--z-bottomnav)] bg-[var(--surface)]/95 backdrop-blur-md border-t border-[var(--line)]"
        style={{
          paddingBottom: "max(env(safe-area-inset-bottom), 0.75rem)",
        }}
      >
        <div className="flex items-center justify-around px-2 pt-2 pb-1 relative">
          {renderTab({ to: "/dashboard", label: t("nav_dashboard"), icon: LayoutDashboard })}
          {renderTab({ to: "/transactions", label: t("nav_transactions"), icon: History })}

          {/* Raised center '+' button */}
          <div className="flex flex-col items-center justify-center flex-1 -mt-6">
            <button
              type="button"
              onClick={() => {
                if (onQuickAction) {
                  onQuickAction();
                } else {
                  openQuickAction("expense");
                  if (location.pathname !== "/dashboard") {
                    navigate("/dashboard", { state: { quickAction: "expense" } });
                  }
                }
              }}
              aria-label={tr("nav_quick_action", { fr: "Action rapide : dépense ou entrée", en: "Quick action: expense or income", ar: "إجراء سريع: مصروف أو دخل" })}
              className="group relative flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm ring-4 ring-[var(--surface)] hover:brightness-110 active:scale-95 transition-all duration-200 cursor-pointer"
            >
              <Plus className="h-5 w-5 transition-transform duration-200 group-hover:rotate-90" aria-hidden />
            </button>
            <span className="text-[10px] font-semibold text-[var(--text)] mt-1 tracking-tight">
              {tr("nav_new", { fr: "Nouveau", en: "New", ar: "جديد" })}
            </span>
          </div>

          {renderTab({ to: "/budgets", label: tr("nav_budgets", { fr: "Budgets", en: "Budgets", ar: "الميزانيات" }), icon: Target })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={cn(TAB, tabColor(moreActive))}
          >
            <TabContent label={moreLabel} icon={LayoutGrid} active={moreActive} />
          </button>
        </div>
      </nav>

      {/* Outside <nav>: its backdrop blur would trap the sheet's fixed positioning */}
      <BottomSheet isOpen={moreOpen} onClose={() => setMoreOpen(false)} title={moreLabel}>
        <ul className="grid grid-cols-2 gap-3">
          {moreItems.map(({ to, label, icon: Icon }) => {
            const active = location.pathname === to;
            return (
              <li key={to}>
                <Link
                  to={to}
                  replace={active}
                  onClick={() => {
                    setMoreOpen(false);
                    scrollTopIfCurrent(to);
                  }}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-[72px] flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-center text-xs font-semibold transition-colors",
                    FOCUS,
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                      : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--line-strong)]"
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                  <span>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </BottomSheet>
    </>
  );
}
