import { useCallback, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CloudOff, Receipt, RotateCcw } from "lucide-react";
import type { DisplayTransaction } from "../../api/types";
import BottomSheet from "../../components/ui/BottomSheet";
import Button from "../../components/ui/Button";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { formatDateTime, formatMoney } from "../../lib/format";
import type { Translations } from "../../lib/i18n";
import { isTransactionInflow } from "../../services/analytics.service";

const CATEGORY_KEYS: Record<string, keyof Translations> = {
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

/** Category options (user preferences first, then legacy ids) and a label lookup in the current language. */
// eslint-disable-next-line react-refresh/only-export-components
export function useCategoryLabels() {
  const { t, language } = useLanguage();
  const { categories } = usePreferences();

  const options = useMemo(() => {
    const field = language === "ar" ? "nameAr" : language === "en" ? "nameEn" : "nameFr";
    const map = new Map<string, string>(categories.map((c) => [c.id, c[field] || c.nameFr || c.id]));
    for (const [id, key] of Object.entries(CATEGORY_KEYS)) {
      if (!map.has(id)) map.set(id, t(key));
    }
    return Array.from(map);
  }, [categories, language, t]);

  const labelFor = useCallback(
    (id: string | null | undefined): string =>
      id ? options.find(([key]) => key === id)?.[1] ?? id : t("cat_other"),
    [options, t]
  );

  return { options, labelFor };
}

/** Signed amount, masked in discreet mode. */
export function TransactionAmount({ amount, incoming, className }: { amount: number; incoming: boolean; className: string }) {
  const { currency, discreetMode } = usePreferences();
  const signed = incoming ? Math.abs(amount) : -Math.abs(amount);
  return (
    <span dir="ltr" className={`tabular whitespace-nowrap font-bold ${incoming ? "text-[var(--positive)]" : "text-[var(--text)]"} ${className}`}>
      {discreetMode ? "••••" : formatMoney(signed, currency, undefined, { signed: true })}
    </span>
  );
}

function PendingBadge() {
  const { t } = useLanguage();
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 py-px text-[10px] font-semibold text-amber-800 dark:text-amber-400">
      <CloudOff className="h-2.5 w-2.5" aria-hidden /> {t("pending_sync_badge")}
    </span>
  );
}

export function TransactionTitle({ title, pending }: { title: string; pending?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span dir="auto" className="truncate font-semibold">{title}</span>
      {pending && <PendingBadge />}
    </span>
  );
}

export interface TransactionCardProps {
  transaction: DisplayTransaction;
  incoming: boolean;
  title: string;
  direction: string;
  counterpart: string;
}

/** Mobile list row. Phrasing content only, so it can sit inside a button. */
export function TransactionCard({ transaction: tx, incoming, title, direction, counterpart }: TransactionCardProps) {
  const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface)] ${incoming ? "text-[var(--accent-text)]" : "text-[var(--muted)]"}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1 text-sm text-[var(--text)]">
        <TransactionTitle title={title} pending={tx.pendingSync} />
        <span className="block truncate text-[12px] text-[var(--muted)]">{direction} : <bdi>{counterpart}</bdi></span>
      </span>
      <span className="shrink-0 text-end">
        <span className="block"><TransactionAmount amount={tx.amount} incoming={incoming} className="text-sm" /></span>
        <span className="block text-[11px] text-[var(--muted)]">{formatDateTime(tx.timestamp)}</span>
      </span>
    </span>
  );
}

export interface TransactionDetailSheetProps {
  transaction: DisplayTransaction | null;
  currentAccountNumber?: string;
  onClose: () => void;
  onUndo?: (tx: DisplayTransaction) => Promise<void> | void;
}

export default function TransactionDetailSheet({ transaction, ...props }: TransactionDetailSheetProps) {
  const tr = useTr();
  return (
    <BottomSheet
      isOpen={Boolean(transaction)}
      onClose={props.onClose}
      title={tr("tx_detail_title", { fr: "Détails de la transaction", ar: "تفاصيل المعاملة", en: "Transaction details" })}
      subtitle={transaction?.description || undefined}
      headerIcon={<Receipt className="h-5 w-5 text-[var(--accent)]" aria-hidden />}
      size="md"
    >
      {transaction && <Details key={transaction.id} transaction={transaction} {...props} />}
    </BottomSheet>
  );
}

function Details({
  transaction: tx,
  currentAccountNumber,
  onUndo,
}: TransactionDetailSheetProps & { transaction: DisplayTransaction }) {
  const { t, language } = useLanguage();
  const tr = useTr();
  const { showToast } = useToast();
  const { labelFor } = useCategoryLabels();
  const [undoing, setUndoing] = useState(false);

  const incoming = isTransactionInflow(tx, currentAccountNumber);
  const date = new Date(tx.timestamp);
  const locale = language === "ar" ? "ar-TN" : language === "en" ? "en-US" : "fr-TN";
  const Direction = incoming ? ArrowDownLeft : ArrowUpRight;

  const handleUndo = async () => {
    setUndoing(true);
    try {
      await onUndo?.(tx);
    } catch (err) {
      showToast({
        type: "error",
        message:
          err instanceof Error && err.message
            ? err.message
            : tr("undo_failed", { fr: "Impossible d'annuler l'opération.", ar: "تعذر إلغاء العملية.", en: "Could not undo the transaction." }),
      });
    } finally {
      setUndoing(false);
    }
  };

  const fields: [string, string | null | undefined, boolean?][] = [
    [
      tr("tx_date", { fr: "Date et heure", ar: "التاريخ والوقت", en: "Date and time" }),
      isNaN(date.getTime()) ? null : new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(date),
    ],
    [tr("tx_description", { fr: "Description", ar: "الوصف", en: "Description" }), tx.description],
    [tr("tx_sender", { fr: "Compte émetteur", ar: "حساب المرسل", en: "Sender account" }), tx.senderAccountNumber, true],
    [tr("tx_recipient", { fr: "Compte bénéficiaire", ar: "حساب المستلم", en: "Recipient account" }), tx.recipientAccountNumber, true],
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-2 text-center">
        <TransactionAmount amount={tx.amount} incoming={incoming} className="text-3xl" />
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
              incoming ? "bg-[var(--accent-10)] text-[var(--positive)]" : "bg-[var(--negative-15)] text-[var(--negative)]"
            }`}
          >
            <Direction className="h-3.5 w-3.5" aria-hidden />
            {incoming ? t("credit_type") : t("debit_type")}
          </span>
          <span className="rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-[var(--text)]">
            {labelFor(tx.category)}
          </span>
          {tx.pendingSync && <PendingBadge />}
        </div>
      </div>

      <dl className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4">
        {fields.map(([label, value, isAccount]) =>
          value ? (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
              <dt className="text-xs text-[var(--muted)]">{label}</dt>
              <dd
                dir={isAccount ? "ltr" : "auto"}
                className={`min-w-0 break-all text-sm font-medium text-[var(--text)] ${isAccount ? "font-mono" : ""}`}
              >
                {value}
              </dd>
            </div>
          ) : null
        )}
      </dl>

      {/* Offline entries have no server record yet, so there is nothing to undo */}
      {onUndo && !tx.pendingSync && (
        <Button variant="danger" block loading={undoing} onClick={handleUndo}>
          <RotateCcw className="h-4 w-4" aria-hidden /> {t("undo_tx")}
        </Button>
      )}
    </div>
  );
}
