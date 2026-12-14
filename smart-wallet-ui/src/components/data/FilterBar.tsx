import { Download, Search, X } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { useTr } from "../useTr";
import type { DisplayTransaction } from "../../api/types";
import { isTransactionInflow } from "../../services/analytics.service";

export type TypeFilter = "ALL" | "CREDIT" | "DEBIT";

export interface TransactionFilters {
  search: string;
  type: TypeFilter;
  category: string;
  from: string;
  to: string;
}

/** Applies the bar's criteria. Dates are local days, inclusive, and accepted in either order. */
// eslint-disable-next-line react-refresh/only-export-components
export function filterTransactions(
  list: DisplayTransaction[],
  { search, type, category, from, to }: TransactionFilters,
  account: string | undefined,
  labelFor: (category: string | null) => string
): DisplayTransaction[] {
  const query = search.trim().toLowerCase();
  const [first, last] = from && to && from > to ? [to, from] : [from, to];
  const start = first ? new Date(`${first}T00:00:00`).getTime() : -Infinity;
  const end = last ? new Date(`${last}T23:59:59.999`).getTime() : Infinity;

  return list.filter((tx) => {
    if (type !== "ALL" && isTransactionInflow(tx, account) !== (type === "CREDIT")) return false;
    if (category !== "ALL" && (tx.category || "AUTRE") !== category) return false;
    const at = new Date(tx.timestamp).getTime() || 0;
    if (at < start || at > end) return false;
    return (
      !query ||
      [tx.description, tx.senderAccountNumber, tx.recipientAccountNumber, labelFor(tx.category)].some((field) =>
        field?.toLowerCase().includes(query)
      )
    );
  });
}

export interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  selectedType: TypeFilter;
  onTypeChange: (val: TypeFilter) => void;
  selectedCategory: string;
  onCategoryChange: (val: string) => void;
  categoryOptions: Array<[string, string]>;
  dateFrom: string;
  onDateFromChange: (val: string) => void;
  dateTo: string;
  onDateToChange: (val: string) => void;
  onResetDates: () => void;
  totalCount: number;
  onExportCsv?: () => void;
  exportDisabled?: boolean;
}

const CONTROL =
  "w-full min-w-0 max-w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text)] outline-none transition hover:border-[var(--line-strong)] focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]";
const OPTION = "bg-[var(--surface)] text-[var(--text)]";

export default function FilterBar({
  searchQuery,
  onSearchChange,
  selectedType,
  onTypeChange,
  selectedCategory,
  onCategoryChange,
  categoryOptions,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  onResetDates,
  totalCount,
  onExportCsv,
  exportDisabled = false,
}: FilterBarProps) {
  const { t } = useLanguage();
  const tr = useTr();

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" aria-hidden />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t("search_tx")}
            aria-label={t("search_tx")}
            className={`${CONTROL} ps-10 placeholder:text-[var(--muted)]`}
          />
        </div>
        {onExportCsv && (
          <button
            type="button"
            onClick={onExportCsv}
            disabled={exportDisabled}
            className="flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-ink)] transition hover:bg-[var(--accent-strong)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden />
            {t("export_csv")}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <select
          value={selectedType}
          onChange={(e) => onTypeChange(e.target.value as TypeFilter)}
          aria-label={tr("tx_type_filter", { fr: "Type de transaction", ar: "نوع المعاملة", en: "Transaction type" })}
          className={`${CONTROL} cursor-pointer self-end`}
        >
          <option value="ALL" className={OPTION}>{t("all_types")}</option>
          <option value="CREDIT" className={OPTION}>{t("credit_type")}</option>
          <option value="DEBIT" className={OPTION}>{t("debit_type")}</option>
        </select>

        <select
          value={selectedCategory}
          onChange={(e) => onCategoryChange(e.target.value)}
          aria-label={tr("tx_category_filter", { fr: "Catégorie", ar: "التصنيف", en: "Category" })}
          className={`${CONTROL} cursor-pointer self-end`}
        >
          <option value="ALL" className={OPTION}>{t("all_categories")}</option>
          {categoryOptions.map(([id, label]) => (
            <option key={id} value={id} className={OPTION}>{label}</option>
          ))}
        </select>

        <label className="flex min-w-0 flex-col gap-1 text-[11px] text-[var(--muted)]">
          {t("from_date")}
          <input
            type="date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(e) => onDateFromChange(e.target.value)}
            aria-label={t("from_date")}
            className={CONTROL}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-[11px] text-[var(--muted)]">
          {t("to_date")}
          <input
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(e) => onDateToChange(e.target.value)}
            aria-label={t("to_date")}
            className={CONTROL}
          />
        </label>
      </div>

      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
        <span role="status" className="text-[11px] text-[var(--muted)]">
          {totalCount} {t("day_operations_count")}
        </span>
        {(dateFrom || dateTo) && (
          <button
            type="button"
            onClick={onResetDates}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--muted)] transition hover:border-[var(--line-strong)] hover:text-[var(--text)]"
          >
            <X className="h-3 w-3" aria-hidden /> {t("reset_filter")}
          </button>
        )}
      </div>
    </div>
  );
}
