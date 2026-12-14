import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Calendar,
  CreditCard,
  Plus,
  Receipt,
  Repeat,
  Trash2,
  Zap,
} from "lucide-react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { getApiErrorMessage } from "../../api/axiosConfig";
import type {
  RecurringBill,
  RecurringCadence,
  TransactionCategory,
  TransactionType,
} from "../../api/types";
import {
  Alert,
  BottomSheet,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Select,
  Skeleton,
  Switch,
  TextField,
} from "../../components/ui";
import { Badge } from "../../components/ui/primitives";
import { useTr } from "../../components/useTr";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { resolveCategoryLabel } from "../../core/categories";
import {
  useCreateDepositMutation,
  useCreateExpenseMutation,
  useCreateRecurringBillMutation,
  useDeleteRecurringBillMutation,
  useRecurringBillsQuery,
  useToggleRecurringBillMutation,
} from "../../core/query";
import {
  createRecurringBillSchema,
  translateValidation,
  type CreateRecurringBillValues,
} from "../../core/validation";
import { cn } from "../../lib/cn";
import { formatMoney, formatShortDate } from "../../lib/format";
import { getCurrencyDecimals, parseLocalizedAmount } from "../../lib/money";
import { TUNISIAN_BILL_TEMPLATES, type TunisianBillTemplate } from "../../lib/safeToSpend";

