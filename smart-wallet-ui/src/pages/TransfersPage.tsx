import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ArrowRight, Check, Copy, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { TransactionResponse } from "../api/types";
import { Alert, Button, Card, CardHeader, EmptyState, PageHeader, Skeleton } from "../components/ui";
import { TransactionUndoToast } from "../components/ui/TransactionUndoToast";
import { Avatar } from "../components/ui/primitives";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useToast } from "../context/ToastContext";
import { extractQuickContacts } from "../core/categories";
import { QuickTransfer, RecentActivity } from "../features/dashboard";
import { getTransactionHistory, undoTransaction } from "../services/transaction.service";

export default function TransfersPage() {
  const { wallet, logout, refreshUserData } = useAuth();
  const { t } = useLanguage();
  const tr = useTr();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [transactions, setTransactions] = useState<TransactionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [undoable, setUndoable] = useState<TransactionResponse | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await getTransactionHistory();
      setTransactions(Array.isArray(data) ? data : []);
      setFailed(false);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 401 && localStorage.getItem("token") !== "sw-demo-session") {
        logout();
        return;
      }
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [logout]);

  const reload = useCallback(async () => {
    await Promise.all([load(), refreshUserData().catch(() => undefined)]);
  }, [load, refreshUserData]);

  useEffect(() => {
    queueMicrotask(() => void load());
    const onUpdate = () => void reload();
    window.addEventListener("vaultis-tx-updated", onUpdate);
    return () => window.removeEventListener("vaultis-tx-updated", onUpdate);
  }, [load, reload]);

  const contacts = useMemo(
    () => extractQuickContacts(transactions, wallet?.accountNumber),
    [transactions, wallet?.accountNumber]
  );
  // A P2P transfer is the only operation that carries both account numbers
  const transfers = useMemo(
    () => transactions.filter((tx) => tx.senderAccountNumber && tx.recipientAccountNumber),
    [transactions]
  );

  const onTransferSuccess = (tx?: TransactionResponse) => {
    void load();
    // Offline-queued entries have negative ids and cannot be undone on the server
    if (tx?.id && !(typeof tx.id === "number" && tx.id < 0)) setUndoable(tx);
  };

  const undo = useCallback(async (tx: TransactionResponse) => {
    await undoTransaction(tx.id);
    await reload();
    showToast({ type: "success", message: tr("undo_success", { fr: "Opération annulée.", ar: "تم إلغاء العملية.", en: "Transaction undone." }) });
  }, [reload, showToast, tr]);

  const dismissUndo = useCallback(() => setUndoable(null), []);

  const copy = async (account: string) => {
    try {
      await navigator.clipboard.writeText(account.replace(/\s/g, ""));
      setCopied(account);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      showToast({ type: "error", message: tr("copy_failed", { fr: "Copie impossible.", ar: "تعذر النسخ.", en: "Could not copy." }) });
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-5 text-[var(--text)]">
      <PageHeader
        title={t("mode_p2p")}
        subtitle={t("p2p_subtitle")}
        actions={
          <Button variant="outline" size="sm" to="/transactions">
            {t("nav_transactions")} <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
          </Button>
        }
      />

      {failed && (
        <Alert variant="danger" action={<Button variant="subtle" size="sm" onClick={() => void load()}>{t("retry")}</Button>}>
          {tr("tx_load_error", { fr: "Impossible de charger l'historique des transactions", ar: "تعذر تحميل سجل المعاملات", en: "Unable to load transaction history" })}
        </Alert>
      )}

      <div className="grid min-w-0 gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <Card>
            <QuickTransfer balance={wallet?.balance} contacts={contacts} initialMode="p2p" standalone onTransferSuccess={onTransferSuccess} />
          </Card>
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-5">
          <Card>
            <CardHeader title={t("recent_contacts")} icon={Users} />
            {loading ? (
              <Skeleton className="mt-4 h-28 w-full" />
            ) : contacts.length === 0 ? (
              <EmptyState
                icon={Users}
                title={tr("transfers_no_contacts", { fr: "Aucun contact récent", ar: "لا توجد جهات اتصال حديثة", en: "No recent contacts" })}
                description={tr("transfers_no_contacts_hint", { fr: "Vos bénéficiaires apparaîtront ici après un virement.", ar: "سيظهر المستفيدون هنا بعد أول تحويل.", en: "People you pay will show up here." })}
              />
            ) : (
              <ul className="mt-3 divide-y divide-[var(--line)]">
                {contacts.map((contact) => (
                  <li key={contact.id} className="flex min-w-0 items-center gap-3 py-2.5">
                    <Avatar name={contact.name} />
                    <div className="min-w-0 flex-1 text-start">
                      <p className="truncate text-sm font-semibold" dir="auto">{contact.name}</p>
                      <p className="tabular truncate font-mono text-xs text-[var(--muted)]">
                        <bdi dir="ltr">{contact.walletId}</bdi>
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => void copy(contact.walletId)} aria-label={`${t("copy")} ${contact.name}`}>
                      {copied === contact.walletId ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {loading ? (
            <Skeleton className="h-64 w-full rounded-2xl" />
          ) : (
            <RecentActivity items={transfers} currentAccountNumber={wallet?.accountNumber} onViewAll={() => navigate("/transactions")} />
          )}
        </div>
      </div>

      {undoable && <TransactionUndoToast key={undoable.id} transaction={undoable} onUndo={undo} onDismiss={dismissUndo} />}
    </div>
  );
}
