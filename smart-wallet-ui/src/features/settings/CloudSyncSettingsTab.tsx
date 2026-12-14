import { useState, type FormEvent } from "react";
import { RefreshCw, Cloud, CloudOff, WifiOff } from "lucide-react";
import { Card, CardHeader } from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { Badge } from "../../components/ui/primitives";
import { openSyncCenter } from "../../components/appEvents";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { useSyncEngine } from "../../services/syncEngine";
import { cn } from "../../lib/cn";
import { getSupabaseConfig, setCustomSupabaseConfig, clearCustomSupabaseConfig } from "../../lib/supabase";
import { Switch } from "./GeneralSettingsTab";

const INPUT_CLASS =
  "w-full min-w-0 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none";

export default function CloudSyncSettingsTab() {
  const { t } = useLanguage();
  const tr = useTr();
  const { isOnline, hasCloudConnection, pendingCount, triggerSync } = useSyncEngine();
  const { simulateOffline, setSimulateOffline } = usePreferences();
  const { showToast, confirm } = useToast();

  // Supabase Cloud Configuration
  const [supabaseConfig] = useState(getSupabaseConfig);
  const [devCloudEnabled, setDevCloudEnabled] = useState<boolean>(
    () => typeof window !== "undefined" && localStorage.getItem("sw_dev_cloud_mode") === "true"
  );
  const [inputUrl, setInputUrl] = useState(supabaseConfig.url || "");
  const [inputKey, setInputKey] = useState(supabaseConfig.anonKey || "");
  const [showSupabaseForm, setShowSupabaseForm] = useState(!supabaseConfig.isConfigured);

  const devModeLabel = tr("settings_cloud_dev_mode", {
    fr: "Mode Développeur / Auto-hébergement",
    en: "Developer / Self-Host mode",
    ar: "وضع المطور / الاستضافة الذاتية",
  });

  const handleToggleDevCloud = () => {
    const next = !devCloudEnabled;
    setDevCloudEnabled(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("sw_dev_cloud_mode", String(next));
    }
    if (next && !supabaseConfig.isConfigured) {
      setShowSupabaseForm(true);
    }
  };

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

  return (
    <div className="space-y-6">
      {/* Supabase connection */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                "h-10 w-10 rounded-xl grid place-items-center shrink-0",
                supabaseConfig.isConfigured
                  ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                  : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
              )}
            >
              {supabaseConfig.isConfigured ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[var(--text)]">
                  {tr("settings_cloud_title", { fr: "Connexion Supabase Cloud", ar: "الاتصال بسحابة Supabase", en: "Supabase Cloud Connection" })}
                </h2>
                <Badge variant={supabaseConfig.isConfigured ? "accent" : "outline"}>
                  {supabaseConfig.isConfigured
                    ? tr("settings_cloud_configured", { fr: "Cloud configuré", ar: "السحابة مُعدّة", en: "Cloud configured" })
                    : t("sync_local_only")}
                </Badge>
              </div>
              <p className="text-xs text-[var(--muted)] mt-0.5 break-all">
                {supabaseConfig.isConfigured ? (
                  <bdi>{supabaseConfig.url}</bdi>
                ) : devCloudEnabled ? (
                  tr("settings_cloud_hint", {
                    fr: "Renseignez vos 2 clés ci-dessous pour activer la sauvegarde Cloud.",
                    ar: "أدخل المفتاحين أدناه لتفعيل الحفظ السحابي.",
                    en: "Enter your two keys below to enable cloud backup.",
                  })
                ) : (
                  tr("settings_cloud_dev_hint", {
                    fr: "Activez le mode Développeur / Auto-hébergement pour configurer vos propres clés Supabase.",
                    ar: "فعّل وضع المطور / الاستضافة الذاتية لإعداد مفاتيح Supabase الخاصة بك.",
                    en: "Enable Developer / Self-Host mode to configure your own Supabase keys.",
                  })
                )}
              </p>
            </div>
          </div>

          {supabaseConfig.isConfigured ? (
            <Button size="sm" variant="outline" onClick={() => void handleDisconnectSupabase()} className="shrink-0 text-xs">
              {tr("settings_cloud_disconnect", { fr: "Déconnecter / Changer", ar: "قطع الاتصال / تغيير", en: "Disconnect / Change" })}
            </Button>
          ) : devCloudEnabled ? (
            <Button size="sm" variant="outline" onClick={() => setShowSupabaseForm((v) => !v)} className="shrink-0 text-xs">
              {showSupabaseForm
                ? tr("settings_cloud_hide", { fr: "Masquer le formulaire", ar: "إخفاء النموذج", en: "Hide form" })
                : tr("settings_cloud_show", { fr: "Configurer les clés", ar: "إعداد المفاتيح", en: "Configure keys" })}
            </Button>
          ) : null}
        </div>

        <div className="mt-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 flex items-center justify-between gap-3">
          <label htmlFor="cloud-dev-mode-switch" className="min-w-0 cursor-pointer pe-2">
            <span className="block text-xs font-bold text-[var(--text)]">{devModeLabel}</span>
            <span className="mt-0.5 block text-[11px] text-[var(--muted)]">
              {tr("settings_cloud_dev_desc", {
                fr: "Affiche les champs d'URL et de clé anon Supabase pour les instances auto-hébergées.",
                en: "Reveals raw Supabase URL and anon key inputs for self-hosted instances.",
                ar: "يعرض حقول رابط Supabase والمفتاح العام للاستضافة الذاتية.",
              })}
            </span>
          </label>
          <button
            id="cloud-dev-mode-switch"
            data-testid="cloud-dev-switch"
            type="button"
            role="switch"
            aria-checked={devCloudEnabled}
            aria-label={devModeLabel}
            onClick={handleToggleDevCloud}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
              devCloudEnabled ? "bg-[var(--accent)]" : "bg-neutral-500"
            )}
          >
            <span
              className={cn(
                "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out",
                devCloudEnabled ? "ltr:translate-x-5 rtl:-translate-x-5" : "translate-x-0"
              )}
            />
          </button>
        </div>

        {devCloudEnabled && !supabaseConfig.isConfigured && showSupabaseForm && (
          <form onSubmit={handleConnectSupabase} className="mt-4 space-y-3 border-t border-[var(--line)] pt-4" noValidate>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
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
              <div className="min-w-0">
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
      </Card>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Real-time database sync status */}
        <Card className="flex min-w-0 flex-col justify-between">
          <div>
            <CardHeader title={tr("settings_db_status", { fr: "Statut de la base", ar: "حالة قاعدة البيانات", en: "Database status" })} />
            <span
              className={cn(
                "mt-3 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                isOnline && hasCloudConnection
                  ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                  : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {isOnline && hasCloudConnection ? "Supabase Cloud" : isOnline ? "IndexedDB" : t("sync_offline")}
            </span>
            {pendingCount > 0 && (
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 mt-2">
                {pendingCount} {t("sync_pending_count")}
              </p>
            )}
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--line)]">
            <Button size="sm" variant="outline" className="w-full text-xs" onClick={() => void triggerSync()}>
              <RefreshCw className="h-3.5 w-3.5 me-1.5" /> {t("sync_now")}
            </Button>
          </div>
        </Card>

        {/* Offline simulator & sync center */}
        <Card className="flex min-w-0 flex-col justify-between">
          <div>
            <CardHeader title={t("settings_offline_section")} icon={WifiOff} />
            <div className="mt-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex items-center justify-between gap-3">
              <div className="min-w-0 pe-2">
                <p className="text-sm font-bold text-[var(--text)]">{t("settings_simulate_offline")}</p>
                <p className="text-xs text-[var(--muted)]">{t("settings_simulate_offline_hint")}</p>
              </div>
              <Switch
                checked={simulateOffline}
                onToggle={() => setSimulateOffline(!simulateOffline)}
                label={t("settings_simulate_offline")}
              />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--line)]">
            <Button size="sm" variant="outline" className="w-full text-xs" onClick={openSyncCenter}>
              <RefreshCw className="h-3.5 w-3.5" /> {t("sync_title")}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
