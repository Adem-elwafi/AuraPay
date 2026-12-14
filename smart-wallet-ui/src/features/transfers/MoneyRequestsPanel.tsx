import { useMemo, useState, type FormEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type Resolver } from "react-hook-form";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  Check,
  FileText,
  HandCoins,
  Plus,
  Split,
  Users,
  X,
} from "lucide-react";
import { getApiErrorMessage } from "../../api/axiosConfig";
import type { MoneyRequest, MoneyRequestStatus } from "../../api/types";
import {
  Alert,
  BottomSheet,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Skeleton,
  TextField,
} from "../../components/ui";
import { Avatar, Badge, type BadgeVariant } from "../../components/ui/primitives";
import { useTr } from "../../components/useTr";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import {
  useBeneficiariesQuery,
  useCreateMoneyRequestMutation,
  useMoneyRequestsQuery,
  useRespondMoneyRequestMutation,
} from "../../core/query";
import {
  createMoneyRequestSchema,
  translateValidation,
  type CreateMoneyRequestValues,
} from "../../core/validation";
import { cn } from "../../lib/cn";
import { formatDateTime, formatMoney } from "../../lib/format";
import {
  fromMinorUnits,
  getCurrencyDecimals,
  hasValidPrecision,
  parseLocalizedAmount,
  toMinorUnits,
} from "../../lib/money";

