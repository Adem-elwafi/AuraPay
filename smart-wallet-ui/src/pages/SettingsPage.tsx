import { useState, type FormEvent } from "react";
import {
  Settings as SettingsIcon,
  Coins,
  Globe,
  Sliders,
  Database,
  Download,
  RefreshCw,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  FileSpreadsheet,
  FileJson,
  FlaskConical,
  RotateCcw,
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
  ShieldAlert,
  Cloud,
  CloudOff,
  type LucideIcon,
} from "lucide-react";
import { Card, CardHeader } from "../components/ui/Card";
import Button from "../components/ui/Button";
import { Badge } from "../components/ui/primitives";
import { openSyncCenter, isDemoSession } from "../components/appEvents";
import { useTr } from "../components/useTr";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";
import { DEFAULT_CATEGORIES, usePreferences, type SupportedCurrency } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { syncEngine, useSyncEngine } from "../services/syncEngine";
import { getTransactionHistory } from "../services/transaction.service";
import { db, getCurrentOwnerId } from "../lib/db";
import { resetDemoData } from "../lib/demoData";
import { formatMoney } from "../lib/format";
import { getCurrencyDecimals, parseLocalizedAmount } from "../lib/money";
import { cn } from "../lib/cn";
import { getSupabaseConfig, setCustomSupabaseConfig, clearCustomSupabaseConfig } from "../lib/supabase";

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

const INPUT_CLASS =
  "w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none";

const LABEL_CLASS = "text-xs font-bold uppercase tracking-wider text-[var(--muted)] block mb-1.5";

const choiceClass = (active: boolean) =>
  cn(
    "flex flex-col items-center justify-center p-3 rounded-2xl border text-center transition cursor-pointer",
    active
      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-2 ring-[var(--accent-20)] font-bold"
      : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--text)]"
  );

function Switch({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out",
        checked ? "bg-[var(--accent)]" : "bg-neutral-500"
      )}
    >
      <span
        className={cn(
          "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out",
          checked ? "ltr:translate-x-5 rtl:-translate-x-5" : "translate-x-0"
        )}
      />
    </button>
  );
}

