import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, RotateCcw, X, Loader2 } from "lucide-react";
import type { TransactionResponse } from "../../api/types";
import { formatMoney } from "../../lib/format";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { useLanguage } from "../../context/LanguageContext";
import { useTr } from "../useTr";

export interface TransactionUndoToastProps {
  transaction: TransactionResponse;
  durationSeconds?: number;
  onUndo: (tx: TransactionResponse) => Promise<void> | void;
  onDismiss: () => void;
}

export const TransactionUndoToast: React.FC<TransactionUndoToastProps> = ({
  transaction,
  durationSeconds = 7,
  onUndo,
  onDismiss,
}) => {
  const { currency } = usePreferences();
  const { showToast } = useToast();
  const { t } = useLanguage();
  const tr = useTr();

  const [timeLeft, setTimeLeft] = useState(durationSeconds);
  const [isUndoing, setIsUndoing] = useState(false);
  const [undone, setUndone] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);

  useEffect(() => {
    if (isUndoing || undone) return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onDismiss();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isUndoing, undone, onDismiss]);

  const handleUndoClick = async () => {
    setUndoError(null);
    try {
      setIsUndoing(true);
      await onUndo(transaction);
      setUndone(true);
      setTimeout(() => {
        onDismiss();
      }, 1800);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : tr("undo_tx_error", {
              fr: "Impossible d'annuler cette transaction.",
              en: "Unable to undo this transaction.",
              ar: "تعذر التراجع عن هذه المعاملة.",
            });
      setUndoError(msg);
      showToast({ type: "error", message: msg });
      setIsUndoing(false);
    }
  };

  const isCredit = transaction.type === "CREDIT";
  const progressPercent = (timeLeft / durationSeconds) * 100;

  return (
    <div className="fixed bottom-6 inset-x-4 mx-auto z-[var(--z-toast)] w-auto max-w-md animate-in fade-in slide-in-from-bottom-5 duration-300">
      <div className="relative overflow-hidden rounded-xl border border-[var(--line-strong)] bg-[var(--surface-overlay)] p-4 shadow-[var(--shadow-elevated)]">
        {/* Animated countdown progress line */}
        {!undone && !isUndoing && (
          <div
            className="absolute top-0 start-0 h-1 bg-[var(--accent)] transition-all duration-1000 ease-linear"
            style={{ width: `${progressPercent}%` }}
          />
        )}

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--line)] ${
                undoError
                  ? "bg-[var(--negative-soft)] text-[var(--negative)]"
                  : undone
                    ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                    : isCredit
                      ? "bg-[var(--positive-soft)] text-[var(--positive)]"
                      : "bg-[var(--negative-soft)] text-[var(--negative)]"
              }`}
            >
              {undoError ? (
                <AlertCircle className="h-5 w-5" aria-hidden />
              ) : undone ? (
                <RotateCcw className="h-5 w-5" aria-hidden />
              ) : (
                <CheckCircle2 className="h-5 w-5" aria-hidden />
              )}
            </div>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text)] truncate">
                {undoError
                  ? undoError
                  : undone
                    ? t("undo_tx_success")
                    : isCredit
                      ? tr("deposit_recorded", { fr: "Dépôt enregistré", en: "Deposit recorded", ar: "تم تسجيل الإيداع" })
                      : tr("expense_recorded", { fr: "Dépense enregistrée", en: "Expense recorded", ar: "تم تسجيل المصروف" })}
              </p>
              <p className="text-[11px] text-[var(--muted)] truncate">
                <span dir="ltr">{formatMoney(transaction.amount, currency)}</span> •{" "}
                {transaction.category || transaction.description || t("cat_other")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!undone && (
              <button
                type="button"
                onClick={handleUndoClick}
                disabled={isUndoing}
                className="flex items-center gap-1.5 rounded-xl border border-[var(--warning-soft)] bg-[var(--warning-soft)] hover:opacity-90 active:scale-95 px-3 py-1.5 text-xs font-bold text-[var(--warning)] transition cursor-pointer disabled:opacity-50"
              >
                {isUndoing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    <span>{t("processing")}</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    <span>
                      {t("undo_tx")} ({timeLeft}s)
                    </span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onDismiss}
              aria-label={t("close")}
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
