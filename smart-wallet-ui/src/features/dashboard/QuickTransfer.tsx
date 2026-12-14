import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  AtSign,
  Calendar,
  CheckCircle2,
  CircleDollarSign,
  CloudOff,
  FileText,
  ReceiptText,
  Send,
  Snowflake,
} from "lucide-react";
import axios from "axios";
import { getApiErrorMessage } from "../../api/axiosConfig";
import { Card, CardHeader } from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import TextField from "../../components/ui/TextField";
import { Avatar, Segmented, type SegmentOption } from "../../components/ui/primitives";
import { formatMoney } from "../../lib/format";
import { getCurrencyDecimals, hasValidPrecision, parseLocalizedAmount } from "../../lib/money";
import { useTr } from "../../components/useTr";
import { cn } from "../../lib/cn";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { DEFAULT_CATEGORIES, usePreferences } from "../../context/PreferencesContext";
import { createDeposit, createExpense, initiateTransfer } from "../../services/transaction.service";
import { syncEngine } from "../../services/syncEngine";
import type { TransactionCategory, TransactionResponse } from "../../api/types";

export interface Contact {
  id: string;
  name: string;
  walletId: string;
}

export interface QuickTransferProps {
  balance?: number;
  contacts?: Contact[];
  onTransferSuccess?: (tx?: TransactionResponse) => void;
  initialMode?: "p2p" | "expense" | "deposit";
  standalone?: boolean;
}

type Mode = "p2p" | "expense" | "deposit";

const PRESETS = [5, 10, 20, 50];

