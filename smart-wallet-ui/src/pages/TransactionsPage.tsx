import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useLiveQuery } from "dexie-react-hooks";
import { Minus, Plus, Receipt } from "lucide-react";
import type { DisplayTransaction, TransactionResponse } from "../api/types";
import DataTable, { type DataColumnDef } from "../components/data/DataTable";
import FilterBar, { filterTransactions, type TypeFilter } from "../components/data/FilterBar";
import { EmptyState, ErrorBoundary, ErrorState } from "../components/ui";
import BottomSheet from "../components/ui/BottomSheet";
import Button from "../components/ui/Button";
import { TransactionUndoToast } from "../components/ui/TransactionUndoToast";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { useTransactionsInfiniteQuery, useUndoTransactionMutation } from "../core/query";
import { getRepository, isTransactionInflow } from "../core/repository";
import QuickTransfer from "../features/dashboard/QuickTransfer";
import TransactionDetailSheet, { TransactionAmount, TransactionCard, TransactionMetaBadges, TransactionTitle, useCategoryLabels } from "../features/transactions/TransactionDetailSheet";
import { buildCsv } from "../lib/csv";
import { db, getCurrentOwnerId, type LocalTransaction } from "../lib/db";
import { formatShortDate } from "../lib/format";

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;
const time = (iso: string) => new Date(iso).getTime() || 0;
const rowId = (tx: DisplayTransaction) => (tx.pendingSync ? `pending-${tx.id}` : String(tx.id));

/** Same merge rule as DashBoard.tsx: offline entries not yet seen on the server go on top, newest first. */
function mergeWithPending(server: TransactionResponse[], local: LocalTransaction[], account?: string): DisplayTransaction[] {
  const pending: DisplayTransaction[] = local
    .filter((l) => !server.some((tx) =>
      tx.type === l.type &&
      Math.abs(Number(tx.amount) - Number(l.amount)) < 0.0005 &&
      Math.abs(time(tx.timestamp) - time(l.timestamp)) < DEDUPE_WINDOW_MS))
    .map((l) => ({
      id: -Number(l.id ?? Date.now()), // negative ids never collide with server ids
      amount: Number(l.amount),
      timestamp: l.timestamp,
      type: l.type,
      category: l.category ?? null,
      description: l.description ?? null,
      senderAccountNumber: l.type === "CREDIT" ? null : l.senderAccountNumber ?? account ?? null,
      recipientAccountNumber: l.type === "CREDIT" ? account ?? null : l.recipientAccountNumber ?? null,
      pendingSync: true,
    }));
  return [...pending, ...server].sort((a, b) => time(b.timestamp) - time(a.timestamp));
}

