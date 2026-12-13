import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, Trash2, X } from "lucide-react";
import Button from "./ui/Button";
import { isDemoSession } from "./appEvents";
import { useDialog } from "./useDialog";
import { useTr, type Fallback } from "./useTr";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { useSyncEngine } from "../services/syncEngine";
import { isLocalToken } from "../lib/localAuth";
import { formatDateTime, formatMoney } from "../lib/format";
import { cn } from "../lib/cn";

export interface SyncCenterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const TITLE: Fallback = { fr: "Centre de synchronisation", en: "Sync center", ar: "مركز المزامنة" };

export default function SyncCenterDrawer({ isOpen, onClose }: SyncCenterDrawerProps) {
  const { panelRef, onKeyDown } = useDialog(isOpen, onClose);
  const tr = useTr();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[var(--z-modal)]">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={tr("sync_title", TITLE)}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="sw-drawer-in absolute inset-y-0 end-0 flex w-full max-w-md flex-col border-s border-[var(--line-strong)] bg-[var(--surface-overlay)] pt-[env(safe-area-inset-top)] text-[var(--text)] shadow-2xl outline-none"
      >
        <DrawerBody onClose={onClose} focusPanel={() => panelRef.current?.focus()} />
      </div>
    </div>
  );
}

/** Mounted only while open, so the queue isn't watched by a closed drawer. */
function DrawerBody({ onClose, focusPanel }: { onClose: () => void; focusPanel: () => void }) {
  const { t } = useLanguage();
  const tr = useTr();
  // The preference setter also drives the engine; the engine's own setter would leave preferences stale
  const { currency, discreetMode, setSimulateOffline } = usePreferences();
  const { showToast, confirm } = useToast();
  const {
    isOnline,
    isSyncing,
    pendingCount,
    failedCount,
    lastSyncTime,
    hasCloudConnection,
    simulatedOffline,
    queueItems,
    triggerSync,
    retryItem,
    discardItem,
    retryAllFailed,
  } = useSyncEngine();

  const offline = simulatedOffline || !isOnline;

  const connection = simulatedOffline
    ? tr("sync_simulated_offline", { fr: "Hors-ligne simulé", en: "Simulated offline", ar: "وضع عدم اتصال محاكى" })
    : !isOnline
      ? tr("sync_browser_offline", { fr: "Navigateur hors-ligne", en: "Browser offline", ar: "المتصفح غير متصل" })
      : tr("sync_online", { fr: "En ligne", en: "Online", ar: "متصل" });

  // Same precedence as transaction.service: demo and local sessions never reach a server
  const storageMode = isDemoSession()
    ? tr("sync_demo_mode", { fr: "Bac à sable démo", en: "Demo Sandbox", ar: "بيئة تجريبية" })
    : isLocalToken(localStorage.getItem("token"))
      ? tr("sync_local_only", { fr: "Mode local autonome", en: "Local Autonomous", ar: "محلي مستقل" })
      : hasCloudConnection
        ? "Supabase Cloud"
        : "Spring API";

  const run = async (action: () => unknown, successMessage: string) => {
    focusPanel(); // the pressed button may disappear with its row
    try {
      await action();
      showToast({ type: "success", message: successMessage });
    } catch (err) {
      console.warn("[SyncCenter] action failed:", err);
      showToast({
        type: "error",
        message: tr("sync_action_failed", { fr: "L’opération a échoué.", en: "The operation failed.", ar: "فشلت العملية." }),
      });
    }
  };

  const handleDiscard = async (id: number) => {
    const accepted = await confirm({
      title: tr("sync_discard_title", { fr: "Abandonner l’opération ?", en: "Discard this operation?", ar: "تجاهل العملية؟" }),
      message: tr("sync_discard_message", {
        fr: "Elle ne sera jamais envoyée au serveur.",
        en: "It will never be sent to the server.",
        ar: "لن يتم إرسالها إلى الخادم أبدًا.",
      }),
      confirmLabel: tr("sync_discard", { fr: "Abandonner", en: "Discard", ar: "تجاهل" }),
      variant: "danger",
    });
    focusPanel(); // focus left the drawer for the confirm dialog
    if (!accepted) return;
    await run(
      () => discardItem(id),
      tr("sync_discarded", { fr: "Opération abandonnée.", en: "Operation discarded.", ar: "تم تجاهل العملية." })
    );
  };

  const retriedMessage = tr("sync_retried", {
    fr: "Nouvelle tentative lancée.",
    en: "Retry started.",
    ar: "بدأت إعادة المحاولة.",
  });

  const facts = [
    { label: tr("sync_connection", { fr: "Connexion", en: "Connection", ar: "الاتصال" }), value: connection },
    { label: tr("sync_storage", { fr: "Stockage", en: "Storage mode", ar: "وضع التخزين" }), value: storageMode },
    {
      label: tr("sync_last_synced", { fr: "Dernière synchro", en: "Last sync", ar: "آخر مزامنة" }),
      value: lastSyncTime ? formatDateTime(lastSyncTime) : tr("sync_never", { fr: "Jamais", en: "Never", ar: "أبدًا" }),
    },
    { label: tr("sync_label_pending", { fr: "En attente", en: "Pending", ar: "قيد الانتظار" }), value: pendingCount },
    { label: tr("sync_label_failed", { fr: "Échecs", en: "Failed", ar: "فاشلة" }), value: failedCount },
  ];

  const rowButton =
    "inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1 text-[11px] font-semibold text-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4">
        <h2 className="text-base font-bold tracking-tight">{tr("sync_title", TITLE)}</h2>
        <button
          type="button"
          onClick={onClose}
          className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
          aria-label={t("close")}
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-5 py-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
        <dl className="space-y-2 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 text-xs">
          {facts.map(({ label, value }) => (
            <div key={label} className="flex items-center justify-between gap-3">
              <dt className="text-[var(--muted)]">{label}</dt>
              <dd className="tabular text-end font-semibold">{value}</dd>
            </div>
          ))}
        </dl>

        <button
          type="button"
          role="switch"
          aria-checked={simulatedOffline}
          onClick={() => setSimulateOffline(!simulatedOffline)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 text-start hover:border-[var(--accent)]"
        >
          <span>
            <span className="block text-xs font-semibold">
              {tr("settings_simulate_offline", { fr: "Simuler le mode hors-ligne", en: "Simulate offline", ar: "محاكاة عدم الاتصال" })}
            </span>
            <span className="mt-0.5 block text-[11px] text-[var(--muted)]">
              {tr("settings_simulate_offline_hint", {
                fr: "Les opérations restent en file jusqu’à la reconnexion.",
                en: "Operations stay queued until you reconnect.",
                ar: "تبقى العمليات في قائمة الانتظار حتى إعادة الاتصال.",
              })}
            </span>
          </span>
          <span
            aria-hidden
            className={cn(
              "flex h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors",
              simulatedOffline ? "justify-end bg-amber-500" : "justify-start bg-[var(--surface-3)]"
            )}
          >
            <span className="h-5 w-5 rounded-full bg-white shadow" />
          </span>
        </button>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            size="md"
            className="flex-1 rounded-xl"
            disabled={offline || isSyncing}
            onClick={() => void triggerSync()}
          >
            <RefreshCw className={cn("h-4 w-4", isSyncing && "animate-spin")} aria-hidden />
            <span>
              {isSyncing
                ? tr("sync_syncing", { fr: "Synchronisation…", en: "Syncing…", ar: "جارٍ المزامنة…" })
                : tr("sync_now", { fr: "Synchroniser", en: "Sync now", ar: "مزامنة الآن" })}
            </span>
          </Button>
          {failedCount > 0 && (
            <Button
              variant="primary"
              size="md"
              className="flex-1 rounded-xl"
              disabled={offline || isSyncing}
              onClick={() => void run(retryAllFailed, retriedMessage)}
            >
              <RotateCcw className="h-4 w-4" aria-hidden />
              <span>{tr("sync_retry_all", { fr: "Relancer les échecs", en: "Retry all failed", ar: "إعادة محاولة الفاشلة" })}</span>
            </Button>
          )}
        </div>

        <section>
          <h3 className="eyebrow mb-2">{tr("sync_queue", { fr: "File d’attente", en: "Queue", ar: "قائمة الانتظار" })}</h3>
          {queueItems.length === 0 ? (
            <p className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--muted)]">
              <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" aria-hidden />
              {tr("sync_all_clear", { fr: "Aucune opération en attente.", en: "Nothing waiting to sync.", ar: "لا توجد عمليات في الانتظار." })}
            </p>
          ) : (
            <ul className="space-y-2">
              {queueItems.map((item) => {
                const payload = item.payload as { amount?: unknown; type?: unknown; description?: unknown };
                const isCredit = payload.type === "CREDIT";
                const amount = Number(payload.amount) || 0;
                const id = item.id;
                return (
                  <li key={id ?? item.clientUuid} className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">
                          {typeof payload.description === "string" && payload.description
                            ? payload.description
                            : isCredit
                              ? t("mode_deposit")
                              : t("mode_expense")}
                        </p>
                        <p className="text-[11px] text-[var(--muted)]">
                          {formatDateTime(item.createdAt)}
                          {item.attempts > 0 &&
                            ` · ${item.attempts} ${tr("sync_attempts", { fr: "tentative(s)", en: "attempt(s)", ar: "محاولة" })}`}
                        </p>
                      </div>
                      <span className="tabular shrink-0 text-xs font-semibold" dir="ltr">
                        {discreetMode
                          ? "••••"
                          : formatMoney(isCredit ? amount : -amount, currency, undefined, { signed: true })}
                      </span>
                    </div>

                    {item.lastError && (
                      <p className="mt-2 flex items-start gap-1.5 break-words text-[11px] text-[var(--negative)]">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                        <span className="min-w-0">{item.lastError}</span>
                      </p>
                    )}

                    {id !== undefined && (
                      <div className="mt-2 flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={offline || isSyncing}
                          onClick={() => void run(() => retryItem(id), retriedMessage)}
                          className={cn(rowButton, "hover:border-[var(--accent)] hover:text-[var(--text)]")}
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden />
                          {tr("sync_retry", { fr: "Réessayer", en: "Retry", ar: "إعادة المحاولة" })}
                        </button>
                        <button
                          type="button"
                          disabled={isSyncing}
                          onClick={() => void handleDiscard(id)}
                          className={cn(rowButton, "hover:border-[var(--negative)] hover:text-[var(--negative)]")}
                        >
                          <Trash2 className="h-3 w-3" aria-hidden />
                          {tr("sync_discard", { fr: "Abandonner", en: "Discard", ar: "تجاهل" })}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