function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function RecurringBillsPanel() {
  const { refreshUserData } = useAuth();
  const { t, language, isRtl } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode, categories } = usePreferences();
  const { showToast, confirm } = useToast();

  const billsQuery = useRecurringBillsQuery();
  const createBill = useCreateRecurringBillMutation();
  const toggleBill = useToggleRecurringBillMutation();
  const deleteBill = useDeleteRecurringBillMutation();
  const createExpense = useCreateExpenseMutation();
  const createDeposit = useCreateDepositMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<TunisianBillTemplate | null>(null);
  const [modalRevision, setModalRevision] = useState(0);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const bills = useMemo(() => {
    const raw = Array.isArray(billsQuery.data) ? billsQuery.data : [];
    return [...raw].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }, [billsQuery.data]);

  const loading = billsQuery.isPending && !billsQuery.data;
  const money = (value: number, curr: string = currency) =>
    discreetMode ? "••••" : formatMoney(value, curr);

  const cadenceLabel = (cadence: RecurringCadence): string => {
    switch (cadence) {
      case "WEEKLY":
        return tr("cadence_weekly", { fr: "Hebdo", en: "Weekly", ar: "أسبوعي" });
      case "QUARTERLY":
        return tr("cadence_quarterly", { fr: "Trimestriel", en: "Quarterly", ar: "ربع سنوي" });
      case "YEARLY":
        return tr("cadence_yearly", { fr: "Annuel", en: "Yearly", ar: "سنوي" });
      case "MONTHLY":
      default:
        return tr("cadence_monthly", { fr: "Mensuel", en: "Monthly", ar: "شهري" });
    }
  };

  const openBlankModal = () => {
    setSelectedTemplate(null);
    setModalRevision((r) => r + 1);
    setModalOpen(true);
  };

  const openTemplateModal = (tpl: TunisianBillTemplate) => {
    setSelectedTemplate(tpl);
    setModalRevision((r) => r + 1);
    setModalOpen(true);
  };

  const handleToggleBill = async (bill: RecurringBill, nextActive: boolean) => {
    setTogglingId(bill.id);
    try {
      await toggleBill.mutateAsync({ id: bill.id, active: nextActive });
      showToast({
        type: "info",
        message: nextActive
          ? tr("bill_activated_toast", {
              fr: `Échéance « ${bill.title} » activée.`,
              en: `"${bill.title}" enabled.`,
              ar: `تم تفعيل « ${bill.title} ».`,
            })
          : tr("bill_paused_toast", {
              fr: `Échéance « ${bill.title} » mise en pause.`,
              en: `"${bill.title}" paused.`,
              ar: `تم إيقاف « ${bill.title} » مؤقتًا.`,
            }),
      });
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("bill_toggle_error", {
            fr: "Impossible de modifier le statut de l'échéance.",
            en: "Could not update bill status.",
            ar: "تعذر تحديث حالة الفاتورة.",
          })
        ),
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handlePayNow = async (bill: RecurringBill) => {
    setPayingId(bill.id);
    const description = bill.provider ? `${bill.title} — ${bill.provider}` : bill.title;
    const timestamp = new Date().toISOString();

    try {
      if (bill.type === "CREDIT") {
        await createDeposit.mutateAsync({
          amount: bill.amount,
          description,
          timestamp,
        });
      } else {
        await createExpense.mutateAsync({
          amount: bill.amount,
          category: bill.category || "FACTURES",
          description,
          timestamp,
        });
      }
      await refreshUserData().catch(() => undefined);
      showToast({
        type: "success",
        message:
          bill.type === "CREDIT"
            ? tr("bill_credited_toast", {
                fr: `Encaissement « ${bill.title} » enregistré.`,
                en: `"${bill.title}" deposit recorded.`,
                ar: `تم تسجيل إيداع « ${bill.title} ».`,
              })
            : tr("bill_paid_toast", {
                fr: `Facture « ${bill.title} » réglée.`,
                en: `"${bill.title}" paid.`,
                ar: `تم دفع فاتورة « ${bill.title} ».`,
              }),
      });
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("bill_pay_error", {
            fr: "Impossible d'effectuer le règlement de cette facture.",
            en: "Could not process bill payment.",
            ar: "تعذر دفع هذه الفاتورة.",
          })
        ),
      });
    } finally {
      setPayingId(null);
    }
  };

  const handleDeleteBill = async (bill: RecurringBill) => {
    const accepted = await confirm({
      title: t("delete"),
      message: tr("bill_delete_confirm", {
        fr: `Supprimer l'échéance « ${bill.title} » ?`,
        en: `Delete recurring bill "${bill.title}"?`,
        ar: `هل تريد حذف الفاتورة الدورية « ${bill.title} »؟`,
      }),
      confirmLabel: t("delete"),
      variant: "danger",
    });
    if (!accepted) return;

    setDeletingId(bill.id);
    try {
      await deleteBill.mutateAsync(bill.id);
      showToast({
        type: "success",
        message: tr("bill_deleted_toast", {
          fr: "Échéance récurrente supprimée.",
          en: "Recurring bill deleted.",
          ar: "تم حذف الفاتورة الدورية.",
        }),
      });
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("bill_delete_error", {
            fr: "Impossible de supprimer cette échéance.",
            en: "Could not delete this bill.",
            ar: "تعذر حذف هذه الفاتورة.",
          })
        ),
      });
    } finally {
      setDeletingId(null);
    }
  };

  const symbol = currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : "$";

  return (
    <Card className="flex min-w-0 flex-col gap-4" data-testid="recurring-bills-panel">
      <CardHeader
        title={tr("bills_section_title", {
          fr: "Factures & Échéances tunisiennes",
          en: "Recurring Bills & Tunisian Services",
          ar: "الفواتير والخدمات التونسية الدورية",
        })}
        description={tr("bills_section_desc", {
          fr: "Planifiez STEG, SONEDE, Topnet et vos abonnements pour sécuriser votre solde.",
          en: "Schedule STEG, SONEDE, Topnet and subscriptions to protect your balance.",
          ar: "جدول فواتير STEG وSONEDE وTopnet واشتراكاتك لحماية رصيدك.",
        })}
        icon={Receipt}
        action={
          <Button
            type="button"
            size="sm"
            data-testid="bill-new-btn"
            onClick={openBlankModal}
          >
            <Plus className="h-4 w-4" aria-hidden />
            {tr("bill_add_action", {
              fr: "Ajouter",
              en: "Add Bill",
              ar: "إضافة فاتورة",
            })}
          </Button>
        }
      />

      {/* Quick Tunisian Service Templates */}
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          {tr("bills_templates_label", {
            fr: "Modèles rapides Tunisie",
            en: "Tunisian quick templates",
            ar: "قوالب تونسية سريعة",
          })}
        </p>
        <div className="flex flex-wrap gap-2">
          {TUNISIAN_BILL_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              data-testid={`bill-template-${tpl.id}`}
              onClick={() => openTemplateModal(tpl)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line-strong)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Zap className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden />
              <span>{tpl.provider}</span>
              <span className="tabular text-[11px] text-[var(--muted)]">
                <bdi dir="ltr">{discreetMode ? "••" : formatMoney(tpl.amount, currency)}</bdi>
              </span>
            </button>
          ))}
        </div>
      </div>

      {billsQuery.isError && (
        <Alert
          variant="danger"
          action={
            <Button type="button" variant="subtle" size="sm" onClick={() => void billsQuery.refetch()}>
              {t("retry")}
            </Button>
          }
        >
          {tr("bills_load_error", {
            fr: "Impossible de charger vos factures récurrentes.",
            en: "Could not load your recurring bills.",
            ar: "تعذر تحميل الفواتير الدورية.",
          })}
        </Alert>
      )}

      {loading ? (
        <div className="space-y-3" role="status" aria-label={t("loading")}>
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : bills.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={tr("bills_empty_title", {
            fr: "Aucune échéance planifiée",
            en: "No scheduled recurring bills",
            ar: "لا توجد فواتير دورية مجدولة",
          })}
          description={tr("bills_empty_desc", {
            fr: "Cliquez sur un opérateur tunisien ci-dessus ou ajoutez une facture récurrente personnalisée.",
            en: "Pick a Tunisian provider template above or add a custom recurring bill.",
            ar: "اختر مزود خدمة تونسي أعلاه أو أضف فاتورة دورية مخصصة.",
          })}
          action={
            <Button type="button" size="sm" onClick={openBlankModal}>
              <Plus className="h-4 w-4" aria-hidden />
              {tr("bill_add_action", {
                fr: "Ajouter",
                en: "Add Bill",
                ar: "إضافة فاتورة",
              })}
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {bills.map((bill) => {
            const billCurrency = bill.currency || currency;
            const isCredit = bill.type === "CREDIT";
            const catLabel = resolveCategoryLabel(bill.category, categories, t, language);

            return (
              <li
                key={bill.id}
                data-testid={`bill-card-${bill.id}`}
                className={cn(
                  "rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 transition hover:border-[var(--line-strong)]",
                  !bill.active && "opacity-70"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 text-start">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-[var(--text)]" dir="auto">
                        {bill.title}
                      </h3>
                      {bill.provider && (
                        <Badge variant="accent">{bill.provider}</Badge>
                      )}
                      <Badge variant="outline" className="gap-1">
                        <Repeat className="h-3 w-3" aria-hidden />
                        <span>{cadenceLabel(bill.cadence)}</span>
                      </Badge>
                      {bill.autoPay && (
                        <Badge variant="positive">
                          {tr("bill_autopay_badge", {
                            fr: "Prélèvement auto",
                            en: "Auto-pay",
                            ar: "دفع تلقائي",
                          })}
                        </Badge>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span>
                          {tr("bill_next_due", {
                            fr: "Échéance :",
                            en: "Due:",
                            ar: "الاستحقاق:",
                          })}{" "}
                          <bdi dir="ltr" className="font-medium text-[var(--text)]">
                            {formatShortDate(bill.nextDueDate) || bill.nextDueDate}
                          </bdi>
                        </span>
                      </span>
                      <span className="truncate" dir="auto">
                        {catLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span
                      className={cn(
                        "tabular text-sm font-bold",
                        isCredit ? "text-[var(--positive)]" : "text-[var(--text)]"
                      )}
                    >
                      <bdi dir="ltr">
                        {isCredit ? "+" : ""}
                        {money(bill.amount, billCurrency)}
                      </bdi>
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                  <div className="flex items-center gap-2.5">
                    <Switch
                      checked={bill.active}
                      disabled={togglingId === bill.id}
                      onChange={(checked) => void handleToggleBill(bill, checked)}
                      label={`${tr("bill_toggle_active", {
                        fr: "Activer l'échéance",
                        en: "Toggle active bill",
                        ar: "تفعيل الفاتورة",
                      })} ${bill.title}`}
                    />
                    <span className="text-xs font-medium text-[var(--muted)]">
                      {bill.active
                        ? tr("bill_status_active", { fr: "Active", en: "Active", ar: "نشطة" })
                        : tr("bill_status_paused", { fr: "En pause", en: "Paused", ar: "متوقفة" })}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid="bill-pay-btn"
                      loading={payingId === bill.id}
                      onClick={() => void handlePayNow(bill)}
                    >
                      <CreditCard className="h-3.5 w-3.5" aria-hidden />
                      {isCredit
                        ? tr("bill_record_income_action", {
                            fr: "Encaisser",
                            en: "Record",
                            ar: "تسجيل",
                          })
                        : tr("bill_pay_now_action", {
                            fr: "Payer",
                            en: "Pay Now",
                            ar: "ادفع الآن",
                          })}
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 rounded-xl hover:text-[var(--negative)]"
                      data-testid={`bill-delete-btn-${bill.id}`}
                      loading={deletingId === bill.id}
                      aria-label={`${t("delete")} ${bill.title}`}
                      onClick={() => void handleDeleteBill(bill)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Add Recurring Bill BottomSheet */}
      <BottomSheet
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={tr("bill_create_title", {
          fr: "Nouvelle facture récurrente",
          en: "Add recurring bill",
          ar: "إضافة فاتورة دورية",
        })}
        subtitle={
          selectedTemplate
            ? `${selectedTemplate.provider} · ${selectedTemplate.title}`
            : tr("bill_create_subtitle", {
                fr: "Planifiez une dépense ou un revenu périodique.",
                en: "Schedule a repeating expense or income.",
                ar: "جدول مصروفًا أو دخلًا دوريًا.",
              })
        }
        headerIcon={<Receipt className="h-5 w-5" aria-hidden />}
      >
        <CreateBillForm
          key={`bill-form-${modalRevision}-${selectedTemplate?.id ?? "blank"}`}
          currency={currency}
          symbol={symbol}
          template={selectedTemplate}
          isPending={createBill.isPending}
          onCancel={() => setModalOpen(false)}
          onSubmitBill={async (values) => {
            const parsedAmount = parseLocalizedAmount(values.amount);
            try {
              await createBill.mutateAsync({
                title: values.title.trim(),
                provider: values.provider?.trim() || undefined,
                amount: parsedAmount,
                currency,
                category: values.category as TransactionCategory,
                type: values.type as TransactionType,
                cadence: values.cadence as RecurringCadence,
                nextDueDate: values.nextDueDate.trim(),
                autoPay: Boolean(values.autoPay),
                active: true,
              });
              showToast({
                type: "success",
                message: tr("bill_created_toast", {
                  fr: "Facture récurrente ajoutée.",
                  en: "Recurring bill added.",
                  ar: "تمت إضافة الفاتورة الدورية.",
                }),
              });
              setModalOpen(false);
            } catch (err) {
              showToast({
                type: "error",
                message: getApiErrorMessage(
                  err,
                  tr("bill_create_error", {
                    fr: "Impossible d'ajouter cette facture récurrente.",
                    en: "Could not add recurring bill.",
                    ar: "تعذر إضافة الفاتورة الدورية.",
                  })
                ),
              });
            }
          }}
        />
      </BottomSheet>
    </Card>
  );
}

interface CreateBillFormProps {
  currency: string;
  symbol: string;
  template: TunisianBillTemplate | null;
  isPending: boolean;
  onCancel: () => void;
  onSubmitBill: (values: CreateRecurringBillValues) => Promise<void>;
}

function CreateBillForm({
  currency,
  symbol,
  template,
  isPending,
  onCancel,
  onSubmitBill,
}: CreateBillFormProps) {
  const { t, language } = useLanguage();
  const tr = useTr();
  const { categories } = usePreferences();

  const schema = useMemo(() => createRecurringBillSchema(currency), [currency]);

  const categoryOptions = useMemo(() => {
    const enabled = categories.filter((c) => c.enabled);
    const ids = enabled.map((c) => c.id);
    if (!ids.includes("FACTURES")) ids.unshift("FACTURES");
    if (template && !ids.includes(template.category)) ids.push(template.category);
    return ids.map((id) => ({
      value: id,
      label: resolveCategoryLabel(id, categories, t, language),
    }));
  }, [categories, language, t, template]);

  const typeOptions = useMemo(
    () => [
      {
        value: "DEBIT",
        label: tr("bill_type_debit", { fr: "Dépense (Débit)", en: "Expense (Debit)", ar: "مصروف (خصم)" }),
      },
      {
        value: "CREDIT",
        label: tr("bill_type_credit", { fr: "Revenu (Crédit)", en: "Income (Credit)", ar: "دخل (إيداع)" }),
      },
    ],
    [tr]
  );

  const cadenceOptions = useMemo(
    () => [
      { value: "WEEKLY", label: tr("cadence_weekly_full", { fr: "Hebdomadaire", en: "Weekly", ar: "أسبوعي" }) },
      { value: "MONTHLY", label: tr("cadence_monthly_full", { fr: "Mensuelle", en: "Monthly", ar: "شهري" }) },
      { value: "QUARTERLY", label: tr("cadence_quarterly_full", { fr: "Trimestrielle", en: "Quarterly", ar: "ربع سنوي" }) },
      { value: "YEARLY", label: tr("cadence_yearly_full", { fr: "Annuelle", en: "Yearly", ar: "سنوي" }) },
    ],
    [tr]
  );

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreateRecurringBillValues>({
    resolver: zodResolver(schema) as Resolver<CreateRecurringBillValues>,
    defaultValues: {
      title: template?.title ?? "",
      provider: template?.provider ?? "",
      amount: template ? String(template.amount) : "",
      category: template?.category ?? "FACTURES",
      type: "DEBIT",
      cadence: template?.cadence ?? "MONTHLY",
      nextDueDate: getTodayYmd(),
      autoPay: false,
    },
  });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit(onSubmitBill)(e);
      }}
      className="space-y-4"
    >
      <TextField
        id="bill-title-input"
        label={tr("bill_title_label", {
          fr: "Libellé de la facture",
          en: "Bill title",
          ar: "عنوان الفاتورة",
        })}
        placeholder={tr("bill_title_placeholder", {
          fr: "Ex. Facture STEG, Loyer…",
          en: "e.g. STEG Electricity, Rent…",
          ar: "مثال: فاتورة STEG، إيجار…",
        })}
        error={translateValidation(tr, errors.title?.message)}
        {...register("title")}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id="bill-provider-input"
          label={tr("bill_provider_label", {
            fr: "Fournisseur (optionnel)",
            en: "Provider (optional)",
            ar: "المزود (اختياري)",
          })}
          placeholder="STEG, SONEDE, Topnet…"
          error={translateValidation(tr, errors.provider?.message)}
          {...register("provider")}
        />

        <TextField
          id="bill-amount-input"
          label={`${tr("amount", { fr: "Montant", en: "Amount", ar: "المبلغ" })} (${symbol})`}
          inputMode="decimal"
          placeholder={getCurrencyDecimals(currency) === 3 ? "145.000" : "145.00"}
          trailing={<span className="text-xs font-bold text-[var(--muted)]">{symbol}</span>}
          error={translateValidation(tr, errors.amount?.message)}
          {...register("amount")}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Controller
            name="category"
            control={control}
            render={({ field }) => (
              <Select
                id="bill-category-select"
                label={tr("category", { fr: "Catégorie", en: "Category", ar: "التصنيف" })}
                ariaLabel={tr("category", { fr: "Catégorie", en: "Category", ar: "التصنيف" })}
                options={categoryOptions}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
          {errors.category?.message && (
            <p className="mt-1.5 text-[12px] text-[var(--negative)]">
              {translateValidation(tr, errors.category.message)}
            </p>
          )}
        </div>

        <Controller
          name="cadence"
          control={control}
          render={({ field }) => (
            <Select
              id="bill-cadence-select"
              label={tr("bill_cadence_label", {
                fr: "Fréquence",
                en: "Cadence",
                ar: "الدورية",
              })}
              ariaLabel={tr("bill_cadence_label", {
                fr: "Fréquence",
                en: "Cadence",
                ar: "الدورية",
              })}
              options={cadenceOptions}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Controller
          name="type"
          control={control}
          render={({ field }) => (
            <Select
              id="bill-type-select"
              label={tr("bill_type_label", { fr: "Type", en: "Type", ar: "النوع" })}
              ariaLabel={tr("bill_type_label", { fr: "Type", en: "Type", ar: "النوع" })}
              options={typeOptions}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />

        <TextField
          id="bill-due-date-input"
          type="date"
          label={tr("bill_due_date_label", {
            fr: "Prochaine échéance",
            en: "Next due date",
            ar: "تاريخ الاستحقاق القادم",
          })}
          error={translateValidation(tr, errors.nextDueDate?.message)}
          {...register("nextDueDate")}
        />
      </div>

      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3">
        <Controller
          name="autoPay"
          control={control}
          render={({ field }) => (
            <Switch
              id="bill-autopay-switch"
              checked={Boolean(field.value)}
              onChange={field.onChange}
              label={tr("bill_autopay_label", {
                fr: "Prélèvement automatique",
                en: "Auto-pay enabled",
                ar: "تفعيل الدفع التلقائي",
              })}
              title={tr("bill_autopay_label", {
                fr: "Prélèvement automatique",
                en: "Auto-pay enabled",
                ar: "تفعيل الدفع التلقائي",
              })}
              description={tr("bill_autopay_hint", {
                fr: "Indique que cette facture est prélevée automatiquement à l'échéance.",
                en: "Marks this bill as automatically debited on its due date.",
                ar: "يشير إلى خصم هذه الفاتورة تلقائيًا في موعد استحقاقها.",
              })}
            />
          )}
        />
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-2">
        <Button type="button" variant="subtle" size="md" onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          size="md"
          data-testid="bill-create-submit-btn"
          loading={isSubmitting || isPending}
        >
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

export default RecurringBillsPanel;