export default function TransactionsPage() {
  const { wallet, logout, refreshUserData } = useAuth();
  const { t } = useLanguage();
  const tr = useTr();
  const { currency } = usePreferences();
  const { showToast } = useToast();
  const { options, labelFor } = useCategoryLabels();
  const account = wallet?.accountNumber;

  const [search, setSearch] = useState("");
  const [type, setType] = useState<TypeFilter>("ALL");
  const [category, setCategory] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState<DisplayTransaction | null>(null);
  const [quickMode, setQuickMode] = useState<"expense" | "deposit" | null>(null);
  const [undoable, setUndoable] = useState<TransactionResponse | null>(null);
  const [exporting, setExporting] = useState(false);

  const [normalizedFrom, normalizedTo] = from && to && from > to ? [to, from] : [from, to];

  const txQuery = useTransactionsInfiniteQuery({
    category: category === "ALL" ? null : category,
    type: type === "ALL" ? null : type,
    q: search.trim() || null,
    dateFrom: normalizedFrom || null,
    dateTo: normalizedTo || null,
    limit: 100,
  });
  const undoMutation = useUndoTransactionMutation();

  const flattened = useMemo(
    () => txQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [txQuery.data]
  );
  const totalCount = txQuery.data?.pages[0]?.totalCount ?? flattened.length;

  const ownerId = getCurrentOwnerId();
  const pendingRows = useLiveQuery(
    () => db.transactions.where("ownerId").equals(ownerId).filter((tx) => tx.syncStatus !== "synced").toArray(),
    [ownerId],
    [] as LocalTransaction[]
  );
  const all = useMemo(
    // useLiveQuery keeps its previous result while re-querying, so re-check the owner here
    () => mergeWithPending(flattened, pendingRows.filter((tx) => tx.ownerId === ownerId), account),
    [flattened, pendingRows, ownerId, account]
  );

  useEffect(() => {
    if (
      axios.isAxiosError(txQuery.error) &&
      txQuery.error.response?.status === 401 &&
      localStorage.getItem("token") !== "sw-demo-session"
    ) {
      logout();
    }
  }, [txQuery.error, logout]);

  const filtered = useMemo(
    () => filterTransactions(all, { search, type, category, from, to }, account, labelFor),
    [all, search, type, category, from, to, account, labelFor]
  );

  const hasActiveFilters = Boolean(search.trim() || type !== "ALL" || category !== "ALL" || from || to);
  const loading = txQuery.isPending;

  const view = useCallback((tx: DisplayTransaction) => {
    const incoming = isTransactionInflow(tx, account);
    const counterpart = (incoming ? tx.senderAccountNumber : tx.recipientAccountNumber) || labelFor(tx.category);
    return {
      incoming,
      counterpart,
      signed: incoming ? Math.abs(tx.amount) : -Math.abs(tx.amount),
      title: tx.description?.trim() || labelFor(tx.category),
      direction: incoming
        ? tr("received_from", { fr: "Reçu de", ar: "من", en: "From" })
        : tr("sent_to", { fr: "Envoyé à", ar: "إلى", en: "To" }),
    };
  }, [account, labelFor, tr]);

  const amountNode = useCallback(
    (tx: DisplayTransaction) => <TransactionAmount amount={tx.amount} incoming={view(tx).incoming} className="text-sm" />,
    [view]
  );

  const columns = useMemo<DataColumnDef<DisplayTransaction>[]>(() => [
    { id: "date", header: tr("tx_col_date", { fr: "Date", ar: "التاريخ", en: "Date" }), accessorFn: (tx) => time(tx.timestamp), cell: ({ row }) => <span className="whitespace-nowrap text-[var(--muted)]">{formatShortDate(row.original.timestamp)}</span> },
    { id: "description", header: tr("tx_description", { fr: "Description", ar: "الوصف", en: "Description" }), accessorFn: (tx) => view(tx).title, cell: ({ row }) => <div className="min-w-0"><TransactionTitle title={view(row.original).title} pending={row.original.pendingSync} /><TransactionMetaBadges transaction={row.original} /></div>, meta: { className: "max-w-[16rem]" } },
    { id: "category", header: tr("tx_category_filter", { fr: "Catégorie", ar: "التصنيف", en: "Category" }), accessorFn: (tx) => labelFor(tx.category), cell: ({ row }) => labelFor(row.original.category) },
    { id: "account", header: tr("tx_col_account", { fr: "Compte / Sens", ar: "الحساب / الاتجاه", en: "Account / Direction" }), accessorFn: (tx) => view(tx).counterpart, cell: ({ row }) => <span className="text-xs text-[var(--muted)]">{view(row.original).direction} : <bdi>{view(row.original).counterpart}</bdi></span> },
    { id: "amount", header: tr("tx_col_amount", { fr: "Montant", ar: "المبلغ", en: "Amount" }), accessorFn: (tx) => view(tx).signed, cell: ({ row }) => amountNode(row.original), meta: { className: "!text-end" } },
  ], [tr, view, amountNode, labelFor]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const fullHistory = await getRepository().transactions.listAll();
      const mergedFull = mergeWithPending(
        Array.isArray(fullHistory) ? fullHistory : [],
        pendingRows.filter((tx) => tx.ownerId === ownerId),
        account
      );
      const exportRows = filterTransactions(mergedFull, { search, type, category, from, to }, account, labelFor);
      const headers = ["ID", "Date", "Type", "Description", "Category", "Sender", "Recipient", `Amount (${currency})`];
      const rows = exportRows.map((tx) => [
        tx.id, time(tx.timestamp) ? new Date(tx.timestamp).toISOString() : "", view(tx).incoming ? "CREDIT" : "DEBIT",
        tx.description || "", tx.category || "", tx.senderAccountNumber || "", tx.recipientAccountNumber || "", view(tx).signed,
      ]);
      const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), buildCsv(headers, rows)], { type: "text/csv;charset=utf-8;" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `releve_smartwallet_${new Date().toISOString().split("T")[0]}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      showToast({
        type: "error",
        message: tr("tx_load_error", { fr: "Impossible de charger l'historique des transactions", ar: "تعذر تحميل سجل المعاملات", en: "Unable to load transaction history" }),
      });
    } finally {
      setExporting(false);
    }
  };

  const undo = useCallback(async (tx: TransactionResponse) => {
    await undoMutation.mutateAsync(tx.id);
    await refreshUserData().catch(() => undefined);
    showToast({ type: "success", message: tr("undo_success", { fr: "Opération annulée.", ar: "تم إلغاء العملية.", en: "Transaction undone." }) });
  }, [undoMutation, refreshUserData, showToast, tr]);

  const dismissUndo = useCallback(() => setUndoable(null), []);

  const onQuickSuccess = (tx?: TransactionResponse) => {
    void refreshUserData().catch(() => undefined);
    if (tx?.id) setUndoable(tx);
    window.setTimeout(() => setQuickMode(null), 900);
  };

  const activeSelected = useMemo(
    () => (selected ? all.find((r) => rowId(r) === rowId(selected)) ?? selected : null),
    [selected, all]
  );

  const displayCount = Math.max(totalCount, filtered.length);

  return (
    <div className="flex min-w-0 flex-col gap-5 text-[var(--text)]">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[26px]">{t("nav_transactions")}</h1>
          <span className="tabular rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-semibold text-[var(--muted)]">{displayCount}</span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2 sm:flex">
          <Button variant="outline" className="min-w-0" onClick={() => setQuickMode("expense")}>
            <Minus className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{tr("pill_expense", { fr: "Saisir Dépense", ar: "إضافة مصروف", en: "Add Expense" })}</span>
          </Button>
          <Button className="min-w-0" onClick={() => setQuickMode("deposit")}>
            <Plus className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{tr("add_deposit", { fr: "Saisir Dépôt", ar: "إضافة إيداع", en: "Add Deposit" })}</span>
          </Button>
        </div>
      </div>

      <FilterBar
        searchQuery={search} onSearchChange={setSearch}
        selectedType={type} onTypeChange={setType}
        selectedCategory={category} onCategoryChange={setCategory} categoryOptions={options}
        dateFrom={from} onDateFromChange={setFrom}
        dateTo={to} onDateToChange={setTo}
        onResetDates={() => { setFrom(""); setTo(""); }}
        totalCount={displayCount} onExportCsv={() => void exportCsv()} exportDisabled={exporting || displayCount === 0}
      />

      {loading && all.length === 0 ? (
        <p role="status" className="py-12 text-center text-sm text-[var(--muted)]">{t("loading")}</p>
      ) : txQuery.isError && all.length === 0 ? (
        <ErrorState
          title={tr("tx_load_error", { fr: "Impossible de charger l'historique des transactions", ar: "تعذر تحميل سجل المعاملات", en: "Unable to load transaction history" })}
          onRetry={() => void txQuery.refetch()}
        />
      ) : (
        <ErrorBoundary>
          <DataTable
            data={filtered} columns={columns} getRowId={rowId} onRowClick={setSelected}
            renderMobileCard={(tx) => <TransactionCard transaction={tx} {...view(tx)} />} ariaLabel={t("history_title")} estimateRowHeight={56}
            emptyState={
              <EmptyState
                icon={Receipt}
                title={hasActiveFilters ? t("no_matching_tx") : t("no_transactions_yet")}
                description={hasActiveFilters ? t("no_matching_tx_hint") : t("no_transactions_recent")}
              />
            }
          />
          {txQuery.hasNextPage && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-xs text-[var(--muted)]">
              <span className="tabular">
                {flattened.length} / {totalCount}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void txQuery.fetchNextPage()}
                loading={txQuery.isFetchingNextPage}
              >
                {tr("tx_load_more", { fr: "Charger plus", ar: "تحميل المزيد", en: "Load more" })}
              </Button>
            </div>
          )}
        </ErrorBoundary>
      )}

      <TransactionDetailSheet
        transaction={activeSelected} currentAccountNumber={account} onClose={() => setSelected(null)}
        onUpdated={setSelected}
        onUndo={async (tx) => { await undo(tx); setSelected(null); }}
      />

      <BottomSheet isOpen={quickMode !== null} onClose={() => setQuickMode(null)} title={quickMode === "deposit" ? t("confirm_deposit") : t("confirm_expense")}>
        <QuickTransfer balance={wallet?.balance} initialMode={quickMode ?? "expense"} standalone onTransferSuccess={onQuickSuccess} />
      </BottomSheet>

      {undoable && <TransactionUndoToast key={undoable.id} transaction={undoable} onUndo={undo} onDismiss={dismissUndo} />}
    </div>
  );
}
