import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useLiveQuery } from "dexie-react-hooks";
import { Minus, Plus, Receipt } from "lucide-react";
import type { DisplayTransaction, TransactionResponse } from "../api/types";
import DataTable, { type DataColumnDef } from "../components/data/DataTable";
import FilterBar, { filterTransactions, type TypeFilter } from "../components/data/FilterBar";
import BottomSheet from "../components/ui/BottomSheet";
import Button from "../components/ui/Button";
import { TransactionUndoToast } from "../components/ui/TransactionUndoToast";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import QuickTransfer from "../features/dashboard/QuickTransfer";
import TransactionDetailSheet, { TransactionAmount, TransactionCard, TransactionTitle, useCategoryLabels } from "../features/transactions/TransactionDetailSheet";
import { buildCsv } from "../lib/csv";
import { db, getCurrentOwnerId, type LocalTransaction } from "../lib/db";
import { formatShortDate } from "../lib/format";
import { isTransactionInflow } from "../services/analytics.service";
import { getTransactionHistory, undoTransaction } from "../services/transaction.service";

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

  const [server, setServer] = useState<TransactionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [type, setType] = useState<TypeFilter>("ALL");
  const [category, setCategory] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState<DisplayTransaction | null>(null);
  const [quickMode, setQuickMode] = useState<"expense" | "deposit" | null>(null);
  const [undoable, setUndoable] = useState<TransactionResponse | null>(null);

  const ownerId = getCurrentOwnerId();
  const pendingRows = useLiveQuery(
    () => db.transactions.where("ownerId").equals(ownerId).filter((tx) => tx.syncStatus !== "synced").toArray(),
    [ownerId],
    [] as LocalTransaction[]
  );
  const all = useMemo(
    // useLiveQuery keeps its previous result while re-querying, so re-check the owner here
    () => mergeWithPending(server, pendingRows.filter((tx) => tx.ownerId === ownerId), account),
    [server, pendingRows, ownerId, account]
  );

  const load = useCallback(async () => {
    try {
      const data = await getTransactionHistory();
      setServer(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      // Offline: keep the last known history, pending entries are merged on top
      if (axios.isAxiosError(err) && !err.response) return;
      if (axios.isAxiosError(err) && err.response?.status === 401 && localStorage.getItem("token") !== "sw-demo-session") {
        logout();
        return;
      }
      showToast({ type: "error", message: tr("tx_load_error", { fr: "Impossible de charger l'historique des transactions", ar: "تعذر تحميل سجل المعاملات", en: "Unable to load transaction history" }) });
    } finally {
      setLoading(false);
    }
  }, [logout, showToast, tr]);

  const reload = useCallback(async () => {
    await Promise.all([load(), refreshUserData().catch(() => undefined)]);
  }, [load, refreshUserData]);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  useEffect(() => {
    const onUpdate = () => void reload();
    window.addEventListener("vaultis-tx-updated", onUpdate);
    return () => window.removeEventListener("vaultis-tx-updated", onUpdate);
  }, [reload]);

  const filtered = useMemo(
    () => filterTransactions(all, { search, type, category, from, to }, account, labelFor),
    [all, search, type, category, from, to, account, labelFor]
  );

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
    { id: "description", header: tr("tx_description", { fr: "Description", ar: "الوصف", en: "Description" }), accessorFn: (tx) => view(tx).title, cell: ({ row }) => <TransactionTitle title={view(row.original).title} pending={row.original.pendingSync} />, meta: { className: "max-w-[16rem]" } },
    { id: "category", header: tr("tx_category_filter", { fr: "Catégorie", ar: "التصنيف", en: "Category" }), accessorFn: (tx) => labelFor(tx.category), cell: ({ row }) => labelFor(row.original.category) },
    { id: "account", header: tr("tx_col_account", { fr: "Compte / Sens", ar: "الحساب / الاتجاه", en: "Account / Direction" }), accessorFn: (tx) => view(tx).counterpart, cell: ({ row }) => <span className="text-xs text-[var(--muted)]">{view(row.original).direction} : <bdi>{view(row.original).counterpart}</bdi></span> },
    { id: "amount", header: tr("tx_col_amount", { fr: "Montant", ar: "المبلغ", en: "Amount" }), accessorFn: (tx) => view(tx).signed, cell: ({ row }) => amountNode(row.original), meta: { className: "!text-end" } },
  ], [tr, view, amountNode, labelFor]);

  const exportCsv = () => {
    const headers = ["ID", "Date", "Type", "Description", "Category", "Sender", "Recipient", `Amount (${currency})`];
    const rows = filtered.map((tx) => [
      tx.id, time(tx.timestamp) ? new Date(tx.timestamp).toISOString() : "", view(tx).incoming ? "CREDIT" : "DEBIT",
      tx.description || "", tx.category || "", tx.senderAccountNumber || "", tx.recipientAccountNumber || "", view(tx).signed,
    ]);
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), buildCsv(headers, rows)], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `releve_smartwallet_${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const undo = useCallback(async (tx: TransactionResponse) => {
    await undoTransaction(tx.id);
    await reload();
    showToast({ type: "success", message: tr("undo_success", { fr: "Opération annulée.", ar: "تم إلغاء العملية.", en: "Transaction undone." }) });
  }, [reload, showToast, tr]);

  const dismissUndo = useCallback(() => setUndoable(null), []);

  const onQuickSuccess = (tx?: TransactionResponse) => {
    void load();
    if (tx?.id) setUndoable(tx);
    window.setTimeout(() => setQuickMode(null), 900);
  };

  return (
    <div className="flex min-w-0 flex-col gap-5 text-[var(--text)]">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[26px]">{t("nav_transactions")}</h1>
          <span className="tabular rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-semibold text-[var(--muted)]">{all.length}</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:flex">
          <Button variant="outline" onClick={() => setQuickMode("expense")}>
            <Minus className="h-4 w-4" aria-hidden /> {tr("pill_expense", { fr: "Saisir Dépense", ar: "إضافة مصروف", en: "Add Expense" })}
          </Button>
          <Button onClick={() => setQuickMode("deposit")}>
            <Plus className="h-4 w-4" aria-hidden /> {tr("add_deposit", { fr: "Saisir Dépôt", ar: "إضافة إيداع", en: "Add Deposit" })}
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
        totalCount={filtered.length} onExportCsv={exportCsv} exportDisabled={filtered.length === 0}
      />

      {loading && all.length === 0 ? (
        <p role="status" className="py-12 text-center text-sm text-[var(--muted)]">{t("loading")}</p>
      ) : (
        <DataTable
          data={filtered} columns={columns} getRowId={rowId} onRowClick={setSelected}
          renderMobileCard={(tx) => <TransactionCard transaction={tx} {...view(tx)} />} ariaLabel={t("history_title")} estimateRowHeight={56}
          emptyState={
            <div className="flex flex-col items-center py-12 text-center">
              <Receipt className="mb-3 h-9 w-9 text-[var(--muted)]" aria-hidden />
              <p className="text-sm font-medium">{all.length > 0 ? t("no_matching_tx") : t("no_transactions_yet")}</p>
              <p className="mt-1 text-xs text-[var(--muted)]">{all.length > 0 ? t("no_matching_tx_hint") : t("no_transactions_recent")}</p>
            </div>
          }
        />
      )}

      <TransactionDetailSheet
        transaction={selected} currentAccountNumber={account} onClose={() => setSelected(null)}
        onUndo={async (tx) => { await undo(tx); setSelected(null); }}
      />

      <BottomSheet isOpen={quickMode !== null} onClose={() => setQuickMode(null)} title={quickMode === "deposit" ? t("confirm_deposit") : t("confirm_expense")}>
        <QuickTransfer balance={wallet?.balance} initialMode={quickMode ?? "expense"} standalone onTransferSuccess={onQuickSuccess} />
      </BottomSheet>

      {undoable && <TransactionUndoToast key={undoable.id} transaction={undoable} onUndo={undo} onDismiss={dismissUndo} />}
    </div>
  );
}
