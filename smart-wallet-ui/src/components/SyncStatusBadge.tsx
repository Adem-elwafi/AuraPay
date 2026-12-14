import { AlertTriangle, Cloud, CloudOff, RefreshCw } from "lucide-react";
import { useUiStore } from "../core/store";
import { useTr } from "./useTr";
import { useSyncEngine } from "../services/syncEngine";
import { cn } from "../lib/cn";

export interface SyncStatusBadgeProps {
  className?: string;
  compact?: boolean;
  /** false renders a <span>, for use inside an already clickable element. */
  interactive?: boolean;
}

export default function SyncStatusBadge({ className, compact = false, interactive = true }: SyncStatusBadgeProps) {
  const { isOnline, isSyncing, pendingCount, failedCount, hasCloudConnection, simulatedOffline } = useSyncEngine();
  const openSyncDrawer = useUiStore((s) => s.openSyncDrawer);
  const tr = useTr();

  const offline = !isOnline || simulatedOffline;
  const status = isSyncing ? "syncing" : failedCount > 0 ? "failed" : offline || pendingCount > 0 ? "waiting" : "synced";

  const offlineText = tr("sync_offline", { fr: "Hors ligne", en: "Offline", ar: "غير متصل" });
  const pendingText = tr("sync_pending_count", { fr: "en attente", en: "pending", ar: "قيد الانتظار" });
  const failedText = tr("sync_failed_count", { fr: "en échec", en: "failed", ar: "فاشلة" });

  const label = {
    syncing: tr("sync_syncing", { fr: "Synchronisation…", en: "Syncing…", ar: "جارٍ المزامنة…" }),
    failed: `${failedCount} ${failedText}`,
    waiting: offline ? `${offlineText} (${pendingCount})` : `${pendingCount} ${pendingText}`,
    synced: hasCloudConnection
      ? tr("sync_synced_cloud", { fr: "Synchronisé Cloud", en: "Cloud synced", ar: "تمت المزامنة" })
      : tr("sync_local_mode", { fr: "Mode Local", en: "Local mode", ar: "الوضع المحلي" }),
  }[status];

  const tone = {
    syncing: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400",
    failed: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    waiting: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    synced: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  }[status];

  const Icon = { syncing: RefreshCw, failed: AlertTriangle, waiting: CloudOff, synced: Cloud }[status];

  const classes = cn(
    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-xs transition",
    tone,
    interactive && "cursor-pointer",
    className
  );

  const content = (
    <>
      <Icon className={cn("h-3.5 w-3.5 shrink-0", status === "syncing" && "animate-spin")} aria-hidden />
      {status !== "syncing" && (
        <span className={cn("h-2 w-2 rounded-full bg-current", status !== "synced" && "animate-pulse")} aria-hidden />
      )}
      <span className={cn(compact && "sr-only")}>{label}</span>
    </>
  );

  if (!interactive) {
    return (
      <span className={classes} title={label}>
        {content}
      </span>
    );
  }

  return (
    <button type="button" onClick={openSyncDrawer} className={classes} title={label}>
      {content}
    </button>
  );
}
