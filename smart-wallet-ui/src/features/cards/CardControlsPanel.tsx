import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import {
  Ban,
  CreditCard,
  Globe,
  Lock,
  Nfc,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Unlock,
} from "lucide-react";
import type { z } from "zod";
import { getApiErrorMessage } from "../../api/axiosConfig";
import type { CardModel, Wallet } from "../../api/types";
import { Alert, BottomSheet, Button, Card, CardHeader, Select, Skeleton, Switch, TextField } from "../../components/ui";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { useCreateCardMutation, useUpdateCardMutation } from "../../core/query";
import { createCardFormSchema, translateValidation, type CardFormValues } from "../../core/validation";
import { cn } from "../../lib/cn";
import { getCurrencyDecimals, parseLocalizedAmount } from "../../lib/money";

export interface CardControlsPanelProps {
  card: CardModel | null;
  isPrimaryCard?: boolean;
  isLoading?: boolean;
  wallets?: Wallet[];
  onCardCreated?: (card: CardModel) => void;
}

type CardFormInput = z.input<ReturnType<typeof createCardFormSchema>>;

export default function CardControlsPanel({
  card,
  isPrimaryCard = false,
  isLoading = false,
  wallets = [],
  onCardCreated,
}: CardControlsPanelProps) {
  const { t, isRtl } = useLanguage();
  const tr = useTr();
  const { currency, setCardFrozen } = usePreferences();
  const { showToast } = useToast();

  const updateCardMutation = useUpdateCardMutation();
  const createCardMutation = useCreateCardMutation();

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedWalletId, setSelectedWalletId] = useState("");
  const [togglePending, setTogglePending] = useState<"freeze" | "online" | "contactless" | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [limitsError, setLimitsError] = useState<{ cardId: string; message: string } | null>(null);

  const cardSchema = useMemo(() => createCardFormSchema(currency), [currency]);
  const symbol = currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : "$";
  const amountPlaceholder = getCurrencyDecimals(currency) === 3 ? "500.000" : "500.00";

  const {
    register: registerLimits,
    handleSubmit: handleLimitsSubmit,
    reset: resetLimitsForm,
    setValue: setLimitsValue,
    formState: { errors: limitsErrors, isDirty: limitsDirty },
  } = useForm<CardFormInput, unknown, CardFormValues>({
    resolver: zodResolver(cardSchema),
    defaultValues: {
      label: card?.label ?? "",
      dailyLimit: card ? String(card.dailyLimit) : "500",
      monthlyLimit: card ? String(card.monthlyLimit) : "2000",
      onlineEnabled: card?.onlineEnabled ?? true,
      contactlessEnabled: card?.contactlessEnabled ?? true,
    },
  });

  useEffect(() => {
    if (!card) return;
    resetLimitsForm({
      label: card.label,
      dailyLimit: String(card.dailyLimit),
      monthlyLimit: String(card.monthlyLimit),
      onlineEnabled: card.onlineEnabled,
      contactlessEnabled: card.contactlessEnabled,
    });
  }, [
    card,
    resetLimitsForm,
  ]);

  const {
    control: createControl,
    register: registerCreate,
    handleSubmit: handleCreateSubmit,
    reset: resetCreateForm,
    formState: { errors: createErrors },
  } = useForm<CardFormInput, unknown, CardFormValues>({
    resolver: zodResolver(cardSchema),
    defaultValues: {
      label: "",
      dailyLimit: "500",
      monthlyLimit: "2000",
      onlineEnabled: true,
      contactlessEnabled: true,
    },
  });

  const openCreateModal = () => {
    const primaryWallet = wallets.find((w) => w.isPrimary) ?? wallets[0];
    setSelectedWalletId(primaryWallet ? String(primaryWallet.id ?? primaryWallet.accountNumber) : "");
    setCreateError(null);
    resetCreateForm({
      label: "",
      dailyLimit: "500",
      monthlyLimit: "2000",
      onlineEnabled: true,
      contactlessEnabled: true,
    });
    setCreateOpen(true);
  };

  const handleToggleFreeze = async () => {
    if (!card || card.status === "CANCELLED") return;
    const nextStatus = card.status === "FROZEN" ? "ACTIVE" : "FROZEN";
    setTogglePending("freeze");
    try {
      const updated = await updateCardMutation.mutateAsync({
        id: card.id,
        patch: { status: nextStatus },
      });
      if (isPrimaryCard) {
        setCardFrozen(updated.status === "FROZEN");
      }
      showToast({
        type: "info",
        message:
          updated.status === "FROZEN"
            ? tr("card_frozen_toast", { fr: "Carte gelée.", ar: "تم تجميد البطاقة.", en: "Card frozen." })
            : tr("card_unfrozen_toast", { fr: "Carte réactivée.", ar: "تم تفعيل البطاقة.", en: "Card unfrozen." }),
      });
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("card_update_failed", {
            fr: "Impossible de mettre à jour la carte.",
            ar: "تعذر تحديث البطاقة.",
            en: "Could not update card.",
          })
        ),
      });
    } finally {
      setTogglePending(null);
    }
  };

  const handleToggleChannel = async (field: "onlineEnabled" | "contactlessEnabled", checked: boolean) => {
    if (!card || card.status === "CANCELLED") return;
    setTogglePending(field === "onlineEnabled" ? "online" : "contactless");
    try {
      await updateCardMutation.mutateAsync({
        id: card.id,
        patch: { [field]: checked },
      });
      setLimitsValue(field, checked, { shouldDirty: false });
      showToast({
        type: "success",
        message: tr("card_channel_updated", {
          fr: "Paramètre de carte mis à jour.",
          ar: "تم تحديث إعداد البطاقة.",
          en: "Card setting updated.",
        }),
      });
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("card_update_failed", {
            fr: "Impossible de mettre à jour la carte.",
            ar: "تعذر تحديث البطاقة.",
            en: "Could not update card.",
          })
        ),
      });
    } finally {
      setTogglePending(null);
    }
  };

  const onSaveLimits = async (data: CardFormValues) => {
    if (!card) return;
    setLimitsError(null);
    try {
      const dailyLimit = parseLocalizedAmount(data.dailyLimit);
      const monthlyLimit = parseLocalizedAmount(data.monthlyLimit);
      await updateCardMutation.mutateAsync({
        id: card.id,
        patch: {
          label: data.label.trim(),
          dailyLimit,
          monthlyLimit,
        },
      });
      showToast({
        type: "success",
        message: tr("card_limits_saved", {
          fr: "Plafonds et libellé enregistrés.",
          ar: "تم حفظ الحدود واسم البطاقة.",
          en: "Card limits and label saved.",
        }),
      });
    } catch (err) {
      setLimitsError({
        cardId: card.id,
        message: getApiErrorMessage(
          err,
          tr("card_update_failed", {
            fr: "Impossible de mettre à jour la carte.",
            ar: "تعذر تحديث البطاقة.",
            en: "Could not update card.",
          })
        ),
      });
    }
  };

  const onCreateCard = async (data: CardFormValues) => {
    setCreateError(null);
    try {
      const created = await createCardMutation.mutateAsync({
        label: data.label.trim(),
        walletId: selectedWalletId || undefined,
        dailyLimit: parseLocalizedAmount(data.dailyLimit),
        monthlyLimit: parseLocalizedAmount(data.monthlyLimit),
        onlineEnabled: data.onlineEnabled,
        contactlessEnabled: data.contactlessEnabled,
      });
      setCreateOpen(false);
      onCardCreated?.(created);
      showToast({
        type: "success",
        message: tr("card_created_toast", {
          fr: "Carte virtuelle créée avec succès.",
          ar: "تم إنشاء البطاقة الافتراضية بنجاح.",
          en: "Virtual card created successfully.",
        }),
      });
    } catch (err) {
      setCreateError(
        getApiErrorMessage(
          err,
          tr("card_create_failed", {
            fr: "Impossible de créer la carte.",
            ar: "تعذر إنشاء البطاقة.",
            en: "Could not create card.",
          })
        )
      );
    }
  };

  const isFrozen = card?.status === "FROZEN";
  const isCancelled = card?.status === "CANCELLED";

  const walletOptions = wallets.map((w) => ({
    value: String(w.id ?? w.accountNumber),
    label: `${w.label || w.accountNumber} (${w.currency})`,
  }));

  return (
    <>
      <Card>
        <CardHeader
          title={tr("cards_controls_title", {
            fr: "Contrôles & Sécurité de la carte",
            ar: "إعدادات وأمان البطاقة",
            en: "Card controls & security",
          })}
          description={tr("cards_controls_subtitle", {
            fr: "Gel instantané, canaux de paiement et plafonds serveur",
            ar: "تجميد فوري وقنوات الدفع والحدود المحمية",
            en: "Instant freeze, payment channels and server-enforced limits",
          })}
          icon={ShieldCheck}
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="card-new-btn"
              onClick={openCreateModal}
            >
              <Plus className="h-4 w-4" aria-hidden />
              {tr("new_virtual_card", {
                fr: "Nouvelle carte",
                ar: "بطاقة جديدة",
                en: "New Virtual Card",
              })}
            </Button>
          }
        />

        {isLoading && !card ? (
          <div className="mt-5 space-y-3" role="status" aria-label={t("loading")}>
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        ) : !card ? (
          <div className="mt-5 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface-2)] p-5 text-center">
            <CreditCard className="mx-auto h-7 w-7 text-[var(--muted)]" aria-hidden />
            <p className="mt-2 text-sm font-semibold text-[var(--text)]">
              {tr("cards_empty_title", {
                fr: "Aucune carte active",
                ar: "لا توجد بطاقة نشطة",
                en: "No cards yet",
              })}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {tr("cards_empty_desc", {
                fr: "Créez une carte virtuelle pour configurer ses plafonds et contrôles.",
                ar: "أنشئ بطاقة افتراضية لضبط حدودها وإعداداتها.",
                en: "Create a virtual card to manage limits and payment channels.",
              })}
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Status + Freeze CTA */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
              <div className="min-w-0">
                <p
                  role="status"
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
                    isCancelled
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-300"
                      : isFrozen
                        ? "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                  )}
                >
                  {isCancelled ? (
                    <Ban className="h-3.5 w-3.5" aria-hidden />
                  ) : isFrozen ? (
                    <Lock className="h-3.5 w-3.5" aria-hidden />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" aria-hidden />
                  )}
                  {isCancelled
                    ? tr("card_cancelled", { fr: "Carte annulée", ar: "البطاقة ملغاة", en: "Card cancelled" })
                    : isFrozen
                      ? t("card_frozen")
                      : tr("cards_active", { fr: "Carte active", ar: "البطاقة نشطة", en: "Card active" })}
                </p>
                <p className="mt-1.5 text-xs text-[var(--muted)]">
                  <span className="font-semibold text-[var(--text)]">{card.label}</span> ·{" "}
                  <bdi dir="ltr" className="font-mono">
                    •••• {card.last4}
                  </bdi>
                </p>
              </div>

              <Button
                type="button"
                variant={isFrozen ? "primary" : "outline"}
                size="sm"
                data-testid="card-freeze-btn"
                disabled={isCancelled || togglePending === "freeze"}
                loading={togglePending === "freeze"}
                onClick={() => void handleToggleFreeze()}
              >
                <Snowflake className="h-4 w-4" aria-hidden />
                {isFrozen ? t("unfreeze_card") : t("freeze_card")}
              </Button>
            </div>

            {/* Channel Switches */}
            <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--accent-text)]">
                  <Globe className="h-4 w-4" aria-hidden />
                </span>
                <Switch
                  checked={card.onlineEnabled}
                  disabled={isCancelled || togglePending === "online"}
                  onChange={(checked) => void handleToggleChannel("onlineEnabled", checked)}
                  label={tr("card_online_payments", {
                    fr: "Paiements en ligne",
                    ar: "الدفع عبر الإنترنت",
                    en: "Online payments",
                  })}
                  title={tr("card_online_payments", {
                    fr: "Paiements en ligne",
                    ar: "الدفع عبر الإنترنت",
                    en: "Online payments",
                  })}
                  description={tr("card_online_payments_desc", {
                    fr: "Autoriser les achats e-commerce et abonnements",
                    ar: "السماح بالمشتريات الإلكترونية والاشتراكات",
                    en: "Allow e-commerce purchases and subscriptions",
                  })}
                />
              </div>

              <div className="h-px bg-[var(--line)]" />

              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--accent-text)]">
                  <Nfc className="h-4 w-4" aria-hidden />
                </span>
                <Switch
                  checked={card.contactlessEnabled}
                  disabled={isCancelled || togglePending === "contactless"}
                  onChange={(checked) => void handleToggleChannel("contactlessEnabled", checked)}
                  label={tr("card_contactless_nfc", {
                    fr: "Sans contact (NFC)",
                    ar: "الدفع اللاتلامسي (NFC)",
                    en: "Contactless NFC",
                  })}
                  title={tr("card_contactless_nfc", {
                    fr: "Sans contact (NFC)",
                    ar: "الدفع اللاتلامسي (NFC)",
                    en: "Contactless NFC",
                  })}
                  description={tr("card_contactless_nfc_desc", {
                    fr: "Activer les paiements sans contact en terminal",
                    ar: "تفعيل الدفع اللاتلامسي في نقاط البيع",
                    en: "Enable tap-to-pay at POS terminals",
                  })}
                />
              </div>
            </div>

            {/* Editable Label & Limits Form */}
            <form onSubmit={handleLimitsSubmit(onSaveLimits)} className="space-y-4 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden />
                {tr("card_limits_heading", {
                  fr: "Libellé & plafonds de dépense",
                  ar: "اسم البطاقة وحدود الإنفاق",
                  en: "Card label & spending limits",
                })}
              </div>

              {limitsError?.cardId === card.id && <Alert variant="danger">{limitsError.message}</Alert>}

              <TextField
                label={tr("card_label_field", {
                  fr: "Nom de la carte",
                  ar: "اسم البطاقة",
                  en: "Card label",
                })}
                disabled={isCancelled}
                error={translateValidation(tr, limitsErrors.label?.message)}
                {...registerLimits("label")}
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label={tr("card_daily_limit", {
                    fr: "Plafond journalier",
                    ar: "الحد اليومي",
                    en: "Daily limit",
                  })}
                  inputMode="decimal"
                  dir="ltr"
                  disabled={isCancelled}
                  placeholder={amountPlaceholder}
                  trailing={<span className="text-xs font-semibold text-[var(--muted)]">{symbol}</span>}
                  error={translateValidation(tr, limitsErrors.dailyLimit?.message)}
                  {...registerLimits("dailyLimit")}
                />

                <TextField
                  label={tr("card_monthly_limit", {
                    fr: "Plafond mensuel",
                    ar: "الحد الشهري",
                    en: "Monthly limit",
                  })}
                  inputMode="decimal"
                  dir="ltr"
                  disabled={isCancelled}
                  placeholder={amountPlaceholder}
                  trailing={<span className="text-xs font-semibold text-[var(--muted)]">{symbol}</span>}
                  error={translateValidation(tr, limitsErrors.monthlyLimit?.message)}
                  {...registerLimits("monthlyLimit")}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isCancelled || !limitsDirty}
                  loading={updateCardMutation.isPending && togglePending === null}
                >
                  {t("save")}
                </Button>
              </div>
            </form>
          </div>
        )}
      </Card>

      {/* + New Virtual Card BottomSheet */}
      <BottomSheet
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title={tr("new_virtual_card_title", {
          fr: "Nouvelle carte virtuelle",
          ar: "بطاقة افتراضية جديدة",
          en: "Create virtual card",
        })}
        subtitle={tr("new_virtual_card_subtitle", {
          fr: "Définissez le libellé, les plafonds et les autorisations",
          ar: "حدد الاسم والحدود وصلاحيات الدفع",
          en: "Set card label, spending limits and channels",
        })}
        headerIcon={<CreditCard className="h-5 w-5" aria-hidden />}
      >
        <form onSubmit={handleCreateSubmit(onCreateCard)} className="space-y-4">
          {createError && <Alert variant="danger">{createError}</Alert>}

          <TextField
            label={tr("card_label_field", {
              fr: "Nom de la carte",
              ar: "اسم البطاقة",
              en: "Card label",
            })}
            placeholder={tr("card_label_placeholder", {
              fr: "Ex. Voyages, Abonnements...",
              ar: "مثال: السفر، الاشتراكات...",
              en: "e.g. Travel, Subscriptions...",
            })}
            error={translateValidation(tr, createErrors.label?.message)}
            {...registerCreate("label")}
          />

          {walletOptions.length > 0 && (
            <Select
              label={tr("card_linked_wallet", {
                fr: "Portefeuille associé",
                ar: "المحفظة المرتبطة",
                en: "Linked wallet",
              })}
              ariaLabel={tr("card_linked_wallet", {
                fr: "Portefeuille associé",
                ar: "المحفظة المرتبطة",
                en: "Linked wallet",
              })}
              options={walletOptions}
              value={selectedWalletId}
              onChange={setSelectedWalletId}
            />
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={tr("card_daily_limit", {
                fr: "Plafond journalier",
                ar: "الحد اليومي",
                en: "Daily limit",
              })}
              inputMode="decimal"
              dir="ltr"
              placeholder={amountPlaceholder}
              trailing={<span className="text-xs font-semibold text-[var(--muted)]">{symbol}</span>}
              error={translateValidation(tr, createErrors.dailyLimit?.message)}
              {...registerCreate("dailyLimit")}
            />

            <TextField
              label={tr("card_monthly_limit", {
                fr: "Plafond mensuel",
                ar: "الحد الشهري",
                en: "Monthly limit",
              })}
              inputMode="decimal"
              dir="ltr"
              placeholder={amountPlaceholder}
              trailing={<span className="text-xs font-semibold text-[var(--muted)]">{symbol}</span>}
              error={translateValidation(tr, createErrors.monthlyLimit?.message)}
              {...registerCreate("monthlyLimit")}
            />
          </div>

          <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5">
            <Controller
              control={createControl}
              name="onlineEnabled"
              render={({ field }) => (
                <Switch
                  checked={Boolean(field.value)}
                  onChange={field.onChange}
                  label={tr("card_online_payments", {
                    fr: "Paiements en ligne",
                    ar: "الدفع عبر الإنترنت",
                    en: "Online payments",
                  })}
                  title={tr("card_online_payments", {
                    fr: "Paiements en ligne",
                    ar: "الدفع عبر الإنترنت",
                    en: "Online payments",
                  })}
                />
              )}
            />

            <div className="h-px bg-[var(--line)]" />

            <Controller
              control={createControl}
              name="contactlessEnabled"
              render={({ field }) => (
                <Switch
                  checked={Boolean(field.value)}
                  onChange={field.onChange}
                  label={tr("card_contactless_nfc", {
                    fr: "Sans contact (NFC)",
                    ar: "الدفع اللاتلامسي (NFC)",
                    en: "Contactless NFC",
                  })}
                  title={tr("card_contactless_nfc", {
                    fr: "Sans contact (NFC)",
                    ar: "الدفع اللاتلامسي (NFC)",
                    en: "Contactless NFC",
                  })}
                />
              )}
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="subtle" onClick={() => setCreateOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" variant="primary" loading={createCardMutation.isPending}>
              <Plus className="h-4 w-4" aria-hidden />
              {tr("create_card_cta", {
                fr: "Créer la carte",
                ar: "إنشاء البطاقة",
                en: "Create card",
              })}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </>
  );
}
