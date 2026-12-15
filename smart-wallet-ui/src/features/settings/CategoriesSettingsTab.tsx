import { useState, type FormEvent } from "react";
import {
  Sliders,
  Plus,
  Trash2,
  Coffee,
  Utensils,
  UtensilsCrossed,
  Home,
  Zap,
  Bus,
  Car,
  Receipt,
  Layers,
  Tag,
  HeartPulse,
  ShoppingBag,
  MoreHorizontal,
  type LucideIcon,
} from "lucide-react";
import { Card, CardHeader } from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { DEFAULT_CATEGORIES, usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { cn } from "../../lib/cn";

const ICONS: Record<string, LucideIcon> = {
  Utensils,
  UtensilsCrossed,
  Coffee,
  Home,
  Zap,
  Bus,
  Car,
  Receipt,
  Layers,
  Tag,
  HeartPulse,
  ShoppingBag,
};

const BUILT_IN_IDS = new Set(DEFAULT_CATEGORIES.map((c) => c.id));

export default function CategoriesSettingsTab() {
  const { t, language } = useLanguage();
  const tr = useTr();
  const { categories, toggleCategory, addCategory, deleteCategory } = usePreferences();
  const { showToast, confirm } = useToast();

  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState("var(--accent)");

  const handleAddCategory = (e: FormEvent) => {
    e.preventDefault();
    const name = newCatName.trim();
    if (!name) return;
    addCategory({ nameFr: name, color: newCatColor });
    setNewCatName("");
    showToast({ type: "success", message: t("settings_saved") });
  };

  const handleDeleteCategory = async (id: string, label: string) => {
    const accepted = await confirm({
      title: t("delete"),
      message: `${tr("settings_delete_category_confirm", { fr: "Supprimer la catégorie", ar: "حذف التصنيف", en: "Delete the category" })} « ${label} » ?`,
      confirmLabel: t("delete"),
      variant: "danger",
    });
    if (accepted) deleteCategory(id);
  };

  const categoryName = (c: (typeof categories)[number]) =>
    language === "ar" ? c.nameAr : language === "en" ? c.nameEn : c.nameFr;

  return (
    <Card>
      <CardHeader
        title={t("settings_categories_section")}
        description={tr("settings_categories_hint", {
          fr: "Activez, désactivez ou ajoutez vos propres rubriques de dépenses quotidiennes.",
          ar: "فعّل أو عطّل أو أضف تصنيفات مصاريفك اليومية.",
          en: "Enable, disable or add your own everyday spending categories.",
        })}
        icon={Sliders}
      />

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((cat) => {
          const label = categoryName(cat);
          const Icon = ICONS[cat.icon] ?? MoreHorizontal;
          return (
            <div
              key={cat.id}
              // A disabled card is not faded as a whole: that would drop its text below AA contrast
              className={cn(
                "flex min-w-0 items-center justify-between gap-2 rounded-2xl border border-[var(--line)] p-3.5 transition",
                cat.enabled ? "bg-[var(--surface-2)]" : "border-dashed"
              )}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={cn(
                    "grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[var(--accent-ink)] shadow-none",
                    !cat.enabled && "opacity-50"
                  )}
                  style={{ backgroundColor: cat.color }}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <p
                  className={cn("min-w-0 truncate text-xs font-bold", cat.enabled ? "text-[var(--text)]" : "text-[var(--muted)]")}
                  title={label}
                >
                  {label}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleCategory(cat.id)}
                  aria-pressed={cat.enabled}
                  aria-label={label}
                  className={cn(
                    "rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer",
                    cat.enabled
                      ? "bg-[var(--positive-soft)] text-[var(--positive)] hover:brightness-95"
                      : "bg-neutral-500/20 text-[var(--text)] hover:bg-neutral-500/30"
                  )}
                >
                  {cat.enabled ? "ON" : "OFF"}
                </button>
                {!BUILT_IN_IDS.has(cat.id) && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteCategory(cat.id, label)}
                    className="p-1 text-[var(--negative)] hover:opacity-80 transition cursor-pointer"
                    title={t("delete")}
                    aria-label={`${t("delete")} ${label}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleAddCategory} className="mt-5 flex flex-wrap items-center gap-2 pt-4 border-t border-[var(--line)]">
        <input
          type="text"
          value={newCatName}
          onChange={(e) => setNewCatName(e.target.value)}
          placeholder={t("settings_category_name")}
          aria-label={t("settings_category_name")}
          className="flex-1 min-w-[200px] rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
        />
        <input
          type="color"
          value={newCatColor}
          onChange={(e) => setNewCatColor(e.target.value)}
          aria-label={tr("settings_category_color", { fr: "Couleur", ar: "اللون", en: "Colour" })}
          className="h-8 w-8 cursor-pointer rounded-lg border border-[var(--line)] bg-transparent p-0.5"
        />
        <Button type="submit" size="sm" variant="outline">
          <Plus className="h-3.5 w-3.5" /> {t("settings_add_category")}
        </Button>
      </form>
    </Card>
  );
}
