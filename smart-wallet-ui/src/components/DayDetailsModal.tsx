import React, { useEffect, useMemo } from "react";
import {
  Calendar,
  X,
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  RotateCcw,
  Receipt,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { DisplayTransaction } from "../api/types";
import { isTransactionInflow } from "../services/analytics.service";
import { formatMoney, formatLongDate } from "../lib/format";
import { IconTile } from "./ui/primitives";
import { usePreferences } from "../context/PreferencesContext";
import { useLanguage } from "../context/LanguageContext";
import { useTr } from "./useTr";

export interface DayDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  dateStr: string | null; // e.g. "2026-10-21" or ISO string
  transactions: DisplayTransaction[];
  currentAccountNumber?: string;
  onUndoTransaction?: (tx: DisplayTransaction) => Promise<void> | void;
}

const normalizeYMD = (raw: string | null): string => {
  if (!raw) return "";
  const d = new Date(raw);
  if (isNaN(d.getTime())) {
    return raw.slice(0, 10);
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const DayDetailsModal: React.FC<DayDetailsModalProps> = ({
  isOpen,
  onClose,
  dateStr,
  transactions,
  currentAccountNumber,
  onUndoTransaction,
}) => {
  const { currency } = usePreferences();
  const { t } = useLanguage();
  const tr = useTr();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const targetDateYMD = normalizeYMD(dateStr);

  // Filter transactions belonging to this day
  const dayTransactions = useMemo(() => {
    if (!targetDateYMD) return [];
    return transactions.filter((tx) => {
      if (!tx.timestamp) return false;
      const d = new Date(tx.timestamp);
      if (isNaN(d.getTime())) return false;
      const txYMD = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return txYMD === targetDateYMD;
    });
  }, [transactions, targetDateYMD]);

  // Calculate day totals
  const { totalInflow, totalOutflow, net } = useMemo(() => {
    let inflow = 0;
    let outflow = 0;

    for (const tx of dayTransactions) {
      const isCredit = isTransactionInflow(tx, currentAccountNumber);

      const amt = Number(tx.amount) || 0;
      if (isCredit) {
        inflow += amt;
      } else {
        outflow += amt;
      }
    }

    return {
      totalInflow: inflow,
      totalOutflow: outflow,
      net: inflow - outflow,
    };
  }, [dayTransactions, currentAccountNumber]);

  const displayDate = dateStr ? formatLongDate(dateStr) || dateStr : "";

  // After the hooks: the modal stays mounted while closed
  if (!isOpen || !dateStr) return null;

  const title = t("day_details_title");

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden
      />

      {/* Modal Dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${title} — ${displayDate}`}
        className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--surface-overlay)] p-6 shadow-2xl backdrop-blur-2xl ring-1 ring-white/10 animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[var(--line)]">
          <div className="flex items-center gap-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[var(--accent-15)] text-[var(--accent)]">
              <Calendar className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <p className="eyebrow !text-[10px] text-[var(--muted)]">{title}</p>
              <h2 className="text-base font-bold text-[var(--text)]">{displayDate}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="grid h-8 w-8 place-items-center rounded-xl text-[var(--muted)] hover:text-[var(--text)] hover:bg-white/5 transition cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {/* Calculation Cards */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-center">
            <p className="flex items-center justify-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <TrendingUp className="h-3 w-3" aria-hidden /> {t("daily_inflow")}
            </p>
            <p className="tabular mt-1 text-sm sm:text-base font-bold text-[var(--text)]" dir="ltr">
              +{formatMoney(totalInflow, currency)}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-center">
            <p className="flex items-center justify-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
              <TrendingDown className="h-3 w-3" aria-hidden /> {t("daily_outflow")}
            </p>
            <p className="tabular mt-1 text-sm sm:text-base font-bold text-[var(--text)]" dir="ltr">
              -{formatMoney(totalOutflow, currency)}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-center">
            <p className="flex items-center justify-center gap-1 text-[11px] font-medium text-[var(--muted)]">
              <Calculator className="h-3 w-3" aria-hidden /> {t("daily_net")}
            </p>
            <p
              dir="ltr"
              className={`tabular mt-1 text-sm sm:text-base font-bold ${
                net >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {formatMoney(net, currency, undefined, { signed: true })}
            </p>
          </div>
        </div>

        {/* Transactions List */}
        <div className="mt-5">
          <p className="eyebrow !text-[11px] text-[var(--muted)] mb-2 flex items-center justify-between">
            <span>
              {t("nav_transactions")} ({dayTransactions.length} {t("day_operations_count")})
            </span>
          </p>

          {dayTransactions.length === 0 ? (
            <div className="py-8 text-center text-[var(--muted)]">
              <Receipt className="mx-auto h-8 w-8 opacity-30 mb-2" aria-hidden />
              <p className="text-xs">
                {tr("day_empty", {
                  fr: "Aucune opération enregistrée pour ce jour.",
                  en: "No operations recorded for this day.",
                  ar: "لا توجد عمليات مسجلة لهذا اليوم.",
                })}
              </p>
            </div>
          ) : (
            <ul className="max-h-60 overflow-y-auto space-y-2 pe-1 divide-y divide-[var(--line)]">
              {dayTransactions.map((tx) => {
                const incoming = isTransactionInflow(tx, currentAccountNumber);

                const signedAmount = incoming ? Math.abs(tx.amount) : -Math.abs(tx.amount);
                const timeString = tx.timestamp
                  ? new Date(tx.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  : "";

                return (
                  <li
                    key={tx.id}
                    className="flex items-center justify-between pt-2.5 pb-1 px-1 rounded-xl hover:bg-[var(--surface-2)] transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <IconTile
                        icon={incoming ? ArrowDownLeft : ArrowUpRight}
                        tone={incoming ? "accent" : "negative"}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text)]">
                          {tx.description || (incoming ? t("mode_deposit") : t("mode_expense"))}
                        </p>
                        <p className="text-[10px] text-[var(--muted)]">
                          {tx.category || (incoming ? t("cat_revenues") : t("cat_other"))} • {timeString}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <p
                        dir="ltr"
                        className={`tabular text-xs font-bold ${
                          incoming ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--text)]"
                        }`}
                      >
                        {formatMoney(signedAmount, currency, undefined, { signed: true })}
                      </p>

                      {onUndoTransaction && (
                        <button
                          type="button"
                          onClick={() => onUndoTransaction(tx)}
                          title={t("undo_tx")}
                          aria-label={t("undo_tx")}
                          className="grid h-7 w-7 place-items-center rounded-lg text-amber-600 dark:text-amber-400/80 hover:text-amber-500 hover:bg-amber-500/10 transition cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-3)] transition cursor-pointer"
          >
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  );
};
