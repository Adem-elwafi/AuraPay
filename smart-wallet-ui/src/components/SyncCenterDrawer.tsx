import { useEffect, useRef, useState, type RefObject } from "react";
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

const MOBILE_BREAKPOINT_PX = 768;
const HANDLE_SLOP_PX = 4;
const BODY_SLOP_PX = 8;
const DISMISS_DISTANCE_PX = 90;
const DISMISS_RATIO = 0.25;
const FLICK_VELOCITY = 0.45; // px/ms
const FLICK_MIN_PX = 28;
const VELOCITY_WINDOW_MS = 100;
const EXIT_MS = 180;

type SwipeAxis = "x" | "y";

interface DrawerGesture {
  startX: number;
  startY: number;
  isRtl: boolean;
  fromBody: boolean;
  fromInteractive: boolean;
  canSwipeDown: boolean;
  axis: SwipeAxis | null;
  offset: number;
  samples: { pos: number; t: number }[];
}

function isScrolledDown(target: Element, body: HTMLElement): boolean {
  for (let el: Element | null = target; el; el = el.parentElement) {
    if (el.scrollTop > 0) return true;
    if (el === body) break;
  }
  return false;
}

export default function SyncCenterDrawer({ isOpen, onClose }: SyncCenterDrawerProps) {
  return isOpen ? <OpenSyncCenterDrawer onClose={onClose} /> : null;
}

