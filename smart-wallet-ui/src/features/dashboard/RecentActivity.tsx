import { ArrowDownLeft, ArrowUpRight, CloudOff, History, Receipt } from "lucide-react";
import { Card, CardAction, CardHeader } from "../../components/ui/Card";
import { formatDateTime, formatMoney } from "../../lib/format";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useTr } from "../../components/useTr";
import { isTransactionInflow } from "../../services/analytics.service";
import type { DisplayTransaction } from "../../api/types";

export interface RecentActivityProps {
  items: DisplayTransaction[];
  currentAccountNumber?: string;
  onViewAll?: () => void;
  maxItems?: number;
}

export default function RecentActivity({
  items,
  currentAccountNumber,
  onViewAll,
  maxItems = 5,
}: RecentActivityProps) {
  const { t } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode } = usePreferences();
  const displayed = items.slice(0, maxItems);

  return (
    <Card className="!p-5 sm:!p-6">
      <CardHeader
        title={t('recent_activity')}
        icon={History}
        action={onViewAll && <CardAction onClick={onViewAll}>{t('view_all')}</CardAction>}
      />

      {displayed.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center py-8 text-center text-[var(--subtle)]">
          <Receipt className="mb-3 h-8 w-8 opacity-40" />
          <p className="text-sm font-medium">{t('no_transactions_yet')}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">{t('no_transactions_recent')}</p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--line)]">
          {displayed.map((tItem) => {
            const incoming = isTransactionInflow(tItem, currentAccountNumber);

            const signedAmount = incoming ? Math.abs(tItem.amount) : -Math.abs(tItem.amount);
            const counterpart = incoming
              ? tItem.senderAccountNumber || tr("activity_incoming_p2p", { fr: "Virement entrant", ar: "تحويل وارد", en: "Incoming transfer" })
              : tItem.recipientAccountNumber || tItem.category || t('mode_expense');

            const label =
              tItem.description && tItem.description.trim() !== ""
                ? tItem.description
                : incoming
                ? tr("activity_received", { fr: "Virement reçu", ar: "تم استلام تحويل", en: "Transfer received" })
                : tr("activity_purchase", { fr: "Achat / Dépense", ar: "شراء / مصروف", en: "Purchase / Expense" });

            return (
              <li key={tItem.pendingSync ? `pending-${tItem.id}` : tItem.id} className="group flex items-center gap-3 rounded-lg px-2 py-2.5 transition-[background-color] duration-200 hover:bg-[var(--surface-2)]">
                <span
                  aria-hidden
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${
                    incoming
                      ? "border-[var(--line)] bg-[var(--surface-2)] text-[var(--positive)]"
                      : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)]"
                  }`}
                >
                  {incoming ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-[var(--text)]" dir="auto">
                    {label}
                    {tItem.pendingSync && (
                    <span
                      title={tr("activity_pending_hint", { fr: "Enregistrée hors-ligne, en attente de synchronisation", ar: "محفوظة دون اتصال، في انتظار المزامنة", en: "Saved offline, waiting to sync" })}
                      className="ms-1.5 inline-flex items-center gap-1 rounded-md border border-[var(--warning-soft)] bg-[var(--warning-soft)] px-1.5 py-px align-middle text-[10px] font-semibold text-[var(--warning)]"
                    >
                      <CloudOff className="h-2.5 w-2.5" aria-hidden /> {t("pending_sync_badge")}
                    </span>
                  )}
                  </p>
                  <p className="truncate text-[12px] text-[var(--muted)]">
                    {incoming
                      ? tr("activity_from", { fr: "Reçu de", ar: "من", en: "From" })
                      : tr("activity_to", { fr: "Envoyé à", ar: "إلى", en: "To" })}{" "}
                    : <bdi>{counterpart}</bdi>
                  </p>
                </div>
                <div className="text-end">
                  <p
                  className={`tabular text-[14px] font-semibold ${
                    incoming ? "text-[var(--positive)]" : "text-[var(--text)]"
                  }`}
                  >
                    {discreetMode ? "••••" : formatMoney(signedAmount, currency, undefined, { signed: true })}
                  </p>
                  <p className="text-[11px] text-[var(--subtle)]">
                    {formatDateTime(tItem.timestamp)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export { RecentActivity };
