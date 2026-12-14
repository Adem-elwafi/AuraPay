import { Coins, Database, RefreshCw, Shield, Wifi } from "lucide-react";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { openSyncCenter } from "../../components/appEvents";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useSyncEngine } from "../../services/syncEngine";
import { formatDateTime } from "../../lib/format";

function StatusCard({ icon: Icon, title, value }: { icon: typeof Shield; title: string; value: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-start">
      <div className="mt-0.5 rounded-lg bg-[var(--accent-soft)] p-2 text-[var(--accent)]">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <h3 className="text-xs font-semibold text-[var(--text)]">{title}</h3>
        <p className="text-[11px] text-[var(--muted)] mt-0.5 break-words">{value}</p>
      </div>
    </div>
  );
}

export default function ProfileSessionCard({ storageLabel }: { storageLabel: string }) {
  const { t, language, isRtl } = useLanguage();
  const tr = useTr();
  const { currency } = usePreferences();
  const { isOnline, simulatedOffline, pendingCount, failedCount, lastSyncTime } = useSyncEngine();

  const connectivity = simulatedOffline ? t("sync_simulated_offline") : isOnline ? t("sync_online") : t("sync_offline");

  return (
    <Card>
      <CardHeader
        title={tr("profile_status_title", { fr: "Statut de session & architecture", ar: "حالة الجلسة والبنية", en: "Session & Architecture Status" })}
        icon={Shield}
      />
      <CardContent className="space-y-3">
        <StatusCard
          icon={Database}
          title={tr("profile_storage_mode", { fr: "Stockage actif", ar: "التخزين النشط", en: "Active storage mode" })}
          value={storageLabel}
        />
        <StatusCard
          icon={Wifi}
          title={tr("profile_sync_health", { fr: "Santé de la synchronisation", ar: "حالة المزامنة", en: "Offline-first sync health" })}
          value={`${connectivity} · ${pendingCount} ${t("sync_pending_count")} · ${failedCount} ${t("sync_failed_count")} · ${t("sync_last_synced")}: ${lastSyncTime ? formatDateTime(lastSyncTime) : "—"}`}
        />
        <Button size="sm" variant="outline" className="w-full" onClick={openSyncCenter}>
          <RefreshCw className="h-3.5 w-3.5" /> {t("sync_title")}
        </Button>
        <StatusCard
          icon={Coins}
          title={tr("profile_locale", { fr: "Devise & langue", ar: "العملة واللغة", en: "Currency & locale" })}
          value={`${currency} · ${language.toUpperCase()} · ${isRtl ? "RTL" : "LTR"}`}
        />
      </CardContent>
    </Card>
  );
}
