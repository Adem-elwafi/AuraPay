/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastOptions {
  type: ToastType;
  title?: string;
  message: string;
  durationMs?: number;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
}

interface ActiveToast extends ToastOptions {
  id: string;
}

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

export interface ToastContextValue {
  showToast: (options: ToastOptions) => string;
  dismissToast: (id: string) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const getDefaultLabels = () => {
  const lang = typeof window !== 'undefined' ? localStorage.getItem('smartwallet_lang') : 'fr';
  if (lang === 'ar') return { confirm: 'تأكيد', cancel: 'إلغاء' };
  if (lang === 'en') return { confirm: 'Confirm', cancel: 'Cancel' };
  return { confirm: 'Confirmer', cancel: 'Annuler' };
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ActiveToast[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (options: ToastOptions): string => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const duration = options.durationMs ?? (options.type === 'error' ? 5500 : 3800);

      setToasts((prev) => [...prev.slice(-4), { ...options, id }]);

      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismissToast]
  );

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setPendingConfirm((prev) => {
        if (prev) prev.resolve(false);
        return { options, resolve };
      });
    });
  }, []);

  const resolveConfirm = useCallback((accepted: boolean) => {
    setPendingConfirm((prev) => {
      if (prev) prev.resolve(accepted);
      return null;
    });
  }, []);

  // Escape key closes confirmation modal cleanly
  useEffect(() => {
    if (!pendingConfirm) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        resolveConfirm(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingConfirm, resolveConfirm]);

  useEffect(() => {
    if (pendingConfirm) {
      const raf = requestAnimationFrame(() => {
        confirmButtonRef.current?.focus();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [pendingConfirm]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast, confirm }),
    [showToast, dismissToast, confirm]
  );

  const defaults = getDefaultLabels();

  const iconFor = (type: ToastType) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--positive)]" aria-hidden="true" />;
      case 'error':
        return <XCircle className="h-5 w-5 shrink-0 text-[var(--negative)]" aria-hidden="true" />;
      case 'warning':
        return <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--warning)]" aria-hidden="true" />;
      case 'info':
      default:
        return <Info className="h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden="true" />;
    }
  };

  const borderFor = (type: ToastType) => {
    switch (type) {
      case 'success':
        return 'border-[var(--positive-soft)]';
      case 'error':
        return 'border-[var(--negative-soft)]';
      case 'warning':
        return 'border-[var(--warning-soft)]';
      case 'info':
      default:
        return 'border-[var(--line-strong)]';
    }
  };

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Non-blocking RTL-safe toast stack */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-20 end-4 sm:bottom-6 sm:end-6 z-[var(--z-toast)] flex w-[min(24rem,calc(100%-2rem))] flex-col gap-2.5"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${borderFor(toast.type)} bg-[var(--surface-overlay)] p-3.5 text-[var(--text)] shadow-[var(--shadow-elevated)] transition-all`}
            style={{ backgroundColor: 'var(--surface-overlay, var(--surface-1))' }}
          >
            <div className="mt-0.5">{iconFor(toast.type)}</div>
            <div className="min-w-0 flex-1">
              {toast.title && <p className="text-sm font-semibold leading-snug text-[var(--text)]">{toast.title}</p>}
              <p className="text-xs sm:text-sm leading-relaxed text-[var(--muted)] break-words">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Fermer"
              className="shrink-0 rounded-lg p-1 text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Accessible styled confirmation modal */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => resolveConfirm(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="sw-confirm-title"
            aria-describedby="sw-confirm-message"
            className="w-full max-w-md rounded-xl border border-[var(--line-strong)] bg-[var(--surface-overlay)] p-6 text-[var(--text)] shadow-[var(--shadow-elevated)]"
            style={{ backgroundColor: 'var(--surface-overlay, var(--surface-1))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] ${
                  pendingConfirm.options.variant === 'danger'
                    ? 'bg-[var(--negative-soft)] text-[var(--negative)]'
                    : 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                }`}
              >
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="sw-confirm-title" className="text-base font-semibold text-[var(--text)]">
                  {pendingConfirm.options.title}
                </h2>
                <p id="sw-confirm-message" className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                  {pendingConfirm.options.message}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => resolveConfirm(false)}
                className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-2 text-sm font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface-3)]"
              >
                {pendingConfirm.options.cancelLabel || defaults.cancel}
              </button>
              <button
                ref={confirmButtonRef}
                type="button"
                onClick={() => resolveConfirm(true)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold text-[var(--accent-ink)] transition-all ${
                  pendingConfirm.options.variant === 'danger'
                    ? 'bg-[var(--negative)] hover:opacity-90'
                    : 'bg-[var(--accent)] hover:bg-[var(--accent-strong)]'
                }`}
              >
                {pendingConfirm.options.confirmLabel || defaults.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