/** YYYY-MM-DD in the user's own time zone */
const toLocalDay = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function QuickTransfer({
  balance: propBalance,
  contacts = [],
  onTransferSuccess,
  initialMode = "p2p",
  standalone = false,
}: QuickTransferProps) {
  const { wallet, refreshUserData } = useAuth();
  const { t, language, isRtl } = useLanguage();
  const tr = useTr();
  const { discreetMode, currency, categories, cardFrozen, toggleCardFrozen } = usePreferences();
  const money = (value: number) => (discreetMode ? "••••" : formatMoney(value, currency));
  const currentBalance = propBalance !== undefined ? propBalance : wallet?.balance ?? 0;
  const symbol = currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : "$";
  const amountPlaceholder = getCurrencyDecimals(currency) === 3 ? "0.000" : "0.00";

  const modeOptions: SegmentOption<Mode>[] = [
    { value: "p2p", label: t("mode_p2p"), icon: ArrowLeftRight },
    { value: "expense", label: t("mode_expense"), icon: ReceiptText },
    { value: "deposit", label: t("mode_deposit"), icon: CircleDollarSign },
  ];

  const [mode, setMode] = useState<Mode>(initialMode);
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>("ALIMENTATION");
  const [selectedDate, setSelectedDate] = useState(() => toLocalDay(new Date()));
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "queued" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  // Follow the parent when it asks for another mode (adjusted during render, not in an effect)
  const [prevInitialMode, setPrevInitialMode] = useState(initialMode);
  if (initialMode !== prevInitialMode) {
    setPrevInitialMode(initialMode);
    setMode(initialMode);
    setStatus("idle");
    setErrorMessage("");
  }

  const selectable = categories.filter((c) => c.enabled && c.id !== "REVENUS");
  const enabledCategories = selectable.length > 0 ? selectable : DEFAULT_CATEGORIES;
  const activeCategory = (
    enabledCategories.some((c) => c.id === category) ? category : enabledCategories[0]?.id ?? "AUTRE"
  ) as TransactionCategory;

  const value = parseLocalizedAmount(amount);
  const remaining = mode === "deposit" ? currentBalance + value : currentBalance - value;
  // Every debit (transfer or expense) must be covered by the available balance
  const overBalance = (mode === "p2p" || mode === "expense") && value > currentBalance;
  const needsRecipient = mode === "p2p";
  const isFrozen = cardFrozen && mode === "expense";
  const invalidAmount = amount.trim() !== "" && !hasValidPrecision(value, currency);
  const shortRecipient = needsRecipient && recipient.trim().length > 0 && recipient.trim().length < 4;
  const canSubmit =
    !isFrozen &&
    hasValidPrecision(value, currency) &&
    !overBalance &&
    (!needsRecipient || recipient.trim().length >= 4) &&
    status !== "sending";

  const handleModeChange = (nextMode: Mode) => {
    setMode(nextMode);
    setStatus("idle");
    setErrorMessage("");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setStatus("sending");
    setErrorMessage("");

    try {
      const now = new Date();
      const timePart = now.toTimeString().split(" ")[0];
      const parsed = new Date(`${selectedDate}T${timePart}`);
      const customTimestamp = isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();

      let tx: TransactionResponse;
      if (mode === "p2p") {
        tx = await initiateTransfer({
          recipientAccountNumber: recipient.trim(),
          amount: value,
          description: description.trim() || tr("qt_default_p2p", { fr: "Virement P2P instantané", ar: "تحويل فوري", en: "Instant P2P transfer" }),
          timestamp: customTimestamp,
        });
      } else if (mode === "expense") {
        tx = await createExpense({
          amount: value,
          category: activeCategory,
          description: description.trim() || tr("qt_default_expense", { fr: "Dépense personnelle", ar: "مصروف شخصي", en: "Personal expense" }),
          timestamp: customTimestamp,
        });
      } else {
        tx = await createDeposit({
          amount: value,
          description: description.trim() || tr("qt_default_deposit", { fr: "Dépôt d'argent (Top-up)", ar: "إيداع أموال", en: "Money deposit (top-up)" }),
          timestamp: customTimestamp,
        });
      }

      setStatus("done");
      onTransferSuccess?.(tx);
      await refreshUserData().catch(() => undefined);

      setTimeout(() => {
        setStatus("idle");
        setAmount("");
        setRecipient("");
        setDescription("");
      }, 2400);
    } catch (err: unknown) {
      // Only a genuine network outage (no HTTP response) may fall back to the offline queue.
      // Any HTTP error (400 insufficient balance / invalid amount, 401, 5xx...) is a real rejection.
      const isNetworkError =
        (typeof navigator !== "undefined" && !navigator.onLine) ||
        (axios.isAxiosError(err) && !err.response);

      // A P2P transfer moves money between two accounts: it can never be deferred without the server.
      if (!isNetworkError || mode === "p2p") {
        setStatus("error");
        setErrorMessage(
          isNetworkError
            ? tr("qt_p2p_offline", {
                fr: "Connexion indisponible : un virement P2P nécessite une connexion au serveur. Réessayez une fois en ligne.",
                ar: "لا يوجد اتصال: التحويل يتطلب الاتصال بالخادم. أعد المحاولة عند عودة الشبكة.",
                en: "No connection: a P2P transfer needs the server. Try again once you are online.",
              })
            : getApiErrorMessage(err, tr("qt_generic_error", { fr: "Une erreur est survenue lors de l'opération", ar: "حدث خطأ أثناء العملية", en: "Something went wrong with this operation" }))
        );
        return;
      }

      try {
        const localTx = await syncEngine.enqueueTransaction({
          amount: value,
          type: mode === "deposit" ? "CREDIT" : "DEBIT",
          category: mode === "expense" ? activeCategory : "REVENUS",
          description:
            description.trim() ||
            (mode === "deposit"
              ? tr("qt_default_deposit_offline", { fr: "Dépôt d'argent (Hors-ligne)", ar: "إيداع أموال (دون اتصال)", en: "Money deposit (offline)" })
              : tr("qt_default_expense_offline", { fr: "Dépense personnelle (Hors-ligne)", ar: "مصروف شخصي (دون اتصال)", en: "Personal expense (offline)" })),
          senderAccountNumber: mode === "deposit" ? null : wallet?.accountNumber,
          recipientAccountNumber: mode === "deposit" ? wallet?.accountNumber : null,
        });

        const fallbackResponse: TransactionResponse = {
          id: typeof localTx.id === "number" ? -localTx.id : -Date.now(),
          amount: value,
          timestamp: localTx.timestamp,
          type: localTx.type,
          category: (localTx.category as TransactionCategory) || null,
          description: localTx.description ?? null,
          senderAccountNumber: mode === "deposit" ? null : wallet?.accountNumber ?? null,
          recipientAccountNumber: mode === "deposit" ? wallet?.accountNumber ?? null : null,
        };

        setStatus("queued");
        onTransferSuccess?.(fallbackResponse);

        setTimeout(() => {
          setStatus("idle");
          setAmount("");
          setDescription("");
        }, 2400);
      } catch (offlineErr) {
        console.error("Local storage error:", offlineErr);
        setStatus("error");
        setErrorMessage(
          tr("qt_local_failed", {
            fr: "Connexion indisponible et enregistrement local impossible. Réessayez plus tard.",
            ar: "لا يوجد اتصال وتعذر الحفظ محلياً. أعد المحاولة لاحقاً.",
            en: "No connection and the local save failed. Try again later.",
          })
        );
      }
    }
  };

  const body = (
    <>
      {!standalone && <CardHeader title={t("quick_transfer_title")} icon={ArrowLeftRight} />}
      <Segmented
        options={modeOptions}
        value={mode}
        onChange={handleModeChange}
        label={tr("qt_mode_label", { fr: "Type d'opération", ar: "نوع العملية", en: "Operation type" })}
        className={standalone ? "mb-4" : "mt-3.5"}
      />

      <div className="mt-3.5 flex items-center justify-between gap-3">
        <p className="text-[13px] leading-snug text-[var(--muted)]">
          {mode === "deposit" ? t("deposit_subtitle") : mode === "expense" ? t("expense_subtitle") : t("p2p_subtitle")}
        </p>
        <div className="shrink-0 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-1.5 text-end">
          <p className="text-[10px] font-medium text-[var(--muted)]">{t('balance_label')}</p>
          <p className="tabular text-[13px] font-semibold text-[var(--text)]">{money(currentBalance)}</p>
        </div>
      </div>

      <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
        {isFrozen && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs text-[var(--text)]"
          >
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <Snowflake className="h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" aria-hidden />
              {t("card_frozen_notice")}
            </span>
            <Button type="button" size="sm" variant="outline" onClick={toggleCardFrozen}>
              {t("unfreeze_card")}
            </Button>
          </div>
        )}

        {needsRecipient && (
          <>
            {contacts.length > 0 && (
              <div>
                <p className="eyebrow mb-1.5 !text-[10px] text-[var(--muted)]">{t('recent_contacts')}</p>
                <div className="flex items-center gap-2 overflow-x-auto py-1.5 px-1 -mx-1" aria-label={t("recent_contacts")}>
                  {contacts.map((c) => {
                    const active = recipient === c.walletId;
                    const displayLabel = c.name.startsWith("SW-") ? c.name : c.name.split(" ")[0];
                    return (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => setRecipient(c.walletId)}
                        title={`${c.name} (${c.walletId})`}
                        aria-label={`${tr("qt_choose", { fr: "Choisir", ar: "اختيار", en: "Choose" })} ${c.name}`}
                        aria-pressed={active}
                        className={cn(
                          "flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface-2)] p-1 pe-3 text-start transition cursor-pointer shrink-0 shadow-2xs",
                          active
                            ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--surface)] bg-[var(--accent-soft)] border-[var(--accent)]"
                            : "opacity-85 hover:opacity-100 hover:border-[var(--line-strong)] hover:bg-[var(--surface-3)]"
                        )}
                      >
                        <Avatar name={c.name} size={26} />
                        <span className="truncate text-xs font-semibold text-[var(--text)] max-w-[95px]">{displayLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <TextField
              icon={AtSign}
              placeholder={t('recipient_placeholder')}
              aria-label={tr("qt_recipient_label", { fr: "Identifiant destinataire", ar: "معرّف المستلم", en: "Recipient identifier" })}
              value={recipient}
              onChange={(e) => {
                setRecipient(e.target.value);
                if (status === "error") setStatus("idle");
              }}
            />
            {shortRecipient && (
              <p className="text-[12px] text-[var(--negative)]" aria-live="polite">
                {tr("qt_recipient_short", {
                  fr: "L'identifiant du destinataire doit contenir au moins 4 caractères.",
                  ar: "يجب أن يحتوي معرّف المستلم على 4 أحرف على الأقل.",
                  en: "The recipient identifier needs at least 4 characters.",
                })}
              </p>
            )}
          </>
        )}

        {mode === "expense" && (
          <div>
            <label htmlFor="qt-category" className="eyebrow mb-1.5 block !text-[10px] text-[var(--muted)]">
              {t('expense_category')}
            </label>
            <select
              id="qt-category"
              value={activeCategory}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-2.5 text-sm text-[var(--text)] outline-none transition focus:border-[var(--accent)] cursor-pointer"
            >
              {enabledCategories.map((c) => (
                <option key={c.id} value={c.id} className="bg-[var(--surface)] text-[var(--text)]">
                  {language === "ar" ? c.nameAr : language === "en" ? c.nameEn : c.nameFr}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Amount Input Card */}
        <div
          className={cn(
            "rounded-xl border bg-[var(--surface-2)] px-4 pb-3.5 pt-4 transition focus-within:bg-[var(--surface)]",
            overBalance || invalidAmount
              ? "border-[var(--negative)]"
              : "border-[var(--line)] focus-within:border-[var(--accent)]"
          )}
        >
          <label htmlFor="qt-amount" className="sr-only">
            {t('amount_label')}
          </label>
          <div className="flex items-baseline justify-center gap-2">
            <input
              id="qt-amount"
              inputMode="decimal"
              placeholder={amountPlaceholder}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value.replace(/[^\d٠-٩۰-۹٫٬.,\s]/g, ""));
                if (status === "error") setStatus("idle");
              }}
              style={{ width: `${Math.max(4, amount.length || 4) + 0.5}ch` }}
              className="tabular max-w-full min-w-0 bg-transparent text-center text-4xl sm:text-5xl font-semibold tracking-tight text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
            />
            <span className="text-2xl font-semibold text-[var(--muted)]">{symbol}</span>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2">
            {PRESETS.map((p) => (
              <button
                type="button"
                key={p}
                onClick={() => {
                  setAmount(String(p));
                  if (status === "error") setStatus("idle");
                }}
                className="tabular min-h-[40px] rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--line-strong)] hover:bg-[var(--surface-3)] active:scale-95 cursor-pointer"
              >
                {p} {symbol}
              </button>
            ))}
          </div>
        </div>

        {invalidAmount && (
          <p className="text-[12px] text-[var(--negative)]" role="alert">
            {t("invalid_amount_error")}
          </p>
        )}

        {/* Date de l'opération */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="qt-date" className="text-xs font-medium text-[var(--muted)] flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-[var(--muted)]" />
            <span>{tr("qt_date", { fr: "Date de l'opération", ar: "تاريخ العملية", en: "Operation date" })}</span>
          </label>
          <input
            id="qt-date"
            type="date"
            value={selectedDate}
            max={toLocalDay(new Date())}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-2.5 text-sm text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:bg-[var(--surface)] cursor-pointer"
          />
        </div>

        {/* Optional Description */}
        <TextField
          icon={FileText}
          placeholder={t('description_placeholder')}
          aria-label={t("description_placeholder")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <p
          className={cn(
            "tabular text-[12px]",
            overBalance ? "text-[var(--negative)]" : "text-[var(--muted)]"
          )}
          aria-live="polite"
        >
          {overBalance
            ? `${t('overbalance_warning')} (${money(currentBalance)}).`
            : `${t('estimated_balance')} ${money(remaining)}`}
        </p>

        {status === "error" && errorMessage && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-2xl border border-[rgba(251,113,133,0.3)] bg-[var(--negative-15)] px-4 py-3 text-xs text-[var(--negative)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {status === "queued" ? (
          <div
            role="status"
            className="flex h-12 items-center justify-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-4 text-center text-sm font-semibold text-amber-800 dark:text-amber-300"
          >
            <CloudOff className="h-4 w-4 shrink-0" />{" "}
            {tr("qt_queued", {
              fr: "Enregistré hors-ligne · en attente de synchronisation",
              ar: "تم الحفظ دون اتصال · في انتظار المزامنة",
              en: "Saved offline · waiting to sync",
            })}
          </div>
        ) : status === "done" ? (
          <div
            role="status"
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--accent-15)] text-sm font-semibold text-emerald-800 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-4 w-4" /> {t('op_success')}
          </div>
        ) : (
          <Button
            type="submit"
            size="lg"
            block
            loading={status === "sending"}
            disabled={!canSubmit}
          >
            {status === "sending"
              ? t('processing')
              : mode === "deposit"
              ? t('confirm_deposit')
              : mode === "expense"
              ? t('confirm_expense')
              : t('confirm_transfer')}
            {status !== "sending" && <Send className="h-4 w-4 rtl:-scale-x-100" />}
          </Button>
        )}
      </form>
    </>
  );

  if (standalone) {
    return <div className="w-full">{body}</div>;
  }

  return (
    <Card className="!p-5 sm:!p-6">
      {body}
    </Card>
  );
}

export { QuickTransfer };