function downloadFile(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Quotes a CSV cell and neutralises spreadsheet formulas (descriptions can come from other users). */
const csvCell = (value: string) => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

export default function SettingsPage() {
  const { t, language, setLanguage, isRtl } = useLanguage();
  const tr = useTr();
  const { wallet, refreshUserData } = useAuth();
  const { isOnline, hasCloudConnection, pendingCount, triggerSync } = useSyncEngine();
  const {
    currency,
    monthlyBudget,
    alertThreshold,
    discreetMode,
    categories,
    simulateOffline,
    setCurrency,
    setMonthlyBudget,
    setAlertThreshold,
    toggleDiscreetMode,
    toggleCategory,
    addCategory,
    deleteCategory,
    setSimulateOffline,
    resetPreferences,
  } = usePreferences();
  const { showToast, confirm } = useToast();
  const demo = isDemoSession();
  const symbol = currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : "$";

  // The budget is typed as a draft and committed on save
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));
  const [prevBudget, setPrevBudget] = useState(monthlyBudget);
  if (monthlyBudget !== prevBudget) {
    setPrevBudget(monthlyBudget);
    setBudgetDraft(String(monthlyBudget));
  }
  const draftValue = parseLocalizedAmount(budgetDraft);

  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState("#10b981");

  // Supabase Cloud Configuration
  const [supabaseConfig] = useState(getSupabaseConfig);
  const [inputUrl, setInputUrl] = useState(supabaseConfig.url || "");
  const [inputKey, setInputKey] = useState(supabaseConfig.anonKey || "");
  const [showSupabaseForm, setShowSupabaseForm] = useState(!supabaseConfig.isConfigured);

  const notifyError = (message: string) => showToast({ type: "error", message });

  const handleConnectSupabase = (e: FormEvent) => {
    e.preventDefault();
    if (!inputUrl.trim() || !inputKey.trim()) {
      notifyError(
        tr("settings_cloud_missing", {
          fr: "Veuillez renseigner l'URL et la clé anon de votre projet Supabase.",
          ar: "يرجى إدخال رابط مشروع Supabase والمفتاح العام.",
          en: "Enter your Supabase project URL and anon key.",
        })
      );
      return;
    }
    if (!inputUrl.startsWith("http")) {
      notifyError(
        tr("settings_cloud_bad_url", {
          fr: "L'URL Supabase doit commencer par https://",
          ar: "يجب أن يبدأ رابط Supabase بـ https://",
          en: "The Supabase URL must start with https://",
        })
      );
      return;
    }
    setCustomSupabaseConfig(inputUrl, inputKey);
  };

  const handleDisconnectSupabase = async () => {
    const accepted = await confirm({
      title: tr("settings_cloud_disconnect", { fr: "Déconnecter / Changer", ar: "قطع الاتصال / تغيير", en: "Disconnect / Change" }),
      message: tr("settings_cloud_disconnect_confirm", {
        fr: "Voulez-vous déconnecter Supabase et repasser en Mode Local Autonome ?",
        ar: "هل تريد قطع الاتصال بـ Supabase والعودة إلى الوضع المحلي؟",
        en: "Disconnect Supabase and switch back to standalone local mode?",
      }),
    });
    if (accepted) clearCustomSupabaseConfig();
  };

  const handleSaveBudget = () => {
    if (!(draftValue > 0)) {
      notifyError(t("invalid_amount_error"));
      return;
    }
    setMonthlyBudget(draftValue);
    showToast({ type: "success", message: t("settings_saved") });
  };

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

  const noTransactions = () =>
    showToast({
      type: "info",
      message: tr("settings_export_empty", {
        fr: "Aucune transaction enregistrée à exporter.",
        ar: "لا توجد معاملات لتصديرها.",
        en: "There are no transactions to export.",
      }),
    });

  const exportFailed = (err: unknown) => {
    console.error("Export error:", err);
    notifyError(
      tr("settings_export_failed", { fr: "Erreur lors de l'exportation.", ar: "تعذر تصدير البيانات.", en: "The export failed." })
    );
  };

  const today = () => new Date().toISOString().slice(0, 10);

  const handleExportCSV = async () => {
    try {
      const txs = await getTransactionHistory();
      if (!txs.length) {
        noTransactions();
        return;
      }
      const decimals = getCurrencyDecimals(currency);
      const headers = ["ID", "Date", "Type", "Amount", "Currency", "Category", "Description", "Sender", "Recipient"];
      const rows = txs.map((tx) => [
        csvCell(String(tx.id)),
        tx.timestamp,
        tx.type,
        Number(tx.amount).toFixed(decimals),
        currency,
        csvCell(tx.category || ""),
        csvCell(tx.description || ""),
        csvCell(tx.senderAccountNumber || ""),
        csvCell(tx.recipientAccountNumber || ""),
      ]);
      const csv = "﻿" + [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\n");
      downloadFile(csv, "text/csv;charset=utf-8;", `smartwallet-export-${today()}.csv`);
    } catch (err) {
      exportFailed(err);
    }
  };

  const handleExportJSON = async () => {
    try {
      const txs = await getTransactionHistory();
      const decimals = getCurrencyDecimals(currency);
      const backup = {
        app: "SmartWallet",
        version: "2.0",
        exportedAt: new Date().toISOString(),
        currency,
        wallet: wallet ? { ...wallet, balance: Number(wallet.balance).toFixed(decimals) } : null,
        transactions: txs.map((tx) => ({ ...tx, amount: Number(tx.amount).toFixed(decimals) })),
        categories,
        settings: { currency, monthlyBudget, alertThreshold, discreetMode },
      };
      downloadFile(JSON.stringify(backup, null, 2), "application/json", `smartwallet-backup-${today()}.json`);
    } catch (err) {
      exportFailed(err);
    }
  };

  const handleResetDemo = async () => {
    const accepted = await confirm({
      title: t("settings_reset_demo"),
      message: t("settings_reset_demo_confirm"),
      variant: "danger",
    });
    if (!accepted) return;
    try {
      await resetDemoData();
      await refreshUserData();
      showToast({
        type: "success",
        message: tr("settings_demo_restored", { fr: "Bac à sable Démo restauré.", ar: "تمت استعادة الوضع التجريبي.", en: "Demo sandbox restored." }),
      });
    } catch (err) {
      console.error("Demo reset error:", err);
      notifyError(tr("settings_reset_failed", { fr: "Erreur lors de la réinitialisation.", ar: "تعذرت إعادة التعيين.", en: "The reset failed." }));
    }
  };

  const handleResetPreferences = async () => {
    const accepted = await confirm({
      title: t("settings_reset_prefs"),
      message: t("settings_reset_prefs_confirm"),
    });
    if (!accepted) return;
    resetPreferences();
    showToast({ type: "success", message: t("settings_saved") });
  };

  const handleResetData = async () => {
    const accepted = await confirm({
      title: tr("settings_clear_title", { fr: "Réinitialiser les données", ar: "إعادة تعيين البيانات", en: "Reset data" }),
      message: tr("settings_clear_confirm", {
        fr: "Les transactions de cette session stockées dans ce navigateur, y compris celles non synchronisées, seront supprimées. Cette action est irréversible.",
        ar: "سيتم حذف معاملات هذه الجلسة المخزنة في المتصفح، بما فيها غير المتزامنة. لا يمكن التراجع عن هذا الإجراء.",
        en: "This session's transactions stored in this browser, including unsynced ones, will be deleted. This cannot be undone.",
      }),
      confirmLabel: t("delete"),
      variant: "danger",
    });
    if (!accepted) return;
    try {
      const ownerId = getCurrentOwnerId();
      await db.transactions.where("ownerId").equals(ownerId).delete();
      await db.sync_queue.where("ownerId").equals(ownerId).delete();
      await syncEngine.refreshPendingCount();
      await refreshUserData();
      showToast({
        type: "success",
        message: tr("settings_cleared", { fr: "Données locales réinitialisées.", ar: "تمت إعادة تعيين البيانات المحلية.", en: "Local data has been reset." }),
      });
    } catch (err) {
      console.error("Reset error:", err);
      notifyError(tr("settings_reset_failed", { fr: "Erreur lors de la réinitialisation.", ar: "تعذرت إعادة التعيين.", en: "The reset failed." }));
    }
  };

  const categoryName = (c: (typeof categories)[number]) =>
    language === "ar" ? c.nameAr : language === "en" ? c.nameEn : c.nameFr;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex items-center gap-2.5 border-b border-[var(--line)] pb-5">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--accent-15)] text-[var(--accent)] border border-[var(--accent-20)]">
          <SettingsIcon className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">{t("settings_title")}</h1>
          <p className="text-xs text-[var(--muted)]">{t("settings_subtitle")}</p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* SECTION 1: Currency & Budget */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader title={t("settings_budget_section")} eyebrow={t("settings_appearance")} icon={Coins} />
            <div className="mt-5 space-y-4">
              <div>
                <span className={LABEL_CLASS}>{t("settings_currency_label")}</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { code: "TND", desc: tr("currency_tnd", { fr: "Dinar Tunisien (3 décimales)", ar: "الدينار التونسي (3 أرقام عشرية)", en: "Tunisian Dinar (3 decimals)" }) },
                      { code: "EUR", desc: "Euro" },
                      { code: "USD", desc: tr("currency_usd", { fr: "Dollar US", ar: "الدولار الأمريكي", en: "US Dollar" }) },
                    ] satisfies { code: SupportedCurrency; desc: string }[]
                  ).map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      aria-pressed={currency === item.code}
                      onClick={() => setCurrency(item.code)}
                      className={choiceClass(currency === item.code)}
                    >
                      <span className="text-sm font-bold">{item.code}</span>
                      <span className="text-[10px] opacity-75 mt-0.5">{item.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="settings-budget" className={LABEL_CLASS}>
                  {t("settings_monthly_budget")} ({symbol})
                </label>
                <div className="relative">
                  <input
                    id="settings-budget"
                    inputMode="decimal"
                    value={budgetDraft}
                    onChange={(e) => setBudgetDraft(e.target.value)}
                    className="w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] ps-4 pe-16 py-2.5 text-sm font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    placeholder="2000"
                  />
                  <span className="absolute end-4 top-2.5 text-xs font-bold text-[var(--muted)]">{symbol}</span>
                </div>
                <p className="text-[11px] text-[var(--subtle)] mt-1">
                  {tr("settings_budget_hint", {
                    fr: "Ce montant définit la jauge de suivi des dépenses sur le tableau de bord.",
                    ar: "يحدد هذا المبلغ مؤشر متابعة المصاريف في لوحة التحكم.",
                    en: "This amount drives the spending gauge on the dashboard.",
                  })}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="settings-threshold" className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                    {t("settings_alert_threshold")}
                  </label>
                  <span className="text-xs font-extrabold text-[var(--accent)]">
                    {alertThreshold}% ({formatMoney((monthlyBudget * alertThreshold) / 100, currency)})
                  </span>
                </div>
                <input
                  id="settings-threshold"
                  type="range"
                  min="50"
                  max="100"
                  step="5"
                  value={alertThreshold}
                  onChange={(e) => setAlertThreshold(parseInt(e.target.value, 10))}
                  className="w-full accent-[var(--accent)] h-2 rounded-lg bg-[var(--surface-2)] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[var(--subtle)] mt-1">
                  <span>50%</span>
                  <span>100%</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[var(--line)] flex justify-end">
            <Button size="sm" onClick={handleSaveBudget}>
              {t("save")}
            </Button>
          </div>
        </Card>

        {/* SECTION 2: Language & Display */}
        <Card>
          <CardHeader
            title={tr("settings_display_title", { fr: "Langue & Affichage", ar: "اللغة والعرض", en: "Language & Display" })}
            eyebrow={tr("settings_display_eyebrow", { fr: "Interface & Accessibilité", ar: "الواجهة وسهولة الاستخدام", en: "Interface & Accessibility" })}
            icon={Globe}
          />
          <div className="mt-5 space-y-4">
            <div>
              <span className={LABEL_CLASS}>{t("nav_language")}</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "fr", label: "Français" },
                    { id: "ar", label: "العربية" },
                    { id: "en", label: "English" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    lang={item.id}
                    aria-pressed={language === item.id}
                    onClick={() => setLanguage(item.id)}
                    className={choiceClass(language === item.id)}
                  >
                    <span className="text-sm font-bold">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex items-center justify-between gap-2">
              <div className="space-y-0.5 pe-2">
                <div className="flex items-center gap-2">
                  {discreetMode ? (
                    <EyeOff className="h-4 w-4 text-[var(--accent)]" />
                  ) : (
                    <Eye className="h-4 w-4 text-[var(--muted)]" />
                  )}
                  <span className="text-sm font-bold text-[var(--text)]">{t("nav_discreet_mode")}</span>
                </div>
                <p className="text-xs text-[var(--muted)]">
                  {tr("settings_discreet_hint", {
                    fr: "Masque les montants (••••) pour préserver votre vie privée en public.",
                    ar: "يخفي المبالغ (••••) للحفاظ على خصوصيتك في الأماكن العامة.",
                    en: "Hides amounts (••••) to protect your privacy in public.",
                  })}
                </p>
              </div>
              <Switch checked={discreetMode} onToggle={toggleDiscreetMode} label={t("nav_discreet_mode")} />
            </div>
          </div>
        </Card>
      </div>

      {/* SECTION 3: Categories */}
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

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((cat) => {
            const label = categoryName(cat);
            const Icon = ICONS[cat.icon] ?? MoreHorizontal;
            return (
              <div
                key={cat.id}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-2xl border border-[var(--line)] p-3.5 transition",
                  cat.enabled ? "bg-[var(--surface-2)]" : "opacity-50"
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white shadow-xs"
                    style={{ backgroundColor: cat.color }}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <p className="min-w-0 truncate text-xs font-bold text-[var(--text)]" title={label}>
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
                        ? "bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25"
                        : "bg-neutral-500/20 text-[var(--muted)] hover:bg-neutral-500/30"
                    )}
                  >
                    {cat.enabled ? "ON" : "OFF"}
                  </button>
                  {!BUILT_IN_IDS.has(cat.id) && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteCategory(cat.id, label)}
                      className="p-1 text-rose-400 hover:text-rose-300 transition cursor-pointer"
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

      {/* SECTION 4: Demo Sandbox & Offline Simulator */}
      <Card>
        <CardHeader
          title={tr("settings_sandbox_title", { fr: "Bac à sable Démo & Simulateur hors-ligne", ar: "الوضع التجريبي ومحاكي عدم الاتصال", en: "Demo Sandbox & Offline Simulator" })}
          eyebrow={t("settings_offline_section")}
          icon={FlaskConical}
        />
        <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex items-center justify-between gap-3">
          <div className="pe-2">
            <p className="text-sm font-bold text-[var(--text)]">{t("settings_simulate_offline")}</p>
            <p className="text-xs text-[var(--muted)]">{t("settings_simulate_offline_hint")}</p>
          </div>
          <Switch
            checked={simulateOffline}
            onToggle={() => setSimulateOffline(!simulateOffline)}
            label={t("settings_simulate_offline")}
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={openSyncCenter}>
            <RefreshCw className="h-3.5 w-3.5" /> {t("sync_title")}
          </Button>
          {demo && (
            <Button size="sm" variant="outline" onClick={() => void handleResetDemo()}>
              <RotateCcw className="h-3.5 w-3.5" /> {t("settings_reset_demo")}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => void handleResetPreferences()}>
            <Sliders className="h-3.5 w-3.5" /> {t("settings_reset_prefs")}
          </Button>
        </div>
      </Card>

      {/* SECTION 5: Data, Export & Cloud */}
      <Card>
        <CardHeader
          title={tr("settings_data_title", { fr: "Données, Export & Statut Cloud", ar: "البيانات والتصدير وحالة السحابة", en: "Data, Export & Cloud Status" })}
          eyebrow={t("settings_demo_section")}
          icon={Database}
        />

        <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[var(--line)]">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={cn(
                  "h-10 w-10 rounded-xl grid place-items-center shrink-0",
                  supabaseConfig.isConfigured ? "bg-emerald-500/15 text-emerald-500" : "bg-amber-500/15 text-amber-500"
                )}
              >
                {supabaseConfig.isConfigured ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-bold text-[var(--text)]">
                    {tr("settings_cloud_title", { fr: "Connexion Supabase Cloud", ar: "الاتصال بسحابة Supabase", en: "Supabase Cloud Connection" })}
                  </h4>
                  <Badge variant={supabaseConfig.isConfigured ? "accent" : "outline"}>
                    {supabaseConfig.isConfigured
                      ? tr("settings_cloud_configured", { fr: "Cloud configuré", ar: "السحابة مُعدّة", en: "Cloud configured" })
                      : t("sync_local_only")}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--muted)] mt-0.5 break-all">
                  {supabaseConfig.isConfigured ? (
                    <bdi>{supabaseConfig.url}</bdi>
                  ) : (
                    tr("settings_cloud_hint", {
                      fr: "Renseignez vos 2 clés ci-dessous pour activer la sauvegarde Cloud.",
                      ar: "أدخل المفتاحين أدناه لتفعيل الحفظ السحابي.",
                      en: "Enter your two keys below to enable cloud backup.",
                    })
                  )}
                </p>
              </div>
            </div>

            {supabaseConfig.isConfigured ? (
              <Button size="sm" variant="outline" onClick={() => void handleDisconnectSupabase()} className="shrink-0 text-xs">
                {tr("settings_cloud_disconnect", { fr: "Déconnecter / Changer", ar: "قطع الاتصال / تغيير", en: "Disconnect / Change" })}
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setShowSupabaseForm((v) => !v)} className="shrink-0 text-xs">
                {showSupabaseForm
                  ? tr("settings_cloud_hide", { fr: "Masquer le formulaire", ar: "إخفاء النموذج", en: "Hide form" })
                  : tr("settings_cloud_show", { fr: "Configurer les clés", ar: "إعداد المفاتيح", en: "Configure keys" })}
              </Button>
            )}
          </div>

          {!supabaseConfig.isConfigured && showSupabaseForm && (
            <form onSubmit={handleConnectSupabase} className="mt-4 space-y-3" noValidate>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sb-url" className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                    Project URL
                  </label>
                  <input
                    id="sb-url"
                    type="url"
                    dir="ltr"
                    value={inputUrl}
                    onChange={(e) => setInputUrl(e.target.value)}
                    placeholder="https://xyzcompany.supabase.co"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="sb-key" className="block text-[11px] font-semibold text-[var(--muted)] mb-1">
                    API Key (anon)
                  </label>
                  <input
                    id="sb-key"
                    type="text"
                    dir="ltr"
                    value={inputKey}
                    onChange={(e) => setInputKey(e.target.value)}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpX..."
                    className={cn(INPUT_CLASS, "font-mono")}
                  />
                </div>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2">
                <span className="text-[11px] text-[var(--muted)]" dir="ltr">
                  supabase.com → Project Settings → API
                </span>
                <Button type="submit" size="sm" className="text-xs shrink-0">
                  <Cloud className="h-3.5 w-3.5 me-1.5" />
                  {tr("settings_cloud_enable", { fr: "Enregistrer & Activer le Cloud", ar: "حفظ وتفعيل السحابة", en: "Save & enable cloud" })}
                </Button>
              </div>
            </form>
          )}
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-[var(--text)]">
                  {tr("settings_db_status", { fr: "Statut de la base", ar: "حالة قاعدة البيانات", en: "Database status" })}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                    isOnline && hasCloudConnection ? "bg-emerald-500/15 text-emerald-500" : "bg-amber-500/15 text-amber-500"
                  )}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {isOnline && hasCloudConnection ? "Supabase Cloud" : isOnline ? "IndexedDB" : t("sync_offline")}
                </span>
              </div>
              {pendingCount > 0 && (
                <p className="text-xs font-semibold text-amber-500 mt-2">
                  {pendingCount} {t("sync_pending_count")}
                </p>
              )}
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--line)]">
              <Button size="sm" variant="outline" className="w-full text-xs" onClick={() => void triggerSync()}>
                <RefreshCw className="h-3.5 w-3.5 me-1.5" /> {t("sync_now")}
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <FileSpreadsheet className="h-4 w-4 text-[var(--accent)]" />
                <span className="text-xs font-bold text-[var(--text)]">CSV / Excel</span>
              </div>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                {tr("settings_csv_hint", {
                  fr: "Relevé de toutes vos transactions avec montants et catégories.",
                  ar: "كشف بجميع معاملاتك مع المبالغ والتصنيفات.",
                  en: "A statement of all your transactions with amounts and categories.",
                })}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--line)]">
              <Button size="sm" className="w-full text-xs" onClick={() => void handleExportCSV()}>
                <Download className="h-3.5 w-3.5 me-1.5" /> {t("export_csv")}
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <FileJson className="h-4 w-4 text-sky-400" />
                <span className="text-xs font-bold text-[var(--text)]">JSON</span>
              </div>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                {tr("settings_json_hint", {
                  fr: "Solde, historique d'opérations, catégories et préférences.",
                  ar: "الرصيد وسجل العمليات والتصنيفات والتفضيلات.",
                  en: "Balance, transaction history, categories and preferences.",
                })}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--line)]">
              <Button size="sm" variant="outline" className="w-full text-xs" onClick={() => void handleExportJSON()}>
                <Download className="h-3.5 w-3.5 me-1.5" />
                {tr("settings_json_button", { fr: "Sauvegarde JSON", ar: "نسخة JSON", en: "JSON backup" })}
              </Button>
            </div>
          </div>
        </div>

        {/* Danger Zone */}
        <div className="mt-6 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-rose-400 font-bold text-xs uppercase tracking-wider">
              <ShieldAlert className="h-4 w-4" />
              {tr("settings_danger_zone", { fr: "Zone Critique", ar: "منطقة حساسة", en: "Danger Zone" })}
            </div>
            <p className="text-xs text-[var(--muted)] mt-1">
              {tr("settings_clear_hint", {
                fr: "Vider les transactions de cette session stockées dans ce navigateur.",
                ar: "مسح معاملات هذه الجلسة المخزنة في المتصفح.",
                en: "Clear this session's transactions stored in this browser.",
              })}
            </p>
          </div>
          <Button size="sm" variant="danger" onClick={() => void handleResetData()} className="shrink-0 text-xs">
            <Trash2 className="h-3.5 w-3.5 me-1.5" />
            {tr("settings_clear_title", { fr: "Réinitialiser les données", ar: "إعادة تعيين البيانات", en: "Reset data" })}
          </Button>
        </div>
      </Card>
    </div>
  );
}
