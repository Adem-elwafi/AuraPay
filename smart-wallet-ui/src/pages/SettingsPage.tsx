import { useRef, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Settings as SettingsIcon, Sliders, Tags, Cloud, Database } from "lucide-react";
import { useTr } from "../components/useTr";
import { useLanguage } from "../context/LanguageContext";
import { cn } from "../lib/cn";
import GeneralSettingsTab from "../features/settings/GeneralSettingsTab";
import CategoriesSettingsTab from "../features/settings/CategoriesSettingsTab";
import CloudSyncSettingsTab from "../features/settings/CloudSyncSettingsTab";
import DataExportSettingsTab from "../features/settings/DataExportSettingsTab";

const TAB_IDS = ["general", "categories", "sync", "data"] as const;
type TabId = (typeof TAB_IDS)[number];

const isTabId = (value: string | null): value is TabId => TAB_IDS.includes(value as TabId);

export default function SettingsPage() {
  const { t, isRtl } = useLanguage();
  const tr = useTr();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  const param = searchParams.get("tab");
  const activeTab: TabId = isTabId(param) ? param : "general";

  const tabs = {
    general: { icon: Sliders, label: tr("settings_tab_general", { fr: "Général", ar: "عام", en: "General" }), Panel: GeneralSettingsTab },
    categories: { icon: Tags, label: tr("settings_tab_categories", { fr: "Catégories", ar: "التصنيفات", en: "Categories" }), Panel: CategoriesSettingsTab },
    sync: { icon: Cloud, label: tr("settings_tab_sync", { fr: "Cloud & Sync", ar: "السحابة والمزامنة", en: "Cloud & Sync" }), Panel: CloudSyncSettingsTab },
    data: { icon: Database, label: tr("settings_tab_data", { fr: "Données", ar: "البيانات", en: "Data" }), Panel: DataExportSettingsTab },
  };

  const selectTab = (id: TabId) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", id);
        return next;
      },
      { replace: true }
    );

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const index = TAB_IDS.indexOf(activeTab);
    const last = TAB_IDS.length - 1;
    // In right-to-left layouts the next tab sits on the left
    const forward = isRtl ? "ArrowLeft" : "ArrowRight";
    const backward = isRtl ? "ArrowRight" : "ArrowLeft";
    let target: number;
    if (e.key === forward) target = index === last ? 0 : index + 1;
    else if (e.key === backward) target = index === 0 ? last : index - 1;
    else if (e.key === "Home") target = 0;
    else if (e.key === "End") target = last;
    else return;
    e.preventDefault();
    const id = TAB_IDS[target];
    selectTab(id);
    tabRefs.current[id]?.focus();
  };

  return (
    <div className="min-w-0 space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex items-center gap-2.5 border-b border-[var(--line)] pb-5">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--accent-15)] text-[var(--accent)] border border-[var(--accent-20)]">
          <SettingsIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">{t("settings_title")}</h1>
          <p className="text-xs text-[var(--muted)]">{t("settings_subtitle")}</p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label={t("settings_title")}
        className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-1 sm:flex"
      >
        {TAB_IDS.map((id) => {
          const { icon: Icon, label } = tabs[id];
          const active = id === activeTab;
          return (
            <button
              key={id}
              ref={(node) => {
                tabRefs.current[id] = node;
              }}
              type="button"
              role="tab"
              id={`settings-tab-${id}`}
              aria-selected={active}
              aria-controls={`settings-panel-${id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => selectTab(id)}
              onKeyDown={handleKeyDown}
              className={cn(
                "flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                active ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "text-[var(--muted)] hover:text-[var(--text)]"
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Panels stay mounted so that unsaved drafts survive a tab switch */}
      {TAB_IDS.map((id) => {
        const { Panel } = tabs[id];
        return (
          <div
            key={id}
            role="tabpanel"
            id={`settings-panel-${id}`}
            aria-labelledby={`settings-tab-${id}`}
            hidden={id !== activeTab}
          >
            <Panel />
          </div>
        );
      })}
    </div>
  );
}