function OpenSyncCenterDrawer({ onClose }: { onClose: () => void }) {
  const { panelRef, onKeyDown } = useDialog(true, onClose);
  const tr = useTr();
  const scrollRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<DrawerGesture | null>(null);
  const exitTimerRef = useRef<number | undefined>(undefined);
  const onCloseRef = useRef(onClose);

  const [dragOffset, setDragOffset] = useState<{ axis: SwipeAxis | null; value: number; isRtl: boolean }>({
    axis: null,
    value: 0,
    isRtl: false,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [dismissState, setDismissState] = useState<{ axis: SwipeAxis; isRtl: boolean } | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => () => window.clearTimeout(exitTimerRef.current), []);

  const isDismissing = dismissState !== null;

  const startGesture = (
    x: number,
    y: number,
    time: number,
    isRtl: boolean,
    fromBody: boolean,
    fromInteractive: boolean,
    canSwipeDown: boolean
  ) => {
    gestureRef.current = {
      startX: x,
      startY: y,
      isRtl,
      fromBody,
      fromInteractive,
      canSwipeDown,
      axis: null,
      offset: 0,
      samples: [{ pos: 0, t: time }],
    };
  };

  const moveGesture = (x: number, y: number, time: number): boolean => {
    const gesture = gestureRef.current;
    if (!gesture) return false;

    const deltaX = x - gesture.startX;
    const deltaY = y - gesture.startY;
    const outwardX = gesture.isRtl ? -deltaX : deltaX;

    if (!gesture.axis) {
      const slop = gesture.fromBody ? BODY_SLOP_PX : HANDLE_SLOP_PX;
      const horizontalOutward = outwardX > 0 && outwardX > Math.abs(deltaY);
      const verticalDown = gesture.canSwipeDown && deltaY > 0 && deltaY > Math.abs(deltaX);

      if (horizontalOutward && outwardX > slop) {
        gesture.axis = "x";
        setIsDragging(true);
      } else if (verticalDown && deltaY > slop) {
        gesture.axis = "y";
        setIsDragging(true);
      } else {
        if (gesture.fromBody && !horizontalOutward && !verticalDown && Math.max(Math.abs(deltaX), Math.abs(deltaY)) > slop) {
          gestureRef.current = null;
          return false;
        }
        return !gesture.fromInteractive && (horizontalOutward || verticalDown);
      }
    }

    const pos = gesture.axis === "x" ? Math.max(0, outwardX) : Math.max(0, deltaY);
    gesture.offset = pos;
    gesture.samples.push({ pos, t: time });
    while (gesture.samples.length > 2 && time - gesture.samples[0].t > VELOCITY_WINDOW_MS) {
      gesture.samples.shift();
    }
    setDragOffset({ axis: gesture.axis, value: pos, isRtl: gesture.isRtl });
    return true;
  };

  const endGesture = (time: number, cancelled = false) => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!gesture?.axis) return;
    setIsDragging(false);

    const first = gesture.samples[0];
    const last = gesture.samples[gesture.samples.length - 1];
    const velocity =
      time - last.t > VELOCITY_WINDOW_MS ? 0 : (last.pos - first.pos) / Math.max(1, last.t - first.t);

    const panel = panelRef.current;
    const dim = gesture.axis === "x" ? (panel?.offsetWidth ?? 0) : (panel?.offsetHeight ?? 0);
    const dismiss =
      !cancelled &&
      (gesture.offset > DISMISS_DISTANCE_PX ||
        (dim > 0 && gesture.offset > dim * DISMISS_RATIO) ||
        (velocity > FLICK_VELOCITY && gesture.offset > FLICK_MIN_PX));

    if (!dismiss) {
      setDragOffset({ axis: null, value: 0, isRtl: gesture.isRtl });
      return;
    }

    setDismissState({ axis: gesture.axis, isRtl: gesture.isRtl });
    exitTimerRef.current = window.setTimeout(() => {
      onCloseRef.current();
      setDismissState(null);
      setDragOffset({ axis: null, value: 0, isRtl: false });
    }, EXIT_MS);
  };

  const gestureApi = useRef({ startGesture, moveGesture, endGesture, isDismissing });
  useEffect(() => {
    gestureApi.current = { startGesture, moveGesture, endGesture, isDismissing };
  });

  // Mobile (< md) touch swipe-to-dismiss: swipe toward outer edge (right in LTR, left in RTL) or swipe down
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const onStart = (e: TouchEvent) => {
      if (window.innerWidth >= MOBILE_BREAKPOINT_PX || gestureApi.current.isDismissing) return;
      if (e.touches.length !== 1) {
        gestureApi.current.endGesture(e.timeStamp, true);
        return;
      }
      const target = e.target as Element;
      const body = scrollRef.current;
      const fromBody = Boolean(body?.contains(target));
      const canSwipeDown = !fromBody || !body || !isScrolledDown(target, body);
      const fromInteractive = fromBody && Boolean(target.closest("button, input, select, textarea, a, label"));
      const isRtl =
        document.documentElement.dir === "rtl" || window.getComputedStyle(panel).direction === "rtl";
      const { clientX, clientY } = e.touches[0];
      gestureApi.current.startGesture(clientX, clientY, e.timeStamp, isRtl, fromBody, fromInteractive, canSwipeDown);
    };

    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const { clientX, clientY } = e.touches[0];
      if (gestureApi.current.moveGesture(clientX, clientY, e.timeStamp) && e.cancelable) {
        e.preventDefault();
      }
    };

    const onEnd = (e: TouchEvent) => gestureApi.current.endGesture(e.timeStamp);
    const onCancel = (e: TouchEvent) => gestureApi.current.endGesture(e.timeStamp, true);

    panel.addEventListener("touchstart", onStart, { passive: true });
    panel.addEventListener("touchmove", onMove, { passive: false });
    panel.addEventListener("touchend", onEnd);
    panel.addEventListener("touchcancel", onCancel);
    return () => {
      panel.removeEventListener("touchstart", onStart);
      panel.removeEventListener("touchmove", onMove);
      panel.removeEventListener("touchend", onEnd);
      panel.removeEventListener("touchcancel", onCancel);
    };
  }, [panelRef]);

  let transform: string | undefined;
  if (dismissState) {
    if (dismissState.axis === "x") {
      transform = dismissState.isRtl ? "translateX(-100%)" : "translateX(100%)";
    } else {
      transform = "translateY(100%)";
    }
  } else if (dragOffset.axis && dragOffset.value > 0) {
    if (dragOffset.axis === "x") {
      transform = `translateX(${dragOffset.isRtl ? -dragOffset.value : dragOffset.value}px)`;
    } else {
      transform = `translateY(${dragOffset.value}px)`;
    }
  }

  return (
    <div className="fixed inset-0 z-[var(--z-modal)]">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        style={{
          opacity: Math.max(0.08, isDismissing ? 0 : 1 - dragOffset.value / 340),
          transition: isDragging ? "none" : `opacity ${EXIT_MS}ms ease-out`,
        }}
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={tr("sync_title", TITLE)}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        style={{
          transform,
          transition: isDragging ? "none" : `transform ${EXIT_MS}ms ease-out`,
          willChange: "transform",
        }}
        className="sw-drawer-in absolute inset-y-0 end-0 flex w-full max-w-md flex-col border-s border-[var(--line-strong)] bg-[var(--surface-overlay)] pt-[env(safe-area-inset-top)] text-[var(--text)] shadow-2xl outline-none"
      >
        <DrawerBody
          onClose={onClose}
          focusPanel={() => panelRef.current?.focus()}
          scrollRef={scrollRef}
        />
      </div>
    </div>
  );
}

/** Mounted only while open, so the queue isn't watched by a closed drawer. */
function DrawerBody({
  onClose,
  focusPanel,
  scrollRef,
}: {
  onClose: () => void;
  focusPanel: () => void;
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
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
      <div className="flex shrink-0 touch-none items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4 md:touch-auto">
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

      <div
        ref={scrollRef}
        className="custom-scrollbar flex-1 space-y-4 overflow-y-auto overscroll-y-contain px-5 py-4 pb-[max(env(safe-area-inset-bottom),1rem)]"
      >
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
