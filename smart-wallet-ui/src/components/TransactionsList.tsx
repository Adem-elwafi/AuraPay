import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CloudOff,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Download,
  Filter,
  Receipt,
  Search,
  X,
} from "lucide-react";
import type { DisplayTransaction, TransactionResponse } from "../api/types";
import { getTransactionHistory } from "../services/transaction.service";
import { isTransactionInflow } from "../services/analytics.service";
import { buildCsv } from "../lib/csv";
import { formatDateTime, formatMoney } from "../lib/format";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useTr } from "./useTr";
import type { Language } from "../lib/i18n";

export interface TransactionsListProps {
  transactions?: DisplayTransaction[];
  autoLoad?: boolean;
  onLoad?: (transactions: TransactionResponse[]) => void;
  currentAccountNumber?: string;
  showControls?: boolean;
}

const LEGACY_CATEGORY_KEYS: Record<string, string> = {
  ALIMENTATION: "cat_food",
  CAFE: "cat_cafe",
  LOGEMENT: "cat_housing",
  FACTURES: "cat_bills",
  TRANSPORT: "cat_transport",
  SANTE: "cat_health",
  LOISIRS: "cat_leisure",
  SHOPPING: "cat_shopping",
  REVENUS: "cat_revenues",
  AUTRE: "cat_other",
};

type DatePreset = "ALL" | "TODAY" | "LAST_7" | "LAST_30" | "THIS_MONTH" | "CUSTOM";

const DATE_PRESETS: {
  value: DatePreset;
  labelKey: "all_dates" | "today" | "last_7_days" | "last_30_days" | "this_month" | "custom_range";
}[] = [
  { value: "ALL", labelKey: "all_dates" },
  { value: "TODAY", labelKey: "today" },
  { value: "LAST_7", labelKey: "last_7_days" },
  { value: "LAST_30", labelKey: "last_30_days" },
  { value: "THIS_MONTH", labelKey: "this_month" },
  { value: "CUSTOM", labelKey: "custom_range" },
];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const daysAgo = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);

// Parse an <input type="date"> value ("YYYY-MM-DD") as a local date, not UTC.
const parseInputDate = (value: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return isNaN(d.getTime()) ? null : d;
};

const getDateRange = (
  preset: DatePreset,
  customFrom: string,
  customTo: string
): { start: Date | null; end: Date | null } => {
  const now = new Date();
  switch (preset) {
    case "TODAY":
      return { start: startOfDay(now), end: endOfDay(now) };
    case "LAST_7":
      return { start: startOfDay(daysAgo(now, 6)), end: endOfDay(now) };
    case "LAST_30":
      return { start: startOfDay(daysAgo(now, 29)), end: endOfDay(now) };
    case "THIS_MONTH":
      return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: endOfDay(now) };
    case "CUSTOM": {
      let from = parseInputDate(customFrom);
      let to = parseInputDate(customTo);
      if (from && to && from > to) [from, to] = [to, from];
      return { start: from ? startOfDay(from) : null, end: to ? endOfDay(to) : null };
    }
    default:
      return { start: null, end: null };
  }
};

const NAME_FIELDS: Record<Language, "nameFr" | "nameEn" | "nameAr"> = {
  fr: "nameFr",
  en: "nameEn",
  ar: "nameAr",
};

