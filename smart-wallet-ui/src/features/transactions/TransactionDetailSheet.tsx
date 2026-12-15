import { useCallback, useId, useMemo, useState, type ChangeEvent } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CloudOff,
  GitFork,
  ImagePlus,
  Maximize2,
  Minimize2,
  Paperclip,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Tag,
  Trash2,
} from "lucide-react";
import type { z } from "zod";
import type { DisplayTransaction, TransactionResponse, UpdateTransactionRequest } from "../../api/types";
import Alert from "../../components/ui/Alert";
import BottomSheet from "../../components/ui/BottomSheet";
import Button from "../../components/ui/Button";
import Select from "../../components/ui/Select";
import TextField from "../../components/ui/TextField";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { useUpdateTransactionMutation } from "../../core/query";
import { isTransactionInflow } from "../../core/repository";
import {
  createTransactionEditSchema,
  translateValidation,
  type TransactionEditValues,
} from "../../core/validation";
import { formatDateTime, formatMoney } from "../../lib/format";
import type { Translations } from "../../lib/i18n";
import { addMoney, getCurrencyDecimals, parseLocalizedAmount, subMoney, toMinorUnits } from "../../lib/money";
import { compressReceiptImage } from "./receiptImage";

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
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--warning-soft)] bg-[var(--warning-soft)] px-1.5 py-px text-[10px] font-semibold text-[var(--warning)]">
      <CloudOff className="h-2.5 w-2.5" aria-hidden /> {t("pending_sync_badge")}
    </span>
  );
}

/** Phrasing-only metadata badges (up to 2 tags, split count, receipt paperclip). Safe inside buttons. */
export function TransactionMetaBadges({ transaction: tx }: { transaction: DisplayTransaction }) {
  const tr = useTr();
  const tags = tx.tags?.filter((tag) => tag.trim().length > 0) ?? [];
  const splitsCount = tx.splits?.length ?? 0;
  const hasReceipt = Boolean(tx.receiptUrl);

  if (tags.length === 0 && splitsCount === 0 && !hasReceipt) return null;

  const visibleTags = tags.slice(0, 2);
  const receiptLabel = tr("tx_has_receipt", { fr: "Reçu joint", ar: "إيصال مرفق", en: "Receipt attached" });
  const splitLabel = tr("tx_splits_badge", { fr: "Ventilée", ar: "مقسمة", en: "Split" });

  return (
    <span className="mt-1 flex flex-wrap items-center gap-1">
      {visibleTags.map((tag) => (
        <span
          key={tag}
          dir="auto"
          className="inline-flex max-w-[7rem] items-center gap-0.5 truncate rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-1.5 py-px text-[10px] font-medium text-[var(--muted)]"
        >
          <Tag className="h-2.5 w-2.5 shrink-0" aria-hidden />
          <span className="truncate">{tag}</span>
        </span>
      ))}
      {splitsCount > 0 && (
        <span
          title={`${splitLabel} (${splitsCount})`}
          aria-label={`${splitLabel} (${splitsCount})`}
          className="inline-flex items-center gap-0.5 rounded-full border border-[var(--accent-25)] bg-[var(--accent-10)] px-1.5 py-px text-[10px] font-semibold text-[var(--accent-text)]"
        >
          <GitFork className="h-2.5 w-2.5 shrink-0" aria-hidden />
          <span className="tabular">{splitsCount}</span>
        </span>
      )}
      {hasReceipt && (
        <span
          title={receiptLabel}
          aria-label={receiptLabel}
          className="inline-flex items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface-2)] p-0.5 text-[var(--muted)]"
        >
          <Paperclip className="h-2.5 w-2.5" aria-hidden />
        </span>
      )}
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
        <TransactionMetaBadges transaction={tx} />
      </span>
      <span className="shrink-0 text-end">
        <span className="block"><TransactionAmount amount={tx.amount} incoming={incoming} className="text-sm" /></span>
        <span className="block text-[11px] text-[var(--muted)]">{formatDateTime(tx.timestamp)}</span>
      </span>
    </span>
  );
}

function toLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

