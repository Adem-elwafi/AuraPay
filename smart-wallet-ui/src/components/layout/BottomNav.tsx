import { useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, History, Plus, BarChart3, Settings, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/cn";
import { useLanguage } from "../../context/LanguageContext";
import {
  jumpToDashboardSection,
  openQuickAction,
  sectionFromHash,
  useActiveDashboardSection,
} from "../appEvents";
import { getScrollBehavior } from "../../lib/scrollToAnchor";
import { useTr } from "../useTr";

export interface BottomNavProps {
  onQuickAction?: () => void;
}

export default function BottomNav({ onQuickAction }: BottomNavProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLanguage();
  const tr = useTr();
  const [activeSection, setActiveSection] = useActiveDashboardSection();
  const onDashboard = location.pathname === "/dashboard";

  // Go through the router (not history.replaceState) so useLocation updates:
  // the active tab follows, and the dashboard scrolls / opens the analytics accordion.
  const goToSection = (hash: string) => {
    if (onDashboard) {
      setActiveSection(sectionFromHash(hash));
      jumpToDashboardSection(hash, navigate);
    } else {
      navigate(`/dashboard${hash}`);
    }
  };

  const goToSettings = () => {
    const alreadyThere = location.pathname === "/settings";
    navigate("/settings", { replace: alreadyThere });
    if (alreadyThere) window.scrollTo({ top: 0, behavior: getScrollBehavior() });
  };

  const renderTab = (label: string, Icon: LucideIcon, active: boolean, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-[44px] flex-1 flex-col items-center justify-center rounded-xl py-1 transition-colors duration-200 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
        active ? "text-[var(--accent)] font-semibold" : "text-[var(--muted)] hover:text-[var(--text)]"
      )}
    >
      {active && <span aria-hidden className="absolute -top-2 h-[3px] w-6 rounded-full bg-[var(--accent)]" />}
      <Icon className="h-5 w-5 mb-1" aria-hidden />
      <span className="text-[10px] tracking-tight truncate max-w-[64px]">{label}</span>
    </button>
  );

  return (
    <nav
      aria-label={tr("nav_mobile", { fr: "Navigation mobile", en: "Mobile navigation", ar: "التنقل" })}
      className="md:hidden fixed bottom-0 inset-x-0 z-[var(--z-bottomnav)] bg-[var(--surface)]/95 backdrop-blur-md border-t border-[var(--line)]"
      style={{
        paddingBottom: "max(env(safe-area-inset-bottom), 0.75rem)",
      }}
    >
      <div className="flex items-center justify-around px-2 pt-2 pb-1 relative">
        {/* The cards section sits at the top of the dashboard, so it keeps the home tab lit */}
        {renderTab(
          t("nav_dashboard"),
          LayoutDashboard,
          onDashboard && (activeSection === "dashboard" || activeSection === "cards"),
          () => goToSection("")
        )}
        {renderTab(t("nav_transactions"), History, onDashboard && activeSection === "transactions", () =>
          goToSection("#transactions")
        )}

        {/* Raised center '+' button */}
        <div className="flex flex-col items-center justify-center flex-1 -mt-6">
          <button
            type="button"
            onClick={() => {
              if (onQuickAction) {
                onQuickAction();
              } else {
                openQuickAction("expense", location.pathname, navigate);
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

        {renderTab(t("nav_analytics"), BarChart3, onDashboard && activeSection === "analytics", () =>
          goToSection("#analytics")
        )}
        {renderTab(t("nav_settings"), Settings, location.pathname === "/settings", goToSettings)}
      </div>
    </nav>
  );
}