const TransactionsList: React.FC<TransactionsListProps> = ({
  transactions: initialTransactions,
  autoLoad = false,
  onLoad,
  currentAccountNumber,
  showControls = false,
}) => {
  const { t, language } = useLanguage();
  const tr = useTr();
  const { currency, categories, discreetMode } = usePreferences();

  const [fetchedTransactions, setFetchedTransactions] = useState<DisplayTransaction[]>([]);
  const [loading, setLoading] = useState(() => Boolean(autoLoad && initialTransactions === undefined));
  const [error, setError] = useState<string | null>(null);

  // Filter States
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedType, setSelectedType] = useState("ALL");
  const [datePreset, setDatePreset] = useState<DatePreset>("ALL");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const transactions = useMemo(
    () => (Array.isArray(initialTransactions) ? initialTransactions : fetchedTransactions),
    [initialTransactions, fetchedTransactions]
  );

  // Build category map from active preferences + legacy i18n keys
  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    if (Array.isArray(categories)) {
      const field = NAME_FIELDS[language];
      for (const cat of categories) {
        if (cat && typeof cat === "object" && typeof cat.id === "string") {
          const label = cat[field] || cat.nameFr || cat.id;
          map.set(cat.id, label);
        }
      }
    }
    for (const [key, i18nKey] of Object.entries(LEGACY_CATEGORY_KEYS)) {
      if (!map.has(key)) {
        map.set(key, (t as (k: string) => string)(i18nKey));
      }
    }
    return map;
  }, [categories, language, t]);

  const getCategoryLabel = useCallback(
    (category: string | null | undefined): string => {
      if (!category) return t("cat_other");
      const fromMap = categoryOptions.get(category);
      if (fromMap) return fromMap;
      const i18nKey = LEGACY_CATEGORY_KEYS[category];
      return i18nKey ? (t as (k: string) => string)(i18nKey) : category;
    },
    [categoryOptions, t]
  );

  const getTransactionDisplay = useCallback(
    (tx: TransactionResponse) => {
      const catLabel = tx.category ? getCategoryLabel(tx.category) : null;
      const label =
        tx.description && tx.description.trim() !== ""
          ? tx.description
          : catLabel
            ? catLabel
            : tx.type === "CREDIT"
              ? tr("incoming_transfer", { fr: "Virement reçu", en: "Incoming transfer", ar: "تحويل وارد" })
              : tr("expense_default", { fr: "Achat / Dépense", en: "Purchase / Expense", ar: "شراء / مصروف" });
      return { label, categoryLabel: catLabel || t("cat_other") };
    },
    [getCategoryLabel, t, tr]
  );

  const dateRange = useMemo(
    () => getDateRange(datePreset, customFrom, customTo),
    [datePreset, customFrom, customTo]
  );
  const isDateFilterActive = datePreset !== "ALL";
  const hasActiveFilters =
    isDateFilterActive || searchQuery.trim() !== "" || selectedCategory !== "ALL" || selectedType !== "ALL";

  const resetDateFilter = () => {
    setDatePreset("ALL");
    setCustomFrom("");
    setCustomTo("");
  };

  useEffect(() => {
    if (!autoLoad || initialTransactions !== undefined) return;
    let cancelled = false;
    Promise.resolve()
      .then(() => {
        if (cancelled) return null;
        setLoading(true);
        setError(null);
        return getTransactionHistory();
      })
      .then((data) => {
        if (cancelled || !data) return;
        const safeData = Array.isArray(data) ? data : [];
        setFetchedTransactions(safeData);
        onLoad?.(safeData);
      })
      .catch((err) => {
        console.error("Error loading transactions:", err);
        if (!cancelled) {
          setError(
            tr("tx_load_error", {
              fr: "Impossible de charger l'historique des transactions",
              en: "Unable to load transaction history",
              ar: "تعذر تحميل سجل المعاملات",
            })
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [autoLoad, initialTransactions, onLoad, tr]);

  // Filter Logic
  const filteredTransactions = useMemo(() => {
    const list = Array.isArray(transactions) ? transactions : [];
    return list.filter((tx) => {
      const isCredit = isTransactionInflow(tx, currentAccountNumber);

      if (selectedType === "CREDIT" && !isCredit) return false;
      if (selectedType === "DEBIT" && isCredit) return false;

      if (selectedCategory !== "ALL" && (tx.category || "AUTRE") !== selectedCategory) return false;

      if (dateRange.start || dateRange.end) {
        const txDate = tx.timestamp ? new Date(tx.timestamp) : null;
        if (!txDate || isNaN(txDate.getTime())) return false;
        if (dateRange.start && txDate < dateRange.start) return false;
        if (dateRange.end && txDate > dateRange.end) return false;
      }

      const query = searchQuery.trim().toLowerCase();
      if (query) {
        const displayLabel = getTransactionDisplay(tx).label.toLowerCase();
        const description = (tx.description || "").toLowerCase();
        const sender = (tx.senderAccountNumber || "").toLowerCase();
        const recipient = (tx.recipientAccountNumber || "").toLowerCase();
        const categoryLabel = tx.category ? getCategoryLabel(tx.category).toLowerCase() : "";

        const matches =
          displayLabel.includes(query) ||
          description.includes(query) ||
          sender.includes(query) ||
          recipient.includes(query) ||
          categoryLabel.includes(query);

        if (!matches) return false;
      }

      return true;
    });
  }, [
    transactions,
    searchQuery,
    selectedCategory,
    selectedType,
    currentAccountNumber,
    dateRange,
    getTransactionDisplay,
    getCategoryLabel,
  ]);

  // Export to CSV
  const exportToCSV = () => {
    const headers = [
      "ID",
      "Date",
      "Type",
      "Description",
      "Category",
      "Sender",
      "Recipient",
      `Amount (${currency})`,
    ];

    const rows = filteredTransactions.map((tx) => {
      const isCredit = isTransactionInflow(tx, currentAccountNumber);
      let formattedDate = "";
      try {
        const d = tx.timestamp ? new Date(tx.timestamp) : null;
        if (d && !isNaN(d.getTime())) formattedDate = d.toISOString();
      } catch {
        formattedDate = "";
      }
      return [
        tx.id,
        formattedDate,
        isCredit ? "CREDIT" : "DEBIT",
        tx.description || "",
        tx.category || "",
        tx.senderAccountNumber || "",
        tx.recipientAccountNumber || "",
        isCredit ? Number(tx.amount) : -Number(tx.amount),
      ];
    });

    const csvContent = buildCsv(headers, rows);

    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `releve_smartwallet_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-[var(--muted)]">
        {t("loading")}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-[rgba(251,113,133,0.3)] bg-[var(--negative-15)] p-4 text-xs text-[var(--negative)]">
        <AlertCircle size={18} aria-hidden />
        <span>{error}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Search and Filters row */}
      {showControls && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" aria-hidden />
              <input
                type="text"
                placeholder={t("search_tx")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] py-2.5 ps-10 pe-4 text-xs text-[var(--text)] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent-soft)]"
              />
            </div>

            {/* Export CSV Button */}
            <button
              type="button"
              onClick={exportToCSV}
              disabled={filteredTransactions.length === 0}
              className="flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-ink)] transition hover:bg-[var(--accent-strong)] disabled:cursor-not-allowed disabled:opacity-50 shadow-xs shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden />
              {t("export_csv")}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              <Filter className="h-3 w-3" aria-hidden /> {t("filter")}
            </span>

            {/* Type Selector */}
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              aria-label={tr("tx_type_filter", { fr: "Type de transaction", ar: "نوع المعاملة", en: "Transaction type" })}
              className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] outline-none transition hover:border-[var(--line-strong)] focus:border-[var(--accent)] cursor-pointer"
            >
              <option value="ALL" className="bg-[var(--surface)] text-[var(--text)]">{t("all_types")}</option>
              <option value="CREDIT" className="bg-[var(--surface)] text-[var(--text)]">{t("credit_type")}</option>
              <option value="DEBIT" className="bg-[var(--surface)] text-[var(--text)]">{t("debit_type")}</option>
            </select>

            {/* Category Selector */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label={tr("tx_category_filter", { fr: "Catégorie", ar: "التصنيف", en: "Category" })}
              className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] outline-none transition hover:border-[var(--line-strong)] focus:border-[var(--accent)] cursor-pointer"
            >
              <option value="ALL" className="bg-[var(--surface)] text-[var(--text)]">{t("all_categories")}</option>
              {Array.from(categoryOptions.entries()).map(([key, label]) => (
                <option key={key} value={key} className="bg-[var(--surface)] text-[var(--text)]">
                  {label}
                </option>
              ))}
            </select>

            <span className="ms-auto text-[11px] text-[var(--muted)]">
              {filteredTransactions.length} {t("day_operations_count")}
            </span>
          </div>

          {/* Date Filter */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              <CalendarDays className="h-3 w-3" aria-hidden /> {t("date_filter")}
            </span>

            <select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value as DatePreset)}
              aria-label={t("date_filter")}
              className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] outline-none transition hover:border-[var(--line-strong)] focus:border-[var(--accent)] cursor-pointer"
            >
              {DATE_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value} className="bg-[var(--surface)] text-[var(--text)]">
                  {t(preset.labelKey)}
                </option>
              ))}
            </select>

            {datePreset === "CUSTOM" && (
              <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2.5 sm:w-auto">
                <label className="flex min-w-0 max-w-full flex-1 items-center gap-1.5 text-[11px] text-[var(--muted)] sm:flex-none">
                  <span className="shrink-0">{t("from_date")}</span>
                  <input
                    type="date"
                    value={customFrom}
                    max={customTo || undefined}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="w-full min-w-0 max-w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none transition hover:border-[var(--line-strong)] focus:border-[var(--accent)] cursor-pointer sm:w-auto"
                  />
                </label>
                <label className="flex min-w-0 max-w-full flex-1 items-center gap-1.5 text-[11px] text-[var(--muted)] sm:flex-none">
                  <span className="shrink-0">{t("to_date")}</span>
                  <input
                    type="date"
                    value={customTo}
                    min={customFrom || undefined}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="w-full min-w-0 max-w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none transition hover:border-[var(--line-strong)] focus:border-[var(--accent)] cursor-pointer sm:w-auto"
                  />
                </label>
              </div>
            )}

            {isDateFilterActive && (
              <button
                type="button"
                onClick={resetDateFilter}
                className="flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--muted)] transition hover:border-[var(--line-strong)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden /> {t("reset_filter")}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Transactions List */}
      <div
        tabIndex={0}
        role="region"
        aria-label={t("history_title")}
        className="flex flex-col gap-2 max-h-[460px] overflow-y-auto pe-1 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        {filteredTransactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-[var(--subtle)]">
            <Receipt size={36} className="mb-3 opacity-40" aria-hidden />
            {transactions.length > 0 && hasActiveFilters ? (
              <>
                <p className="text-sm font-medium">{t("no_matching_tx")}</p>
                <p className="mt-1 text-xs text-[var(--muted)]">{t("no_matching_tx_hint")}</p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium">{t("no_transactions_yet")}</p>
                <p className="mt-1 text-xs text-[var(--muted)]">{t("no_transactions_recent")}</p>
              </>
            )}
          </div>
        ) : (
          filteredTransactions.map((tx) => {
            const isCredit = isTransactionInflow(tx, currentAccountNumber);

            const { label, categoryLabel } = getTransactionDisplay(tx);
            const signedAmount = isCredit ? Math.abs(tx.amount) : -Math.abs(tx.amount);
            const counterpart = isCredit
              ? tx.senderAccountNumber ||
                tr("incoming_transfer", { fr: "Virement entrant", en: "Incoming transfer", ar: "تحويل وارد" })
              : tx.recipientAccountNumber || categoryLabel;

            const directionLabel = isCredit
              ? tr("received_from", { fr: "Reçu de", en: "From", ar: "من" })
              : tr("sent_to", { fr: "Envoyé à", en: "To", ar: "إلى" });

            return (
              <div
                key={tx.pendingSync ? `pending-${tx.id}` : tx.id}
                className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 transition hover:border-[var(--line-strong)] hover:bg-[var(--surface-3)] group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface)] ${
                      isCredit ? "text-[var(--accent-text)]" : "text-[var(--muted)]"
                    }`}
                  >
                    {isCredit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-semibold text-[var(--text)] group-hover:text-[var(--accent-text)] transition-colors">
                      {label}
                      {tx.pendingSync && (
                        <span
                          title={t("pending_sync_badge")}
                          className="ms-1.5 inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 py-px align-middle text-[9px] font-semibold text-amber-700 dark:text-amber-400"
                        >
                          <CloudOff className="h-2.5 w-2.5" aria-hidden /> {t("pending_sync_badge")}
                        </span>
                      )}
                    </h4>
                    <p className="truncate text-[12px] text-[var(--muted)]">
                      {directionLabel} : {counterpart}
                    </p>
                  </div>
                </div>

                <div className="text-end shrink-0 ms-3">
                  <div
                    dir="ltr"
                    className={`tabular text-sm font-bold ${
                      isCredit ? "text-[var(--positive)]" : "text-[var(--text)]"
                    }`}
                  >
                    {discreetMode ? "••••" : formatMoney(signedAmount, currency, undefined, { signed: true })}
                  </div>
                  {tx.timestamp && (
                    <p className="text-[10px] text-[var(--subtle)] mt-0.5">
                      {formatDateTime(tx.timestamp)}
                    </p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default TransactionsList;
export { TransactionsList };
