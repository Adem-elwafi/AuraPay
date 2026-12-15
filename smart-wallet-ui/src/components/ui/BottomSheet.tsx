import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { cn } from "../../lib/cn";

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerIcon?: ReactNode;
  ariaLabel?: string;
  size?: "md" | "lg";
  children: ReactNode;
  maxHeight?: string;
}

/** Movement before a header/handle press counts as a drag. */
const HANDLE_SLOP_PX = 4;
/** Movement before a press on the content counts as a drag, so taps and inputs keep working. */
const BODY_SLOP_PX = 8;
const DISMISS_DISTANCE_PX = 90;
const DISMISS_RATIO = 0.25;
const FLICK_VELOCITY = 0.45; // px/ms
const FLICK_MIN_PX = 28;
const VELOCITY_WINDOW_MS = 100;
const EXIT_MS = 180;

const FOCUSABLE =
  'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]';

interface Gesture {
  startX: number;
  startY: number;
  fromBody: boolean;
  fromInteractive: boolean;
  dragging: boolean;
  dy: number;
  samples: { y: number; t: number }[];
}

/** True when the element, or a scroller between it and the sheet body, can still scroll up. */
function isScrolledDown(target: Element, body: HTMLElement): boolean {
  for (let el: Element | null = target; el; el = el.parentElement) {
    if (el.scrollTop > 0) return true;
    if (el === body) break;
  }
  return false;
}

export default function BottomSheet(props: BottomSheetProps) {
  // Mounted only while open: drag state, timers and listeners start fresh every time
  return props.isOpen ? <Sheet {...props} /> : null;
}