export interface TransactionDetailSheetProps {
  transaction: DisplayTransaction | null;
  currentAccountNumber?: string;
  onClose: () => void;
  onUndo?: (tx: DisplayTransaction) => Promise<void> | void;
  onUpdated?: (tx: TransactionResponse) => void;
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
  onUpdated,
}: TransactionDetailSheetProps & { transaction: DisplayTransaction }) {
  const { t, language } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode } = usePreferences();
  const { showToast } = useToast();
  const { labelFor } = useCategoryLabels();
  const [undoing, setUndoing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [receiptExpanded, setReceiptExpanded] = useState(false);
  const [savedTx, setSavedTx] = useState<DisplayTransaction | null>(null);
  const [prevTx, setPrevTx] = useState(tx);

  if (tx !== prevTx) {
    setPrevTx(tx);
    setSavedTx(null);
  }

  const currentTx = savedTx ?? tx;
  const incoming = isTransactionInflow(currentTx, currentAccountNumber);
  const date = new Date(currentTx.timestamp);
  const locale = language === "ar" ? "ar-TN" : language === "en" ? "en-US" : "fr-TN";
  const Direction = incoming ? ArrowDownLeft : ArrowUpRight;

  const handleUndo = async () => {
    setUndoing(true);
    try {
      await onUndo?.(currentTx);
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

  if (editing) {
    return (
      <EditTransactionForm
        tx={currentTx}
        onCancel={() => setEditing(false)}
        onSaved={(updated) => {
          setSavedTx(updated);
          onUpdated?.(updated);
          setEditing(false);
        }}
      />
    );
  }

  const fields: [string, string | null | undefined, boolean?][] = [
    [
      tr("tx_date", { fr: "Date et heure", ar: "التاريخ والوقت", en: "Date and time" }),
      isNaN(date.getTime()) ? null : new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(date),
    ],
    [tr("tx_description", { fr: "Description", ar: "الوصف", en: "Description" }), currentTx.description],
    [tr("tx_sender", { fr: "Compte émetteur", ar: "حساب المرسل", en: "Sender account" }), currentTx.senderAccountNumber, true],
    [tr("tx_recipient", { fr: "Compte bénéficiaire", ar: "حساب المستلم", en: "Recipient account" }), currentTx.recipientAccountNumber, true],
  ];

  const tags = currentTx.tags?.filter((tag) => tag.trim().length > 0) ?? [];
  const splits = currentTx.splits ?? [];
  const notes = currentTx.notes?.trim() ?? "";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-2 text-center">
        <TransactionAmount amount={currentTx.amount} incoming={incoming} className="text-3xl" />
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
            {labelFor(currentTx.category)}
          </span>
          {currentTx.pendingSync && <PendingBadge />}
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

      {notes && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3">
          <p className="mb-1 text-xs font-semibold text-[var(--muted)]">
            {tr("tx_notes", { fr: "Notes", ar: "ملاحظات", en: "Notes" })}
          </p>
          <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-[var(--text)]">
            {notes}
          </p>
        </div>
      )}

      {tags.length > 0 && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3">
          <p className="mb-2 text-xs font-semibold text-[var(--muted)]">
            {tr("tx_tags", { fr: "Tags", ar: "الوسوم", en: "Tags" })}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <span
                key={tag}
                dir="auto"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)]"
              >
                <Tag className="h-3 w-3 text-[var(--accent-text)]" aria-hidden />
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {splits.length > 0 && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3">
          <p className="mb-2 text-xs font-semibold text-[var(--muted)]">
            {tr("tx_splits", { fr: "Ventilation par catégorie", ar: "تقسيم حسب الفئة", en: "Category splits" })}
          </p>
          <ul className="divide-y divide-[var(--line)]">
            {splits.map((split, idx) => (
              <li key={`${split.category}-${idx}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate font-medium text-[var(--text)]">{labelFor(split.category)}</span>
                <span dir="ltr" className="tabular shrink-0 font-semibold text-[var(--text)]">
                  {discreetMode ? "••••" : formatMoney(split.amount, currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {currentTx.receiptUrl && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--muted)]">
              {tr("tx_receipt", { fr: "Reçu", ar: "الإيصال", en: "Receipt" })}
            </p>
            <button
              type="button"
              onClick={() => setReceiptExpanded((v) => !v)}
              aria-expanded={receiptExpanded}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)]"
            >
              {receiptExpanded ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden />
                  {tr("tx_receipt_collapse", { fr: "Réduire", ar: "تصغير", en: "Collapse" })}
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                  {tr("tx_receipt_expand", { fr: "Agrandir", ar: "تكبير", en: "Expand" })}
                </>
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setReceiptExpanded((v) => !v)}
            className="block w-full cursor-pointer overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <img
              src={currentTx.receiptUrl}
              alt={tr("tx_receipt_alt", { fr: "Reçu de la transaction", ar: "إيصال المعاملة", en: "Transaction receipt" })}
              className={receiptExpanded ? "max-h-[60dvh] w-full object-contain" : "h-32 w-full object-cover"}
            />
          </button>
        </div>
      )}

      {/* Offline entries have no server record yet, so there is nothing to edit or undo */}
      {!currentTx.pendingSync && (
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            block
            data-testid="tx-edit-btn"
            onClick={() => setEditing(true)}
          >
            <Pencil className="h-4 w-4" aria-hidden /> {t("edit")}
          </Button>
          {onUndo && (
            <Button variant="danger" block loading={undoing} onClick={handleUndo}>
              <RotateCcw className="h-4 w-4" aria-hidden /> {t("undo_tx")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

interface EditTransactionFormProps {
  tx: DisplayTransaction;
  onCancel: () => void;
  onSaved: (updated: TransactionResponse) => void;
}

function EditTransactionForm({ tx, onCancel, onSaved }: EditTransactionFormProps) {
  const { t } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode } = usePreferences();
  const { showToast } = useToast();
  const { options, labelFor } = useCategoryLabels();
  const updateMutation = useUpdateTransactionMutation();
  const notesId = useId();
  const receiptInputId = useId();

  const maxAmount = Math.abs(tx.amount);
  const decimals = getCurrencyDecimals(currency);
  const schema = useMemo(() => createTransactionEditSchema(maxAmount, currency), [maxAmount, currency]);
  type EditFormInput = z.input<typeof schema>;

  const categoryOptions = useMemo(() => {
    const mapped = options.map(([value, label]) => ({ value, label }));
    if (tx.category && !mapped.some((o) => o.value === tx.category)) {
      mapped.unshift({ value: tx.category, label: labelFor(tx.category) });
    }
    return mapped;
  }, [options, tx.category, labelFor]);

  const initialTimestampInput = useMemo(() => toLocalDateTimeInput(tx.timestamp), [tx.timestamp]);

  const [receiptUrl, setReceiptUrl] = useState<string | null>(tx.receiptUrl ?? null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EditFormInput, unknown, TransactionEditValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      category: tx.category || "AUTRE",
      description: tx.description ?? "",
      timestamp: initialTimestampInput,
      notes: tx.notes ?? "",
      tagsText: (tx.tags ?? []).join(", "),
      splits: (tx.splits ?? []).map((s) => ({
        category: s.category,
        amount: String(s.amount),
      })),
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "splits",
  });

  const watchedCategory = useWatch({ control, name: "category" });
  const watchedTagsText = useWatch({ control, name: "tagsText" }) ?? "";
  const watchedSplits = useWatch({ control, name: "splits" });

  const previewTags = useMemo(() => parseTags(watchedTagsText), [watchedTagsText]);

  const { remaining, exceedsTotal } = useMemo(() => {
    let sum = 0;
    for (const split of watchedSplits ?? []) {
      const parsed = parseLocalizedAmount(split?.amount ?? "");
      if (parsed > 0) {
        sum = addMoney(sum, parsed, decimals);
      }
    }
    return {
      remaining: subMoney(maxAmount, sum, decimals),
      exceedsTotal: toMinorUnits(sum, decimals) > toMinorUnits(maxAmount, decimals),
    };
  }, [watchedSplits, maxAmount, decimals]);

  const splitsRootError = errors.splits?.message ?? errors.splits?.root?.message;
  const splitAlertMessage =
    translateValidation(tr, splitsRootError) ??
    (exceedsTotal ? translateValidation(tr, "splitsExceedTotal") : undefined);

  const handleReceiptChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setReceiptBusy(true);
    setReceiptError(null);
    try {
      const compressed = await compressReceiptImage(file);
      setReceiptUrl(compressed);
    } catch (err) {
      setReceiptError(
        err instanceof Error && err.message
          ? err.message
          : tr("tx_receipt_error", {
              fr: "Impossible de traiter l'image du reçu.",
              ar: "تعذر معالجة صورة الإيصال.",
              en: "Could not process receipt image.",
            })
      );
    } finally {
      setReceiptBusy(false);
    }
  };

  const onSubmit = async (data: TransactionEditValues) => {
    setSubmitError(null);

    let nextTimestamp = tx.timestamp;
    if (data.timestamp && data.timestamp !== initialTimestampInput) {
      const parsed = new Date(data.timestamp);
      if (!Number.isNaN(parsed.getTime())) {
        nextTimestamp = parsed.toISOString();
      }
    }

    const patch: UpdateTransactionRequest = {
      category: data.category,
      description: data.description,
      timestamp: nextTimestamp,
      notes: data.notes.trim() ? data.notes.trim() : null,
      tags: parseTags(data.tagsText),
      splits: data.splits.map((s) => ({
        category: s.category,
        amount: parseLocalizedAmount(s.amount),
      })),
      receiptUrl: receiptUrl ?? null,
    };

    try {
      const updated = await updateMutation.mutateAsync({ id: tx.id, patch });
      showToast({
        type: "success",
        message: tr("tx_update_success", {
          fr: "Transaction mise à jour.",
          ar: "تم تحديث المعاملة.",
          en: "Transaction updated.",
        }),
      });
      onSaved(updated);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : tr("tx_update_failed", {
              fr: "Impossible de mettre à jour la transaction.",
              ar: "تعذر تحديث المعاملة.",
              en: "Could not update transaction.",
            });
      setSubmitError(message);
      showToast({ type: "error", message });
    }
  };

  const categoryLabel = tr("tx_category_filter", { fr: "Catégorie", ar: "التصنيف", en: "Category" });
  const notesLabel = tr("tx_notes", { fr: "Notes", ar: "ملاحظات", en: "Notes" });
  const splitAmountPlaceholder = decimals === 3 ? "0.000" : "0.00";

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      {submitError && <Alert variant="danger">{submitError}</Alert>}

      <Controller
        control={control}
        name="category"
        render={({ field }) => (
          <Select
            label={categoryLabel}
            ariaLabel={categoryLabel}
            options={categoryOptions}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />

      <TextField
        label={tr("tx_description", { fr: "Description", ar: "الوصف", en: "Description" })}
        placeholder={t("description_placeholder")}
        error={translateValidation(tr, errors.description?.message)}
        {...register("description")}
      />

      <TextField
        type="datetime-local"
        dir="ltr"
        inputClassName="text-start"
        label={tr("tx_date", { fr: "Date et heure", ar: "التاريخ والوقت", en: "Date and time" })}
        error={translateValidation(tr, errors.timestamp?.message)}
        {...register("timestamp")}
      />

      <div>
        <label htmlFor={notesId} className="mb-1 block text-xs font-semibold text-[var(--muted)]">
          {notesLabel}
        </label>
        <textarea
          id={notesId}
          aria-label={notesLabel}
          rows={3}
          dir="auto"
          placeholder={tr("tx_notes_placeholder", {
            fr: "Ajouter une note personnelle...",
            ar: "أضف ملاحظة شخصية...",
            en: "Add a personal note...",
          })}
          className="w-full min-w-0 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5 text-[15px] text-[var(--text)] placeholder:text-[var(--muted)] transition focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none"
          {...register("notes")}
        />
      </div>

      <div>
        <TextField
          label={tr("tx_tags", { fr: "Tags", ar: "الوسوم", en: "Tags" })}
          placeholder={tr("tx_tags_placeholder", { fr: "travail, voyage", ar: "عمل، سفر", en: "work, travel" })}
          hint={tr("tx_tags_hint", {
            fr: "Séparez les tags par des virgules",
            ar: "افصل الوسوم بفواصل",
            en: "Separate tags with commas",
          })}
          {...register("tagsText")}
        />
        {previewTags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {previewTags.map((tag) => (
              <span
                key={tag}
                dir="auto"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--line-strong)] bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-medium text-[var(--text)]"
              >
                <Tag className="h-3 w-3 text-[var(--accent-text)]" aria-hidden />
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Category Splits */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[var(--text)]">
              {tr("tx_splits", { fr: "Ventilation par catégorie", ar: "تقسيم حسب الفئة", en: "Category splits" })}
            </p>
            <p className={`text-[11px] font-medium ${exceedsTotal ? "text-[var(--negative)]" : "text-[var(--muted)]"}`}>
              {tr("tx_splits_remaining", { fr: "Reste à répartir :", ar: "المتبقي للتوزيع:", en: "Remaining unallocated:" })}{" "}
              <span dir="ltr" className="tabular font-semibold">
                {discreetMode ? "••••" : formatMoney(remaining, currency)}
              </span>
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              append({
                category: watchedCategory || categoryOptions[0]?.value || "AUTRE",
                amount: "",
              })
            }
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            {tr("tx_add_split", { fr: "Ajouter une part", ar: "إضافة تقسيم", en: "Add split" })}
          </Button>
        </div>

        {splitAlertMessage && (
          <Alert variant="danger" className="mt-3">
            {splitAlertMessage}
          </Alert>
        )}

        {fields.length > 0 && (
          <div className="mt-3 flex flex-col gap-2.5">
            {fields.map((field, index) => (
              <div key={field.id} className="flex items-start gap-2">
                <Controller
                  control={control}
                  name={`splits.${index}.category`}
                  render={({ field: splitField }) => (
                    <Select
                      ariaLabel={`${categoryLabel} ${index + 1}`}
                      options={categoryOptions}
                      value={splitField.value ?? "AUTRE"}
                      onChange={splitField.onChange}
                      className="min-w-0 flex-1"
                    />
                  )}
                />
                <TextField
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  placeholder={splitAmountPlaceholder}
                  aria-label={`${t("amount_label")} ${index + 1}`}
                  error={translateValidation(tr, errors.splits?.[index]?.amount?.message)}
                  className="w-28 shrink-0 sm:w-32"
                  {...register(`splits.${index}.amount`)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => remove(index)}
                  aria-label={tr("tx_remove_split", { fr: "Supprimer la part", ar: "حذف التقسيم", en: "Remove split" })}
                  className="mt-0.5 shrink-0 text-[var(--negative)] hover:bg-[var(--negative-15)]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Receipt Photo */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text)]">
            {tr("tx_receipt", { fr: "Reçu", ar: "الإيصال", en: "Receipt" })}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor={receiptInputId}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden />
              {receiptBusy
                ? t("loading")
                : receiptUrl
                  ? tr("tx_replace_receipt", { fr: "Remplacer le reçu", ar: "استبدال الإيصال", en: "Replace receipt" })
                  : tr("tx_add_receipt", { fr: "Joindre un reçu", ar: "إرفاق إيصال", en: "Attach receipt" })}
            </label>
            <input
              id={receiptInputId}
              type="file"
              accept="image/*"
              onChange={handleReceiptChange}
              disabled={receiptBusy || isSubmitting}
              className="sr-only"
            />
            {receiptUrl && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => {
                  setReceiptUrl(null);
                  setReceiptError(null);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                {tr("tx_remove_receipt", { fr: "Supprimer le reçu", ar: "حذف الإيصال", en: "Remove receipt" })}
              </Button>
            )}
          </div>
        </div>

        {receiptError && (
          <Alert variant="danger" className="mt-3">
            {receiptError}
          </Alert>
        )}

        {receiptUrl && (
          <div className="mt-3 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
            <img
              src={receiptUrl}
              alt={tr("tx_receipt_alt", { fr: "Reçu de la transaction", ar: "إيصال المعاملة", en: "Transaction receipt" })}
              className="h-28 w-full object-cover"
            />
          </div>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          block
          onClick={onCancel}
          disabled={isSubmitting || updateMutation.isPending}
        >
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          block
          data-testid="tx-save-btn"
          loading={isSubmitting || updateMutation.isPending}
          disabled={receiptBusy}
        >
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
