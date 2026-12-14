import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ArrowLeftRight, Coins, Plus, RefreshCw, Star, Wallet as WalletIcon } from "lucide-react";
import { z } from "zod";
import { getApiErrorMessage } from "../../api/axiosConfig";
import type { Wallet, WalletType } from "../../api/types";
import { Alert, BottomSheet, Button, Card, CardHeader, Select, Skeleton, TextField } from "../../components/ui";
import { Badge } from "../../components/ui/primitives";
import { useTr } from "../../components/useTr";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import {
  useCreateWalletMutation,
  useInterWalletTransferMutation,
  useWalletsQuery,
} from "../../core/query";
import { createWalletFormSchema, translateValidation, type WalletFormValues } from "../../core/validation";
import { cn } from "../../lib/cn";
import { formatMoney } from "../../lib/format";
import { computeNetWorth, convertMoney, FX_RATES_TO_TND, getFxRate } from "../../lib/fx";
import { getCurrencyDecimals, hasValidPrecision, parseLocalizedAmount, toMinorUnits } from "../../lib/money";

const walletKey = (w: Wallet): string => String(w.id ?? w.accountNumber);

interface TransferFormValues {
  fromWalletId: string;
  toWalletId: string;
  amount: string;
  description: string;
}

export default function WalletSwitcherPanel() {
  const { refreshUserData } = useAuth();
  const { t, isRtl } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode } = usePreferences();
  const { showToast } = useToast();

  const walletsQuery = useWalletsQuery();
  const createWalletMutation = useCreateWalletMutation();
  const interWalletTransferMutation = useInterWalletTransferMutation();

  const [newWalletOpen, setNewWalletOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);

  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);

  const netWorth = useMemo(() => computeNetWorth(wallets, currency), [wallets, currency]);
  const money = (value: number, curr: string = currency) => (discreetMode ? "••••" : formatMoney(value, curr));

  const walletTypeLabel = (type?: WalletType): string => {
    switch (type) {
      case "CASH":
        return tr("wallet_type_cash", { fr: "Espèces", ar: "نقدي", en: "Cash" });
      case "SAVINGS":
        return tr("wallet_type_savings", { fr: "Épargne", ar: "ادخار", en: "Savings" });
      case "FX":
        return tr("wallet_type_fx", { fr: "Devises", ar: "عملات أجنبية", en: "FX" });
      case "MAIN":
      default:
        return tr("wallet_type_main", { fr: "Principal", ar: "رئيسي", en: "Main" });
    }
  };

  /* -------------------------------------------------------- Create Wallet form */
  const walletSchema = useMemo(() => createWalletFormSchema(), []);
  const {
    control: newWalletControl,
    register: registerNewWallet,
    handleSubmit: handleNewWalletSubmit,
    reset: resetNewWallet,
    formState: { errors: newWalletErrors },
  } = useForm<WalletFormValues>({
    resolver: zodResolver(walletSchema),
    defaultValues: {
      label: "",
      currency: "EUR",
      walletType: "FX",
      initialBalance: "",
    },
  });

  const selectedNewCurrency = useWatch({ control: newWalletControl, name: "currency" }) || "TND";
  const newWalletSymbol =
    selectedNewCurrency === "TND" ? (isRtl ? "د.ت" : "DT") : selectedNewCurrency === "EUR" ? "€" : "$";

  const openNewWalletModal = () => {
    setCreateError(null);
    resetNewWallet({
      label: "",
      currency: "EUR",
      walletType: "FX",
      initialBalance: "",
    });
    setNewWalletOpen(true);
  };

  const onCreateWallet = async (data: WalletFormValues) => {
    setCreateError(null);
    try {
      const rawBalance = data.initialBalance;
      const trimmed = typeof rawBalance === "string" ? rawBalance.trim() : String(rawBalance);
      const initialBalance = trimmed === "" ? 0 : parseLocalizedAmount(trimmed);

      await createWalletMutation.mutateAsync({
        label: data.label.trim(),
        currency: data.currency.trim().toUpperCase(),
        walletType: data.walletType,
        initialBalance,
      });
      await refreshUserData();
      setNewWalletOpen(false);
      showToast({
        type: "success",
        message: tr("wallet_created_toast", {
          fr: "Portefeuille créé avec succès.",
          ar: "تم إنشاء المحفظة بنجاح.",
          en: "Wallet created successfully.",
        }),
      });
    } catch (err) {
      setCreateError(
        getApiErrorMessage(
          err,
          tr("wallet_create_failed", {
            fr: "Impossible de créer le portefeuille.",
            ar: "تعذر إنشاء المحفظة.",
            en: "Could not create wallet.",
          })
        )
      );
    }
  };

  /* -------------------------------------------------- Inter-wallet transfer form */
  const transferSchema = useMemo(
    () =>
      z
        .object({
          fromWalletId: z.string().min(1),
          toWalletId: z.string().min(1),
          amount: z.string(),
          description: z.string().trim(),
        })
        .superRefine((data, ctx) => {
          const from = wallets.find((w) => walletKey(w) === data.fromWalletId);
          const to = wallets.find((w) => walletKey(w) === data.toWalletId);

          if (!from) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["fromWalletId"],
              message: tr("wallet_source_required", {
                fr: "Sélectionnez un portefeuille source.",
                ar: "اختر محفظة المصدر.",
                en: "Select a source wallet.",
              }),
            });
          }

          if (!to || data.fromWalletId === data.toWalletId) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["toWalletId"],
              message: tr("wallet_must_differ", {
                fr: "Le portefeuille de destination doit être différent.",
                ar: "يجب اختيار محفظة وجهة مختلفة.",
                en: "Destination wallet must be different.",
              }),
            });
          }

          const fromCurrency = from?.currency || "TND";
          const trimmed = data.amount.trim();
          if (!trimmed) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["amount"],
              message: tr("amount_required_error", {
                fr: "Saisissez un montant.",
                ar: "أدخل المبلغ.",
                en: "Enter an amount.",
              }),
            });
            return;
          }

          const parsed = parseLocalizedAmount(trimmed);
          if (!hasValidPrecision(parsed, fromCurrency)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["amount"],
              message: t("invalid_amount_error"),
            });
            return;
          }

          if (from) {
            const decimals = getCurrencyDecimals(fromCurrency);
            if (toMinorUnits(parsed, decimals) > toMinorUnits(from.balance, decimals)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["amount"],
                message: t("overbalance_warning"),
              });
            }
          }
        }),
    [wallets, t, tr]
  );

  const {
    control: transferControl,
    register: registerTransfer,
    handleSubmit: handleTransferSubmit,
    reset: resetTransfer,
    formState: { errors: transferErrors },
  } = useForm<TransferFormValues>({
    resolver: zodResolver(transferSchema),
    defaultValues: {
      fromWalletId: "",
      toWalletId: "",
      amount: "",
      description: "",
    },
  });

  const [watchedFromId, watchedToId, watchedAmount] = useWatch({
    control: transferControl,
    name: ["fromWalletId", "toWalletId", "amount"],
  });

  const fromWallet = wallets.find((w) => walletKey(w) === watchedFromId);
  const toWallet = wallets.find((w) => walletKey(w) === watchedToId);
  const parsedTransferAmt = parseLocalizedAmount(watchedAmount || "");
  const showFxPreview = Boolean(
    fromWallet && toWallet && walletKey(fromWallet) !== walletKey(toWallet) && parsedTransferAmt > 0
  );
  const convertedPreview = showFxPreview && fromWallet && toWallet
    ? convertMoney(parsedTransferAmt, fromWallet.currency, toWallet.currency)
    : 0;
  const fxRatePreview = showFxPreview && fromWallet && toWallet
    ? getFxRate(fromWallet.currency, toWallet.currency)
    : 1;

  const openTransferModal = () => {
    if (wallets.length < 2) return;
    const first = walletKey(wallets[0]);
    const second = walletKey(wallets[1]);
    setTransferError(null);
    resetTransfer({
      fromWalletId: first,
      toWalletId: second,
      amount: "",
      description: "",
    });
    setTransferOpen(true);
  };

  const onTransferSubmit = async (data: TransferFormValues) => {
    setTransferError(null);
    try {
      const amount = parseLocalizedAmount(data.amount);
      await interWalletTransferMutation.mutateAsync({
        fromWalletId: data.fromWalletId,
        toWalletId: data.toWalletId,
        amount,
        description: data.description.trim() || undefined,
      });
      await refreshUserData();
      setTransferOpen(false);
      showToast({
        type: "success",
        message: tr("wallet_transfer_success", {
          fr: "Transfert entre portefeuilles effectué.",
          ar: "تم التحويل بين المحافظ بنجاح.",
          en: "Inter-wallet transfer completed.",
        }),
      });
    } catch (err) {
      setTransferError(
        getApiErrorMessage(
          err,
          tr("wallet_transfer_failed", {
            fr: "Impossible d'effectuer le transfert.",
            ar: "تعذر إتمام التحويل.",
            en: "Could not complete transfer.",
          })
        )
      );
    }
  };

  const walletSelectOptions = wallets.map((w) => ({
    value: walletKey(w),
    label: `${w.label || w.accountNumber} · ${discreetMode ? `•••• ${w.currency}` : formatMoney(w.balance, w.currency)}`,
  }));

  const currencyOptions = [
    { value: "TND", label: "TND — Dinar tunisien" },
    { value: "EUR", label: "EUR — Euro (€)" },
    { value: "USD", label: "USD — US Dollar ($)" },
  ];

  const walletTypeOptions = [
    { value: "MAIN", label: walletTypeLabel("MAIN") },
    { value: "CASH", label: walletTypeLabel("CASH") },
    { value: "SAVINGS", label: walletTypeLabel("SAVINGS") },
    { value: "FX", label: walletTypeLabel("FX") },
  ];

  const fromCurrency = fromWallet?.currency || currency;
  const fromSymbol = fromCurrency === "TND" ? (isRtl ? "د.ت" : "DT") : fromCurrency === "EUR" ? "€" : "$";
  const transferPlaceholder = getCurrencyDecimals(fromCurrency) === 3 ? "0.000" : "0.00";

  return (
    <>
      <Card>
        <CardHeader
          title={tr("wallets_panel_title", {
            fr: "Portefeuilles & Devises",
            ar: "المحافظ والعملات",
            en: "Wallets & FX",
          })}
          description={tr("wallets_panel_subtitle", {
            fr: "Soldes multi-devises et conversion instantanée",
            ar: "أرصدة متعددة العملات وتحويل فوري",
            en: "Multi-currency balances & instant FX conversion",
          })}
          icon={WalletIcon}
        />

        {walletsQuery.isError ? (
          <Alert
            variant="danger"
            className="mt-4"
            action={
              <Button variant="subtle" size="sm" onClick={() => void walletsQuery.refetch()}>
                {t("retry")}
              </Button>
            }
          >
            {tr("wallets_load_error", {
              fr: "Impossible de charger vos portefeuilles.",
              ar: "تعذر تحميل محافظك.",
              en: "Could not load your wallets.",
            })}
          </Alert>
        ) : walletsQuery.isPending && !walletsQuery.data ? (
          <div className="mt-4 space-y-3" role="status" aria-label={t("loading")}>
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Consolidated Net Worth KPI + FX Rate Badges */}
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--muted)]">
                    {tr("consolidated_net_worth", {
                      fr: "Patrimoine consolidé",
                      ar: "صافي الثروة المجمع",
                      en: "Consolidated net worth",
                    })}
                  </p>
                  <p className="tabular mt-1 text-2xl font-bold tracking-tight text-[var(--text)]" dir="ltr">
                    {money(netWorth, currency)}
                  </p>
                </div>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--accent-text)]">
                  <Coins className="h-4 w-4" aria-hidden />
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  <bdi dir="ltr">1 EUR = {FX_RATES_TO_TND.EUR.toFixed(3)} TND</bdi>
                </Badge>
                <Badge variant="outline">
                  <bdi dir="ltr">1 USD = {FX_RATES_TO_TND.USD.toFixed(3)} TND</bdi>
                </Badge>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="wallet-new-btn"
                onClick={openNewWalletModal}
              >
                <Plus className="h-4 w-4" aria-hidden />
                {tr("new_wallet_btn", {
                  fr: "Nouveau portefeuille",
                  ar: "محفظة جديدة",
                  en: "New Wallet",
                })}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                data-testid="wallet-transfer-btn"
                disabled={wallets.length < 2}
                onClick={openTransferModal}
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden />
                {tr("transfer_between_wallets_btn", {
                  fr: "Transférer entre portefeuilles",
                  ar: "تحويل بين المحافظ",
                  en: "Transfer Between Wallets",
                })}
              </Button>
            </div>

            {/* Multi-wallet List */}
            {wallets.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface-2)] p-4 text-center text-xs text-[var(--muted)]">
                {tr("wallets_empty", {
                  fr: "Aucun portefeuille disponible.",
                  ar: "لا توجد محافظ متاحة.",
                  en: "No wallets available.",
                })}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {wallets.map((w) => {
                  const key = walletKey(w);
                  const wCurrency = (w.currency || "TND").toUpperCase();
                  return (
                    <li
                      key={key}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition",
                        w.isPrimary
                          ? "border-[var(--accent-25)] bg-[var(--surface-2)]"
                          : "border-[var(--line)] bg-[var(--surface-2)]"
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-[var(--text)]">
                            {w.label || w.accountNumber}
                          </span>
                          <Badge variant="default">{wCurrency}</Badge>
                          <Badge variant="outline">{walletTypeLabel(w.walletType)}</Badge>
                          {w.isPrimary && (
                            <Badge variant="accent" className="gap-1">
                              <Star className="h-2.5 w-2.5" aria-hidden />
                              {tr("wallet_primary_badge", {
                                fr: "Principal",
                                ar: "أساسي",
                                en: "Primary",
                              })}
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--muted)]" dir="ltr">
                          {w.accountNumber}
                        </p>
                      </div>

                      <div className="shrink-0 text-end">
                        <p className="tabular text-sm font-bold text-[var(--text)]" dir="ltr">
                          {money(w.balance, wCurrency)}
                        </p>
                        {wCurrency !== currency && (
                          <p className="tabular text-[11px] text-[var(--muted)]" dir="ltr">
                            ≈ {money(convertMoney(w.balance, wCurrency, currency), currency)}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </Card>

      {/* + New Wallet BottomSheet */}
      <BottomSheet
        isOpen={newWalletOpen}
        onClose={() => setNewWalletOpen(false)}
        title={tr("new_wallet_title", {
          fr: "Nouveau portefeuille",
          ar: "إنشاء محفظة جديدة",
          en: "Create New Wallet",
        })}
        subtitle={tr("new_wallet_subtitle", {
          fr: "Ajoutez un sous-compte en TND, EUR ou USD",
          ar: "أضف محفظة فرعية بالدينار أو اليورو أو الدولار",
          en: "Add a sub-wallet in TND, EUR or USD",
        })}
        headerIcon={<WalletIcon className="h-5 w-5" aria-hidden />}
      >
        <form onSubmit={handleNewWalletSubmit(onCreateWallet)} className="space-y-4">
          {createError && <Alert variant="danger">{createError}</Alert>}

          <TextField
            label={tr("wallet_label_field", {
              fr: "Nom du portefeuille",
              ar: "اسم المحفظة",
              en: "Wallet label",
            })}
            placeholder={tr("wallet_label_placeholder", {
              fr: "Ex. Épargne Euro, Caisse...",
              ar: "مثال: ادخار يورو، مصروف...",
              en: "e.g. Euro Savings, Travel Cash...",
            })}
            error={translateValidation(tr, newWalletErrors.label?.message)}
            {...registerNewWallet("label")}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Controller
              control={newWalletControl}
              name="currency"
              render={({ field }) => (
                <Select
                  label={tr("wallet_currency_field", {
                    fr: "Devise",
                    ar: "العملة",
                    en: "Currency",
                  })}
                  ariaLabel={tr("wallet_currency_field", {
                    fr: "Devise",
                    ar: "العملة",
                    en: "Currency",
                  })}
                  options={currencyOptions}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />

            <Controller
              control={newWalletControl}
              name="walletType"
              render={({ field }) => (
                <Select
                  label={tr("wallet_type_field", {
                    fr: "Type de portefeuille",
                    ar: "نوع المحفظة",
                    en: "Wallet type",
                  })}
                  ariaLabel={tr("wallet_type_field", {
                    fr: "Type de portefeuille",
                    ar: "نوع المحفظة",
                    en: "Wallet type",
                  })}
                  options={walletTypeOptions}
                  value={field.value}
                  onChange={(val) => field.onChange(val as WalletType)}
                />
              )}
            />
          </div>

          <TextField
            label={tr("wallet_initial_balance", {
              fr: "Solde initial (optionnel)",
              ar: "الرصيد الابتدائي (اختياري)",
              en: "Initial balance (optional)",
            })}
            inputMode="decimal"
            dir="ltr"
            placeholder={getCurrencyDecimals(selectedNewCurrency) === 3 ? "0.000" : "0.00"}
            trailing={<span className="text-xs font-semibold text-[var(--muted)]">{newWalletSymbol}</span>}
            error={translateValidation(tr, newWalletErrors.initialBalance?.message)}
            {...registerNewWallet("initialBalance")}
          />

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="subtle" onClick={() => setNewWalletOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" variant="primary" loading={createWalletMutation.isPending}>
              <Plus className="h-4 w-4" aria-hidden />
              {tr("create_wallet_cta", {
                fr: "Créer le portefeuille",
                ar: "إنشاء المحفظة",
                en: "Create wallet",
              })}
            </Button>
          </div>
        </form>
      </BottomSheet>

      {/* Transfer Between Wallets BottomSheet */}
      <BottomSheet
        isOpen={transferOpen}
        onClose={() => setTransferOpen(false)}
        title={tr("wallet_transfer_title", {
          fr: "Transfert entre portefeuilles",
          ar: "تحويل بين المحافظ",
          en: "Transfer Between Wallets",
        })}
        subtitle={tr("wallet_transfer_subtitle", {
          fr: "Conversion automatique au taux de change affiché",
          ar: "تحويل تلقائي بسعر الصرف المعروض",
          en: "Automatic conversion at the displayed FX rate",
        })}
        headerIcon={<ArrowLeftRight className="h-5 w-5" aria-hidden />}
      >
        <form onSubmit={handleTransferSubmit(onTransferSubmit)} className="space-y-4">
          {transferError && <Alert variant="danger">{transferError}</Alert>}

          <Controller
            control={transferControl}
            name="fromWalletId"
            render={({ field }) => (
              <Select
                label={tr("wallet_from_label", {
                  fr: "Portefeuille source",
                  ar: "من محفظة",
                  en: "From wallet",
                })}
                ariaLabel={tr("wallet_from_label", {
                  fr: "Portefeuille source",
                  ar: "من محفظة",
                  en: "From wallet",
                })}
                options={walletSelectOptions}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
          {transferErrors.fromWalletId?.message && (
            <p className="text-xs text-[var(--negative)]">{transferErrors.fromWalletId.message}</p>
          )}

          <Controller
            control={transferControl}
            name="toWalletId"
            render={({ field }) => (
              <Select
                label={tr("wallet_to_label", {
                  fr: "Portefeuille destination",
                  ar: "إلى محفظة",
                  en: "To wallet",
                })}
                ariaLabel={tr("wallet_to_label", {
                  fr: "Portefeuille destination",
                  ar: "إلى محفظة",
                  en: "To wallet",
                })}
                options={walletSelectOptions}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
          {transferErrors.toWalletId?.message && (
            <p className="text-xs text-[var(--negative)]">{transferErrors.toWalletId.message}</p>
          )}

          <TextField
            label={t("amount_label")}
            inputMode="decimal"
            dir="ltr"
            placeholder={transferPlaceholder}
            trailing={<span className="text-xs font-semibold text-[var(--muted)]">{fromSymbol}</span>}
            hint={
              fromWallet
                ? `${tr("wallet_available_balance", {
                    fr: "Disponible",
                    ar: "المتاح",
                    en: "Available",
                  })}: ${money(fromWallet.balance, fromWallet.currency)}`
                : undefined
            }
            error={transferErrors.amount?.message}
            {...registerTransfer("amount")}
          />

          {showFxPreview && fromWallet && toWallet && (
            <div className="rounded-xl border border-[var(--accent-25)] bg-[var(--accent-soft)] p-3 text-xs text-[var(--text)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-text)]">
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  {tr("fx_preview_label", {
                    fr: "Montant crédité estimé",
                    ar: "المبلغ المحول المقدر",
                    en: "Estimated credited amount",
                  })}
                </span>
                <span className="tabular font-bold" dir="ltr">
                  {formatMoney(convertedPreview, toWallet.currency)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--muted)]" dir="ltr">
                1 {fromWallet.currency} ={" "}
                {fxRatePreview.toFixed(fromWallet.currency === toWallet.currency ? 0 : 4)} {toWallet.currency}
              </p>
            </div>
          )}

          <TextField
            label={tr("tx_description", {
              fr: "Description (optionnel)",
              ar: "الوصف (اختياري)",
              en: "Description (optional)",
            })}
            placeholder={t("description_placeholder")}
            {...registerTransfer("description")}
          />

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="subtle" onClick={() => setTransferOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" variant="primary" loading={interWalletTransferMutation.isPending}>
              <ArrowLeftRight className="h-4 w-4" aria-hidden />
              {t("confirm_transfer")}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </>
  );
}