function Sheet({
  onClose,
  title,
  subtitle,
  headerIcon,
  ariaLabel,
  size = "md",
  children,
  maxHeight = "92dvh",
}: BottomSheetProps) {
  const { t } = useLanguage();
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const exitTimerRef = useRef<number | undefined>(undefined);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => () => window.clearTimeout(exitTimerRef.current), []);

  // Close on Escape, unless a dialog stacked on top of the sheet holds the focus
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const focusedDialog = document.activeElement?.closest('[aria-modal="true"]');
      if (focusedDialog && !sheetRef.current?.contains(focusedDialog)) return;
      e.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Lock background scroll, move focus into the sheet and give it back on close
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!sheetRef.current?.contains(document.activeElement)) sheetRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  const trapFocus = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || !sheetRef.current) return;
    const items = sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === sheetRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const startGesture = (x: number, y: number, time: number, fromBody: boolean, fromInteractive = false) => {
    gestureRef.current = {
      startX: x,
      startY: y,
      fromBody,
      fromInteractive,
      dragging: false,
      dy: 0,
      samples: [{ y, t: time }],
    };
  };

  /** Returns true when the movement belongs to the sheet rather than to native scrolling. */
  const moveGesture = (x: number, y: number, time: number): boolean => {
    const gesture = gestureRef.current;
    if (!gesture) return false;
    const deltaX = x - gesture.startX;
    const deltaY = y - gesture.startY;

    if (!gesture.dragging) {
      const slop = gesture.fromBody ? BODY_SLOP_PX : HANDLE_SLOP_PX;
      const downward = deltaY > 0 && deltaY > Math.abs(deltaX);
      if (downward && deltaY > slop) {
        gesture.dragging = true;
        setIsDragging(true);
      } else {
        // An upward or sideways swipe on the content stays a native gesture until release
        if (gesture.fromBody && !downward && Math.max(Math.abs(deltaX), Math.abs(deltaY)) > slop) {
          gestureRef.current = null;
          return false;
        }
        // Let interactive controls inside the body handle taps until an actual vertical drag > 8px occurs
        return !gesture.fromInteractive && downward;
      }
    }

    gesture.dy = Math.max(0, deltaY);
    gesture.samples.push({ y, t: time });
    while (gesture.samples.length > 2 && time - gesture.samples[0].t > VELOCITY_WINDOW_MS) {
      gesture.samples.shift();
    }
    setDragY(gesture.dy);
    return true;
  };

  const endGesture = (time: number, cancelled = false) => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!gesture?.dragging) return;
    setIsDragging(false);

    const first = gesture.samples[0];
    const last = gesture.samples[gesture.samples.length - 1];
    // A finger that rested before lifting is not a flick
    const velocity =
      time - last.t > VELOCITY_WINDOW_MS ? 0 : (last.y - first.y) / Math.max(1, last.t - first.t);
    const height = sheetRef.current?.offsetHeight ?? 0;
    const dismiss =
      !cancelled &&
      (gesture.dy > DISMISS_DISTANCE_PX ||
        (height > 0 && gesture.dy > height * DISMISS_RATIO) ||
        (velocity > FLICK_VELOCITY && gesture.dy > FLICK_MIN_PX));

    if (!dismiss) {
      setDragY(0);
      return;
    }
    setIsDismissing(true);
    exitTimerRef.current = window.setTimeout(() => {
      onCloseRef.current();
      // Only visible if the parent keeps the sheet open
      setIsDismissing(false);
      setDragY(0);
    }, EXIT_MS);
  };

  // The native listeners call the latest handlers without being re-attached on each render
  const gestureApi = useRef({ startGesture, moveGesture, endGesture, isDismissing });
  useEffect(() => {
    gestureApi.current = { startGesture, moveGesture, endGesture, isDismissing };
  });

  // Touch: registered natively because React's touchmove is passive and can't preventDefault
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;

    const onStart = (e: TouchEvent) => {
      const target = e.target as Element;
      const body = scrollRef.current;
      if (gestureApi.current.isDismissing) return;
      if (e.touches.length !== 1) {
        gestureApi.current.endGesture(e.timeStamp, true);
        return;
      }
      const fromBody = Boolean(body?.contains(target));
      if (fromBody && body && isScrolledDown(target, body)) return;
      const fromInteractive = fromBody && Boolean(target.closest("button, input, select, textarea, a, label"));
      const { clientX, clientY } = e.touches[0];
      gestureApi.current.startGesture(clientX, clientY, e.timeStamp, fromBody, fromInteractive);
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

    sheet.addEventListener("touchstart", onStart, { passive: true });
    sheet.addEventListener("touchmove", onMove, { passive: false });
    sheet.addEventListener("touchend", onEnd);
    sheet.addEventListener("touchcancel", onCancel);
    return () => {
      sheet.removeEventListener("touchstart", onStart);
      sheet.removeEventListener("touchmove", onMove);
      sheet.removeEventListener("touchend", onEnd);
      sheet.removeEventListener("touchcancel", onCancel);
    };
  }, []);

  // Mouse and pen drag on the handle and header. Touch pointers are left to the listeners above.
  const dragZoneProps = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "touch" || e.button !== 0 || isDismissing) return;
      if ((e.target as HTMLElement).closest("button")) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      startGesture(e.clientX, e.clientY, e.timeStamp, false);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType !== "touch") moveGesture(e.clientX, e.clientY, e.timeStamp);
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (e.pointerType !== "touch") endGesture(e.timeStamp);
    },
    onPointerCancel: (e: React.PointerEvent) => {
      if (e.pointerType !== "touch") endGesture(e.timeStamp, true);
    },
  };

  const heading = title || "Opération";

  return (
    <div className="fixed inset-0 z-[var(--z-sheet)] flex items-end justify-center md:items-center">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-md animate-in fade-in"
        style={{
          opacity: Math.max(0.08, isDismissing ? 0 : 1 - dragY / 380),
          transition: isDragging ? "none" : `opacity ${EXIT_MS}ms ease-out`,
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet Container */}
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel || heading}
        tabIndex={-1}
        onKeyDown={trapFocus}
        style={{
          transform: isDismissing ? "translateY(100%)" : dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: isDragging ? "none" : `transform ${EXIT_MS}ms ease-out`,
          willChange: "transform",
          maxHeight,
        }}
        className={cn(
          "relative z-10 flex w-full flex-col overflow-hidden border-t md:border border-[var(--line-strong)] bg-[var(--surface-overlay)] shadow-[var(--shadow-elevated)] text-[var(--text)] outline-none",
          // Mobile: sliding sheet from bottom with rounded top
          "rounded-t-[32px] md:rounded-[28px] md:w-full",
          size === "lg" ? "md:max-w-2xl" : "md:max-w-xl",
          "animate-in slide-in-from-bottom duration-300"
        )}
      >
        {/* Drag zone: handle + header. touch-none keeps the browser from claiming the vertical drag */}
        <div {...dragZoneProps} className="shrink-0 touch-none select-none cursor-grab active:cursor-grabbing">
          <div className="flex w-full flex-col items-center pt-3 pb-2 md:hidden">
            <div className="h-1.5 w-12 rounded-full bg-[var(--line-strong)]" />
          </div>

          <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 sm:px-6 py-3 [@media(max-height:540px)]:py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              {headerIcon && (
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--accent-15)] text-[var(--accent)]">
                  {headerIcon}
                </div>
              )}
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[var(--text)] tracking-tight">{heading}</h3>
                {subtitle && <p className="text-xs text-[var(--muted)]">{subtitle}</p>}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
              aria-label={t("close")}
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          ref={scrollRef}
          className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 sm:px-6 pt-3 sm:pt-4 pb-[max(env(safe-area-inset-bottom),1.25rem)]"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