export default function MoneyRequestsPanel() {
  const { wallet, refreshUserData } = useAuth();
  const { t, isRtl } = useLanguage();
  const tr = useTr();
  const { currency: prefCurrency, discreetMode } = usePreferences();
  const { showToast } = useToast();

  const currency = (wallet?.currency || prefCurrency || "TND").toUpperCase();
  const decimals = getCurrencyDecimals(currency);
  const symbol = currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : "$";
  const money = (value: number, curr = currency) => (discreetMode ? "••••" : formatMoney(value, curr));

  const requestsQuery = useMoneyRequestsQuery();
  const beneficiariesQuery = useBeneficiariesQuery();
  const createRequestMutation = useCreateMoneyRequestMutation();
  const respondMutation = useRespondMoneyRequestMutation();

  const [newSheetOpen, setNewSheetOpen] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);

  // Split a Bill state
  const [splitTotal, setSplitTotal] = useState("");
  const [splitNote, setSplitNote] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [includeSelf, setIncludeSelf] = useState(false);
  const [splitSubmitting, setSplitSubmitting] = useState(false);
  const [splitError, setSplitError] = useState<string | null>(null);

  const requests = useMemo(
    () => (Array.isArray(requestsQuery.data) ? requestsQuery.data : []),
    [requestsQuery.data]
  );
  const beneficiaries = useMemo(
    () => (Array.isArray(beneficiariesQuery.data) ? beneficiariesQuery.data : []),
    [beneficiariesQuery.data]
  );

  const requestSchema = createMoneyRequestSchema(currency);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<CreateMoneyRequestValues>({
    resolver: zodResolver(requestSchema) as Resolver<CreateMoneyRequestValues>,
    defaultValues: {
      counterpartyAccountNumber: "",
      counterpartyName: "",
      amount: "",
      note: "",
    },
  });

  const openNewSheet = () => {
    setSheetError(null);
    reset({
      counterpartyAccountNumber: "",
      counterpartyName: "",
      amount: "",
      note: "",
    });
    setNewSheetOpen(true);
  };

  const onSubmitNewRequest = async (values: CreateMoneyRequestValues) => {
    setSheetError(null);
    try {
      const amount = parseLocalizedAmount(values.amount);
      await createRequestMutation.mutateAsync({
        counterpartyAccountNumber: values.counterpartyAccountNumber.trim(),
        counterpartyName: values.counterpartyName.trim() || undefined,
        amount,
        currency,
        note: values.note.trim() || undefined,
      });
      await refreshUserData().catch(() => undefined);
      setNewSheetOpen(false);
      showToast({
        type: "success",
        message: tr("mreq_created_toast", {
          fr: "Demande d'argent envoyée.",
          ar: "تم إرسال طلب المال.",
          en: "Money request sent.",
        }),
      });
    } catch (err) {
      setSheetError(
        getApiErrorMessage(
          err,
          tr("mreq_create_error", {
            fr: "Impossible de créer la demande.",
            ar: "تعذر إنشاء الطلب.",
            en: "Could not create money request.",
          })
        )
      );
    }
  };

  const handleRespond = async (req: MoneyRequest, action: "PAY" | "DECLINE" | "CANCEL") => {
    setPendingActionId(req.id);
    try {
      await respondMutation.mutateAsync({ id: req.id, action });
      await refreshUserData().catch(() => undefined);
      const toastMsg =
        action === "PAY"
          ? tr("mreq_paid_toast", {
              fr: "Demande réglée avec succès.",
              ar: "تم تسوية الطلب بنجاح.",
              en: "Money request settled.",
            })
          : action === "DECLINE"
          ? tr("mreq_declined_toast", {
              fr: "Demande refusée.",
              ar: "تم رفض الطلب.",
              en: "Money request declined.",
            })
          : tr("mreq_cancelled_toast", {
              fr: "Demande annulée.",
              ar: "تم إلغاء الطلب.",
              en: "Money request cancelled.",
            });
      showToast({ type: "success", message: toastMsg });
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("mreq_action_error", {
            fr: "Impossible de traiter cette demande.",
            ar: "تعذر معالجة هذا الطلب.",
            en: "Could not process this request.",
          })
        ),
      });
    } finally {
      setPendingActionId(null);
    }
  };

  const selectedBeneficiaries = useMemo(
    () => beneficiaries.filter((b) => selectedIds.includes(b.id)),
    [beneficiaries, selectedIds]
  );

  const splitCalculation = (() => {
    const trimmed = splitTotal.trim();
    if (!trimmed || selectedBeneficiaries.length === 0) {
      return { valid: false, shares: [] as { beneficiaryId: string; amount: number }[], totalMinor: 0 };
    }
    const parsed = parseLocalizedAmount(trimmed);
    if (!hasValidPrecision(parsed, currency)) {
      return { valid: false, shares: [] as { beneficiaryId: string; amount: number }[], totalMinor: 0 };
    }
    const totalMinor = toMinorUnits(parsed, decimals);
    const divisor = selectedBeneficiaries.length + (includeSelf ? 1 : 0);
    const baseMinor = Math.floor(totalMinor / divisor);
    const remainderMinor = totalMinor % divisor;
    if (baseMinor <= 0) {
      return { valid: false, shares: [] as { beneficiaryId: string; amount: number }[], totalMinor };
    }
    const shares = selectedBeneficiaries.map((b, idx) => ({
      beneficiaryId: b.id,
      amount: fromMinorUnits(baseMinor + (idx < remainderMinor ? 1 : 0), decimals),
    }));
    return { valid: true, shares, totalMinor };
  })();

  const toggleBeneficiarySelection = (id: string) => {
    setSplitError(null);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleCreateSplit = async (e: FormEvent) => {
    e.preventDefault();
    setSplitError(null);
    if (!splitCalculation.valid || selectedBeneficiaries.length === 0) {
      setSplitError(
        tr("mreq_split_invalid", {
          fr: "Saisissez un montant valide et sélectionnez au moins un bénéficiaire.",
          ar: "أدخل مبلغاً صالحاً واختر مستفيداً واحداً على الأقل.",
          en: "Enter a valid total amount and select at least one beneficiary.",
        })
      );
      return;
    }

    setSplitSubmitting(true);
    try {
      const noteText =
        splitNote.trim() ||
        tr("mreq_split_default_note", {
          fr: "Partage d'addition",
          ar: "تقسيم فاتورة",
          en: "Bill split",
        });

      for (const b of selectedBeneficiaries) {
        const share = splitCalculation.shares.find((s) => s.beneficiaryId === b.id);
        if (!share || share.amount <= 0) continue;
        await createRequestMutation.mutateAsync({
          counterpartyAccountNumber: b.accountNumber,
          counterpartyName: b.name,
          amount: share.amount,
          currency,
          note: noteText,
        });
      }

      await refreshUserData().catch(() => undefined);
      setSplitTotal("");
      setSplitNote("");
      setSelectedIds([]);
      showToast({
        type: "success",
        message: tr("mreq_split_created_toast", {
          fr: `${selectedBeneficiaries.length} demande(s) de partage créée(s).`,
          ar: `تم إنشاء ${selectedBeneficiaries.length} طلب(ات) تقسيم.`,
          en: `Created ${selectedBeneficiaries.length} split request(s).`,
        }),
      });
    } catch (err) {
      setSplitError(
        getApiErrorMessage(
          err,
          tr("mreq_split_error", {
            fr: "Erreur lors de la création des demandes de partage.",
            ar: "حدث خطأ أثناء إنشاء طلبات التقسيم.",
            en: "Failed to create split requests.",
          })
        )
      );
    } finally {
      setSplitSubmitting(false);
    }
  };

  const statusBadge = (status: MoneyRequestStatus): { variant: BadgeVariant; label: string } => {
    switch (status) {
      case "PAID":
        return {
          variant: "positive",
          label: tr("mreq_status_paid", { fr: "Payée", ar: "مدفوعة", en: "Paid" }),
        };
      case "DECLINED":
        return {
          variant: "negative",
          label: tr("mreq_status_declined", { fr: "Refusée", ar: "مرفوضة", en: "Declined" }),
        };
      case "CANCELLED":
        return {
          variant: "default",
          label: tr("mreq_status_cancelled", { fr: "Annulée", ar: "ملغاة", en: "Cancelled" }),
        };
      case "PENDING":
      default:
        return {
          variant: "accent",
          label: tr("mreq_status_pending", { fr: "En attente", ar: "قيد الانتظار", en: "Pending" }),
        };
    }
  };

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-12">
      {/* Requests List */}
      <Card className="min-w-0 lg:col-span-7">
        <CardHeader
          icon={HandCoins}
          title={tr("mreq_list_title", {
            fr: "Demandes d'argent",
            ar: "طلبات المال",
            en: "Money Requests",
          })}
          description={tr("mreq_list_desc", {
            fr: "Réglez les demandes reçues ou suivez celles envoyées.",
            ar: "سدّد الطلبات الواردة أو تابع الطلبات المرسلة.",
            en: "Pay incoming requests or track outgoing ones.",
          })}
          action={
            <Button
              type="button"
              size="sm"
              data-testid="money-request-new-btn"
              onClick={openNewSheet}
            >
              <Plus className="h-4 w-4" aria-hidden />
              {tr("mreq_new_btn", {
                fr: "Demander",
                ar: "طلب مال",
                en: "Request Money",
              })}
            </Button>
          }
        />

        {requestsQuery.isError && (
          <Alert
            variant="danger"
            className="mt-4"
            action={
              <Button variant="subtle" size="sm" onClick={() => void requestsQuery.refetch()}>
                {t("retry")}
              </Button>
            }
          >
            {tr("mreq_load_error", {
              fr: "Impossible de charger les demandes d'argent.",
              ar: "تعذر تحميل طلبات المال.",
              en: "Unable to load money requests.",
            })}
          </Alert>
        )}

        {requestsQuery.isPending && !requestsQuery.data ? (
          <div className="mt-5 space-y-3">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        ) : requests.length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={HandCoins}
            title={tr("mreq_empty_title", {
              fr: "Aucune demande pour le moment",
              ar: "لا توجد طلبات مال حالياً",
              en: "No money requests yet",
            })}
            description={tr("mreq_empty_desc", {
              fr: "Créez une demande directe ou partagez une addition avec vos bénéficiaires.",
              ar: "أنشئ طلباً مباشراً أو قسّم فاتورة مع مستفيديك.",
              en: "Send a request or split a bill with your beneficiaries.",
            })}
            action={
              <Button type="button" size="sm" onClick={openNewSheet}>
                <Plus className="h-4 w-4" aria-hidden />
                {tr("mreq_new_btn", {
                  fr: "Demander",
                  ar: "طلب مال",
                  en: "Request Money",
                })}
              </Button>
            }
          />
        ) : (
          <ul className="mt-5 space-y-3">
            {requests.map((req) => {
              const isIncoming = req.direction === "INCOMING";
              const isPending = req.status === "PENDING";
              const isBusy = pendingActionId === req.id;
              const badge = statusBadge(req.status);

              return (
                <li
                  key={req.id}
                  data-testid={`money-request-item-${req.id}`}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={cn(
                          "grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-[var(--surface)]",
                          isIncoming ? "text-[var(--negative)]" : "text-[var(--positive)]"
                        )}
                        aria-hidden
                      >
                        {isIncoming ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 text-start">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-[var(--text)]" dir="auto">
                            {req.counterpartyName || req.counterpartyAccountNumber}
                          </p>
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--muted)]">
                          {isIncoming
                            ? tr("mreq_dir_incoming", {
                                fr: "Demande reçue",
                                ar: "طلب وارد",
                                en: "Incoming request",
                              })
                            : tr("mreq_dir_outgoing", {
                                fr: "Demande envoyée",
                                ar: "طلب صادر",
                                en: "Outgoing request",
                              })}{" "}
                          · <bdi dir="ltr">{req.counterpartyAccountNumber}</bdi>
                        </p>
                        {req.note && (
                          <p className="mt-1 text-xs text-[var(--text)]" dir="auto">
                            {req.note}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-[var(--subtle)]">
                          {formatDateTime(req.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="text-end">
                      <p className="tabular text-base font-bold text-[var(--text)]">
                        <bdi dir="ltr">{money(req.amount, req.currency)}</bdi>
                      </p>
                    </div>
                  </div>

                  {isPending && (
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] pt-3">
                      {isIncoming ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="subtle"
                            disabled={isBusy}
                            onClick={() => void handleRespond(req, "DECLINE")}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden />
                            {tr("mreq_decline_btn", {
                              fr: "Refuser",
                              ar: "رفض",
                              en: "Decline",
                            })}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            loading={isBusy}
                            onClick={() => void handleRespond(req, "PAY")}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden />
                            {tr("mreq_pay_btn", {
                              fr: "Payer",
                              ar: "دفع",
                              en: "Pay",
                            })}
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="subtle"
                            disabled={isBusy}
                            onClick={() => void handleRespond(req, "PAY")}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden />
                            {tr("mreq_mark_paid_btn", {
                              fr: "Marquer payée",
                              ar: "تأكيد الدفع",
                              en: "Mark paid",
                            })}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            loading={isBusy}
                            onClick={() => void handleRespond(req, "CANCEL")}
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden />
                            {tr("mreq_cancel_btn", {
                              fr: "Annuler",
                              ar: "إلغاء",
                              en: "Cancel",
                            })}
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Split a Bill Card */}
      <Card className="min-w-0 lg:col-span-5">
        <CardHeader
          icon={Split}
          title={tr("mreq_split_title", {
            fr: "Partager une addition",
            ar: "تقسيم فاتورة",
            en: "Split a Bill",
          })}
          description={tr("mreq_split_desc", {
            fr: "Divisez un montant exact entre vos bénéficiaires et envoyez une demande à chacun.",
            ar: "قسّم المبلغ بدقة بين المستفيدين وأرسل طلباً لكل شخص.",
            en: "Divide a total cleanly across selected beneficiaries and send each a request.",
          })}
        />

        <form onSubmit={(e) => void handleCreateSplit(e)} className="mt-5 space-y-4" noValidate>
          {splitError && <Alert variant="danger">{splitError}</Alert>}

          <TextField
            label={tr("mreq_split_total_label", {
              fr: `Montant total (${symbol})`,
              ar: `المبلغ الإجمالي (${symbol})`,
              en: `Total amount (${symbol})`,
            })}
            inputMode="decimal"
            placeholder={decimals === 3 ? "0.000" : "0.00"}
            value={splitTotal}
            onChange={(e) => {
              setSplitError(null);
              setSplitTotal(e.target.value.replace(/[^\d٠-٩۰-۹٫٬.,\s]/g, ""));
            }}
          />

          <TextField
            label={tr("mreq_split_note_label", {
              fr: "Libellé (optionnel)",
              ar: "الوصف (اختياري)",
              en: "Note (optional)",
            })}
            icon={FileText}
            placeholder={tr("mreq_split_note_ph", {
              fr: "Ex. Dîner Berges du Lac",
              ar: "مثال: عشاء جماعي",
              en: "e.g. Team dinner",
            })}
            maxLength={140}
            value={splitNote}
            onChange={(e) => setSplitNote(e.target.value)}
          />

          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--muted)]">
              {tr("mreq_split_select_label", {
                fr: "Participants (bénéficiaires)",
                ar: "المشاركون (المستفيدون)",
                en: "Participants (beneficiaries)",
              })}
            </p>

            {beneficiariesQuery.isPending && !beneficiariesQuery.data ? (
              <Skeleton className="h-24 w-full rounded-xl" />
            ) : beneficiaries.length === 0 ? (
              <EmptyState
                className="py-4"
                icon={Users}
                title={tr("mreq_split_no_ben", {
                  fr: "Aucun bénéficiaire disponible",
                  ar: "لا يوجد مستفيدون متاحون",
                  en: "No beneficiaries available",
                })}
                description={tr("mreq_split_no_ben_hint", {
                  fr: "Ajoutez des bénéficiaires dans l'onglet Bénéficiaires pour partager une addition.",
                  ar: "أضف مستفيدين من تبويب المستفيدون لتقسيم الفاتورة.",
                  en: "Add beneficiaries in the Beneficiaries tab to split bills.",
                })}
              />
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto pe-1">
                {beneficiaries.map((b) => {
                  const checked = selectedIds.includes(b.id);
                  const share = splitCalculation.shares.find((s) => s.beneficiaryId === b.id);
                  return (
                    <label
                      key={b.id}
                      className={cn(
                        "flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition",
                        checked
                          ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                          : "border-[var(--line)] bg-[var(--surface-2)] hover:border-[var(--line-strong)]"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBeneficiarySelection(b.id)}
                          className="h-4 w-4 accent-[var(--accent)] cursor-pointer"
                        />
                        <Avatar name={b.name} size={28} />
                        <span className="min-w-0 text-start">
                          <span className="block truncate text-xs font-semibold text-[var(--text)]" dir="auto">
                            {b.name}
                          </span>
                          <span className="block truncate font-mono text-[11px] text-[var(--muted)]">
                            <bdi dir="ltr">{b.accountNumber}</bdi>
                          </span>
                        </span>
                      </span>
                      {checked && share && (
                        <span className="tabular shrink-0 text-xs font-bold text-[var(--accent-text)]">
                          <bdi dir="ltr">{money(share.amount)}</bdi>
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {beneficiaries.length > 0 && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2.5 text-xs text-[var(--text)]">
              <input
                type="checkbox"
                checked={includeSelf}
                onChange={(e) => setIncludeSelf(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)] cursor-pointer"
              />
              <span>
                {tr("mreq_split_include_self", {
                  fr: "M'inclure dans le partage (ma part n'est pas demandée)",
                  ar: "إدراج حصتي في التقسيم (لا يُرسل طلب لنفسي)",
                  en: "Include myself in the split (my share is excluded from requests)",
                })}
              </span>
            </label>
          )}

          {splitCalculation.valid && (
            <div
              data-testid="split-preview"
              className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs text-[var(--muted)]"
            >
              {tr("mreq_split_summary", {
                fr: `${selectedBeneficiaries.length} demande(s) · Total demandé :`,
                ar: `${selectedBeneficiaries.length} طلب(ات) · المجموع المطلوب:`,
                en: `${selectedBeneficiaries.length} request(s) · Total requested:`,
              })}{" "}
              <strong className="tabular text-[var(--text)]">
                <bdi dir="ltr">
                  {money(
                    splitCalculation.shares.reduce((acc, s) => acc + s.amount, 0),
                    currency
                  )}
                </bdi>
              </strong>
            </div>
          )}

          <Button
            type="submit"
            block
            loading={splitSubmitting}
            disabled={!splitCalculation.valid || splitSubmitting}
            data-testid="split-submit-btn"
          >
            <Split className="h-4 w-4" aria-hidden />
            {tr("mreq_split_submit", {
              fr: "Créer les demandes de partage",
              ar: "إنشاء طلبات التقسيم",
              en: "Create Split Requests",
            })}
          </Button>
        </form>
      </Card>

      {/* New Money Request BottomSheet */}
      <BottomSheet
        isOpen={newSheetOpen}
        onClose={() => setNewSheetOpen(false)}
        title={tr("mreq_sheet_title", {
          fr: "Nouvelle demande d'argent",
          ar: "طلب مال جديد",
          en: "New Money Request",
        })}
        subtitle={tr("mreq_sheet_subtitle", {
          fr: "Demandez un paiement à un contact Vaultis.",
          ar: "اطلب دفعة مالية من جهة اتصال Vaultis.",
          en: "Request a payment from a Vaultis contact.",
        })}
        headerIcon={<HandCoins className="h-5 w-5" aria-hidden />}
      >
        <form
          onSubmit={(e) => void handleSubmit(onSubmitNewRequest)(e)}
          className="space-y-4"
          noValidate
        >
          {sheetError && <Alert variant="danger">{sheetError}</Alert>}

          {beneficiaries.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[var(--muted)]">
                {tr("mreq_quick_pick", {
                  fr: "Choisir un bénéficiaire",
                  ar: "اختيار مستفيد سريع",
                  en: "Quick-pick beneficiary",
                })}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {beneficiaries.slice(0, 5).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setValue("counterpartyAccountNumber", b.accountNumber, { shouldValidate: true });
                      setValue("counterpartyName", b.name, { shouldValidate: true });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text)] transition hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Avatar name={b.name} size={20} />
                    <span dir="auto">{b.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <TextField
            label={tr("mreq_field_account", {
              fr: "Compte du destinataire *",
              ar: "حساب المستلم *",
              en: "Recipient account *",
            })}
            placeholder="SW-8821904412"
            dir="ltr"
            error={translateValidation(tr, errors.counterpartyAccountNumber?.message)}
            {...register("counterpartyAccountNumber")}
          />

          <TextField
            label={tr("mreq_field_name", {
              fr: "Nom du contact",
              ar: "اسم جهة الاتصال",
              en: "Contact name",
            })}
            placeholder={tr("mreq_field_name_ph", {
              fr: "Ex. Yasmine Ben Ali",
              ar: "مثال: ياسمين بن علي",
              en: "e.g. Yasmine Ben Ali",
            })}
            error={translateValidation(tr, errors.counterpartyName?.message)}
            {...register("counterpartyName")}
          />

          <TextField
            label={tr("mreq_field_amount", {
              fr: `Montant (${symbol}) *`,
              ar: `المبلغ (${symbol}) *`,
              en: `Amount (${symbol}) *`,
            })}
            inputMode="decimal"
            placeholder={decimals === 3 ? "0.000" : "0.00"}
            error={translateValidation(tr, errors.amount?.message)}
            {...register("amount")}
          />

          <TextField
            label={tr("mreq_field_note", {
              fr: "Note (optionnelle)",
              ar: "ملاحظة (اختيارية)",
              en: "Note (optional)",
            })}
            icon={FileText}
            placeholder={tr("mreq_field_note_ph", {
              fr: "Ex. Remboursement café",
              ar: "مثال: ثمن القهوة",
              en: "e.g. Coffee reimbursement",
            })}
            error={translateValidation(tr, errors.note?.message)}
            {...register("note")}
          />

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="subtle" onClick={() => setNewSheetOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" loading={createRequestMutation.isPending}>
              {tr("mreq_send_btn", {
                fr: "Envoyer la demande",
                ar: "إرسال الطلب",
                en: "Send Request",
              })}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
