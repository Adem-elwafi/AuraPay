import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Coins,
  PiggyBank,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { getApiErrorMessage } from "../../api/axiosConfig";
import type { SavingsGoal } from "../../api/types";
import {
  Alert,
  BottomSheet,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Skeleton,
  Switch,
  TextField,
} from "../../components/ui";
import { Badge, ProgressBar } from "../../components/ui/primitives";
import { useTr } from "../../components/useTr";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import {
  useCreateSavingsGoalMutation,
  useDeleteSavingsGoalMutation,
  useFundSavingsGoalMutation,
  useSavingsGoalsQuery,
  useWithdrawSavingsGoalMutation,
} from "../../core/query";
import {
  createGoalTransferSchema,
  createSavingsGoalSchema,
  translateValidation,
  type CreateGoalTransferValues,
  type CreateSavingsGoalValues,
} from "../../core/validation";
import { cn } from "../../lib/cn";
import { formatMoney, formatShortDate } from "../../lib/format";
import { getCurrencyDecimals, parseLocalizedAmount } from "../../lib/money";

interface TransferModalState {
  mode: "fund" | "withdraw";
  goal: SavingsGoal;
}

export function SavingsGoalsPanel() {
  const { wallet, refreshUserData } = useAuth();
  const { t, isRtl } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode } = usePreferences();
  const { showToast, confirm } = useToast();

  const goalsQuery = useSavingsGoalsQuery();
  const createGoal = useCreateSavingsGoalMutation();
  const fundGoal = useFundSavingsGoalMutation();
  const withdrawGoal = useWithdrawSavingsGoalMutation();
  const deleteGoal = useDeleteSavingsGoalMutation();

  const [createOpen, setCreateOpen] = useState(false);
  const [transferState, setTransferState] = useState<TransferModalState | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const goals = useMemo(() => (Array.isArray(goalsQuery.data) ? goalsQuery.data : []), [goalsQuery.data]);
  const loading = goalsQuery.isPending && !goalsQuery.data;

  const money = (value: number, curr: string = currency) =>
    discreetMode ? "••••" : formatMoney(value, curr);

  const handleDeleteGoal = async (goal: SavingsGoal) => {
    const accepted = await confirm({
      title: t("delete"),
      message: tr("goal_delete_confirm", {
        fr: `Supprimer la poche d'épargne « ${goal.name} » ?`,
        en: `Delete savings pocket "${goal.name}"?`,
        ar: `هل تريد حذف حصالة الادخار « ${goal.name} »؟`,
      }),
      confirmLabel: t("delete"),
      variant: "danger",
    });
    if (!accepted) return;

    setDeletingId(goal.id);
    try {
      await deleteGoal.mutateAsync(goal.id);
      showToast({
        type: "success",
        message: tr("goal_deleted_toast", {
          fr: "Poche d'épargne supprimée.",
          en: "Savings pocket deleted.",
          ar: "تم حذف حصالة الادخار.",
        }),
      });
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("goal_delete_error", {
            fr: "Impossible de supprimer cette poche d'épargne.",
            en: "Could not delete this savings pocket.",
            ar: "تعذر حذف حصالة الادخار.",
          })
        ),
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Card className="flex min-w-0 flex-col gap-4" data-testid="savings-goals-panel">
      <CardHeader
        title={tr("goals_section_title", {
          fr: "Poches d'épargne",
          en: "Savings Pockets",
          ar: "حصالات الادخار",
        })}
        description={tr("goals_section_desc", {
          fr: "Mettez de côté pour vos projets avec suivi instantané.",
          en: "Set aside funds for your goals with instant progress tracking.",
          ar: "ادخر لمشاريعك مع متابعة فورية للتقدم.",
        })}
        icon={PiggyBank}
        action={
          <Button
            type="button"
            size="sm"
            data-testid="goal-new-btn"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="h-4 w-4" aria-hidden />
            {tr("goal_new_pocket", {
              fr: "Nouvelle poche",
              en: "New Pocket",
              ar: "حصالة جديدة",
            })}
          </Button>
        }
      />

      {goalsQuery.isError && (
        <Alert
          variant="danger"
          action={
            <Button type="button" variant="subtle" size="sm" onClick={() => void goalsQuery.refetch()}>
              {t("retry")}
            </Button>
          }
        >
          {tr("goals_load_error", {
            fr: "Impossible de charger vos poches d'épargne.",
            en: "Could not load your savings pockets.",
            ar: "تعذر تحميل حصالات الادخار.",
          })}
        </Alert>
      )}

      {loading ? (
        <div className="space-y-3" role="status" aria-label={t("loading")}>
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
      ) : goals.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title={tr("goals_empty_title", {
            fr: "Aucune poche d'épargne",
            en: "No savings pockets yet",
            ar: "لا توجد حصالات ادخار بعد",
          })}
          description={tr("goals_empty_desc", {
            fr: "Créez une poche dédiée (Fonds d'urgence, Voyage, Matériel…) et alimentez-la à votre rythme.",
            en: "Create a dedicated pocket (Emergency fund, Travel, Gear…) and fund it at your own pace.",
            ar: "أنشئ حصالة مخصصة (صندوق طوارئ، سفر، معدات…) وموّلها بالوتيرة التي تناسبك.",
          })}
          action={
            <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              {tr("goal_new_pocket", {
                fr: "Nouvelle poche",
                en: "New Pocket",
                ar: "حصالة جديدة",
              })}
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3.5">
          {goals.map((goal) => {
            const goalCurrency = goal.currency || currency;
            const pct =
              goal.targetAmount > 0
                ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                : 0;
            const completed = goal.targetAmount > 0 && goal.currentAmount >= goal.targetAmount;

            return (
              <li
                key={goal.id}
                data-testid={`goal-card-${goal.id}`}
                className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 transition hover:border-[var(--line-strong)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 text-start">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-[var(--text)]" dir="auto">
                        {goal.name}
                      </h3>
                      {goal.roundUpEnabled && (
                        <Badge variant="accent" className="gap-1">
                          <Sparkles className="h-3 w-3" aria-hidden />
                          <span>
                            {tr("goal_roundup_badge", {
                              fr: "Arrondi auto",
                              en: "Round-up",
                              ar: "تقريب تلقائي",
                            })}
                          </span>
                        </Badge>
                      )}
                      {completed && (
                        <Badge variant="positive">
                          {tr("goal_completed_badge", {
                            fr: "Objectif atteint",
                            en: "Completed",
                            ar: "مكتمل",
                          })}
                        </Badge>
                      )}
                    </div>

                    {goal.targetDate && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--muted)]">
                        <Calendar className="h-3 w-3 shrink-0" aria-hidden />
                        <span>
                          {tr("goal_target_date_prefix", {
                            fr: "Échéance :",
                            en: "Target:",
                            ar: "الموعد:",
                          })}{" "}
                          <bdi dir="ltr">{formatShortDate(goal.targetDate) || goal.targetDate}</bdi>
                        </span>
                      </p>
                    )}
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 rounded-lg hover:text-[var(--negative)]"
                    data-testid={`goal-delete-btn-${goal.id}`}
                    loading={deletingId === goal.id}
                    aria-label={`${t("delete")} ${goal.name}`}
                    onClick={() => void handleDeleteGoal(goal)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </div>

                {/* Amounts + Progress */}
                <div className="mt-3">
                  <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="tabular font-semibold text-[var(--text)]">
                      <bdi dir="ltr">{money(goal.currentAmount, goalCurrency)}</bdi>{" "}
                      <span className="font-normal text-[var(--muted)]">/</span>{" "}
                      <bdi dir="ltr" className="text-[var(--muted)]">
                        {money(goal.targetAmount, goalCurrency)}
                      </bdi>
                    </span>
                    <span className="tabular font-semibold text-[var(--accent-text)]">
                      <bdi dir="ltr">{pct} %</bdi>
                    </span>
                  </div>
                  <ProgressBar
                    value={pct}
                    label={goal.name}
                    className={cn(
                      "h-2",
                      completed && "[&>div]:bg-emerald-600 dark:[&>div]:bg-emerald-500"
                    )}
                  />
                </div>

                {/* Fund & Withdraw Actions */}
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="goal-fund-btn"
                    onClick={() => setTransferState({ mode: "fund", goal })}
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                    {tr("goal_fund_action", {
                      fr: "Alimenter",
                      en: "Fund",
                      ar: "تمويل",
                    })}
                  </Button>

                  <Button
                    type="button"
                    variant="subtle"
                    size="sm"
                    data-testid="goal-withdraw-btn"
                    disabled={goal.currentAmount <= 0}
                    onClick={() => setTransferState({ mode: "withdraw", goal })}
                  >
                    <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden />
                    {tr("goal_withdraw_action", {
                      fr: "Retirer",
                      en: "Withdraw",
                      ar: "سحب",
                    })}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Create New Pocket BottomSheet */}
      <BottomSheet
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title={tr("goal_create_title", {
          fr: "Nouvelle poche d'épargne",
          en: "New savings pocket",
          ar: "حصالة ادخار جديدة",
        })}
        subtitle={tr("goal_create_subtitle", {
          fr: "Définissez un objectif et suivez votre progression.",
          en: "Set a target and track your savings progress.",
          ar: "حدد هدفًا وتابع تقدم ادخارك.",
        })}
        headerIcon={<PiggyBank className="h-5 w-5" aria-hidden />}
      >
        <CreateGoalForm
          key={`create-goal-${currency}-${String(createOpen)}`}
          currency={currency}
          symbol={currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : "$"}
          isPending={createGoal.isPending}
          onCancel={() => setCreateOpen(false)}
          onSubmitGoal={async (values) => {
            const targetAmount = parseLocalizedAmount(values.targetAmount);
            const rawInit =
              typeof values.initialAmount === "string"
                ? values.initialAmount.trim()
                : values.initialAmount;
            const initialAmount =
              rawInit !== undefined && rawInit !== "" ? parseLocalizedAmount(rawInit) : 0;

            try {
              await createGoal.mutateAsync({
                name: values.name.trim(),
                targetAmount,
                initialAmount: initialAmount > 0 ? initialAmount : undefined,
                currency,
                targetDate: values.targetDate?.trim() || undefined,
                roundUpEnabled: Boolean(values.roundUpEnabled),
              });
              showToast({
                type: "success",
                message: tr("goal_created_toast", {
                  fr: "Poche d'épargne créée.",
                  en: "Savings pocket created.",
                  ar: "تم إنشاء حصالة الادخار.",
                }),
              });
              setCreateOpen(false);
            } catch (err) {
              showToast({
                type: "error",
                message: getApiErrorMessage(
                  err,
                  tr("goal_create_error", {
                    fr: "Impossible de créer cette poche d'épargne.",
                    en: "Could not create savings pocket.",
                    ar: "تعذر إنشاء حصالة الادخار.",
                  })
                ),
              });
            }
          }}
        />
      </BottomSheet>

      {/* Fund / Withdraw BottomSheet */}
      <BottomSheet
        isOpen={Boolean(transferState)}
        onClose={() => setTransferState(null)}
        title={
          transferState?.mode === "withdraw"
            ? tr("goal_withdraw_title", {
                fr: "Retirer vers le portefeuille",
                en: "Withdraw to wallet",
                ar: "سحب إلى المحفظة",
              })
            : tr("goal_fund_title", {
                fr: "Alimenter la poche",
                en: "Fund savings pocket",
                ar: "تمويل حصالة الادخار",
              })
        }
        subtitle={transferState?.goal.name}
        headerIcon={<Coins className="h-5 w-5" aria-hidden />}
      >
        {transferState && (
          <GoalTransferForm
            key={`${transferState.mode}-${transferState.goal.id}`}
            mode={transferState.mode}
            goal={transferState.goal}
            walletBalance={wallet?.balance ?? 0}
            fallbackCurrency={currency}
            discreetMode={discreetMode}
            isPending={fundGoal.isPending || withdrawGoal.isPending}
            onCancel={() => setTransferState(null)}
            onSubmitTransfer={async (amount) => {
              const { mode, goal } = transferState;
              try {
                if (mode === "fund") {
                  await fundGoal.mutateAsync({ id: goal.id, amount });
                } else {
                  await withdrawGoal.mutateAsync({ id: goal.id, amount });
                }
                await refreshUserData().catch(() => undefined);
                showToast({
                  type: "success",
                  message:
                    mode === "fund"
                      ? tr("goal_funded_toast", {
                          fr: "Poche alimentée avec succès.",
                          en: "Savings pocket funded.",
                          ar: "تم تمويل الحصالة بنجاح.",
                        })
                      : tr("goal_withdrawn_toast", {
                          fr: "Retrait effectué vers votre portefeuille.",
                          en: "Withdrawn to your wallet.",
                          ar: "تم السحب إلى محفظتك بنجاح.",
                        }),
                });
                setTransferState(null);
              } catch (err) {
                showToast({
                  type: "error",
                  message: getApiErrorMessage(
                    err,
                    tr("goal_transfer_error", {
                      fr: "Opération impossible sur cette poche.",
                      en: "Could not complete pocket transfer.",
                      ar: "تعذر تنفيذ العملية على الحصالة.",
                    })
                  ),
                });
              }
            }}
          />
        )}
      </BottomSheet>
    </Card>
  );
}

interface CreateGoalFormProps {
  currency: string;
  symbol: string;
  isPending: boolean;
  onCancel: () => void;
  onSubmitGoal: (values: CreateSavingsGoalValues) => Promise<void>;
}

function CreateGoalForm({
  currency,
  symbol,
  isPending,
  onCancel,
  onSubmitGoal,
}: CreateGoalFormProps) {
  const { t } = useLanguage();
  const tr = useTr();
  const schema = useMemo(() => createSavingsGoalSchema(currency), [currency]);
  const amountPlaceholder = getCurrencyDecimals(currency) === 3 ? "500.000" : "500.00";

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreateSavingsGoalValues>({
    resolver: zodResolver(schema) as Resolver<CreateSavingsGoalValues>,
    defaultValues: {
      name: "",
      targetAmount: "",
      initialAmount: "",
      targetDate: "",
      roundUpEnabled: false,
    },
  });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit(onSubmitGoal)(e);
      }}
      className="space-y-4"
    >
      <TextField
        id="goal-name-input"
        label={tr("goal_name_label", {
          fr: "Nom de l'objectif",
          en: "Pocket name",
          ar: "اسم الهدف",
        })}
        placeholder={tr("goal_name_placeholder", {
          fr: "Ex. Fonds d'urgence, Voyage…",
          en: "e.g. Emergency fund, Travel…",
          ar: "مثال: صندوق طوارئ، سفر…",
        })}
        error={translateValidation(tr, errors.name?.message)}
        {...register("name")}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id="goal-target-amount-input"
          label={`${tr("goal_target_amount_label", {
            fr: "Montant cible",
            en: "Target amount",
            ar: "المبلغ المستهدف",
          })} (${symbol})`}
          inputMode="decimal"
          placeholder={amountPlaceholder}
          trailing={<span className="text-xs font-bold text-[var(--muted)]">{symbol}</span>}
          error={translateValidation(tr, errors.targetAmount?.message)}
          {...register("targetAmount")}
        />

        <TextField
          id="goal-initial-amount-input"
          label={`${tr("goal_initial_amount_label", {
            fr: "Dépôt initial (optionnel)",
            en: "Initial amount (optional)",
            ar: "المبلغ الأولي (اختياري)",
          })} (${symbol})`}
          inputMode="decimal"
          placeholder="0"
          trailing={<span className="text-xs font-bold text-[var(--muted)]">{symbol}</span>}
          error={translateValidation(tr, errors.initialAmount?.message)}
          {...register("initialAmount")}
        />
      </div>

      <TextField
        id="goal-target-date-input"
        type="date"
        label={tr("goal_target_date_label", {
          fr: "Date cible (optionnel)",
          en: "Target date (optional)",
          ar: "التاريخ المستهدف (اختياري)",
        })}
        error={translateValidation(tr, errors.targetDate?.message)}
        {...register("targetDate")}
      />

      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3">
        <Controller
          name="roundUpEnabled"
          control={control}
          render={({ field }) => (
            <Switch
              id="goal-roundup-switch"
              checked={Boolean(field.value)}
              onChange={field.onChange}
              label={tr("goal_roundup_label", {
                fr: "Arrondi automatique des dépenses",
                en: "Automatic spare-change round-up",
                ar: "تقريب المصاريف تلقائيًا",
              })}
              title={tr("goal_roundup_label", {
                fr: "Arrondi automatique des dépenses",
                en: "Automatic spare-change round-up",
                ar: "تقريب المصاريف تلقائيًا",
              })}
              description={tr("goal_roundup_hint", {
                fr: "Met de côté la monnaie arrondie lors de vos paiements par carte.",
                en: "Sets aside rounded spare change from card purchases.",
                ar: "يدخر الفكة المقربة تلقائيًا عند الدفع بالبطاقة.",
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
          data-testid="goal-create-submit-btn"
          loading={isSubmitting || isPending}
        >
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

interface GoalTransferFormProps {
  mode: "fund" | "withdraw";
  goal: SavingsGoal;
  walletBalance: number;
  fallbackCurrency: string;
  discreetMode: boolean;
  isPending: boolean;
  onCancel: () => void;
  onSubmitTransfer: (amount: number) => Promise<void>;
}

function GoalTransferForm({
  mode,
  goal,
  walletBalance,
  fallbackCurrency,
  discreetMode,
  isPending,
  onCancel,
  onSubmitTransfer,
}: GoalTransferFormProps) {
  const { t, isRtl } = useLanguage();
  const tr = useTr();

  const effectiveCurrency = goal.currency || fallbackCurrency;
  const symbol =
    effectiveCurrency === "TND" ? (isRtl ? "د.ت" : "DT") : effectiveCurrency === "EUR" ? "€" : "$";
  const maxAmount =
    mode === "fund" ? Math.max(0, walletBalance) : Math.max(0, goal.currentAmount);

  const schema = useMemo(
    () => createGoalTransferSchema(effectiveCurrency, maxAmount),
    [effectiveCurrency, maxAmount]
  );

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateGoalTransferValues>({
    resolver: zodResolver(schema) as Resolver<CreateGoalTransferValues>,
    defaultValues: {
      amount: "",
    },
  });

  const maxFormatted = discreetMode ? "••••" : formatMoney(maxAmount, effectiveCurrency);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit(async (values) => {
          await onSubmitTransfer(parseLocalizedAmount(values.amount));
        })(e);
      }}
      className="space-y-4"
    >
      <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs">
        <span className="text-[var(--muted)]">
          {mode === "fund"
            ? tr("goal_available_wallet", {
                fr: "Disponible sur le portefeuille",
                en: "Available in wallet",
                ar: "المتاح في المحفظة",
              })
            : tr("goal_available_pocket", {
                fr: "Disponible dans la poche",
                en: "Available in pocket",
                ar: "المتاح في الحصالة",
              })}
        </span>
        <span className="tabular font-semibold text-[var(--text)]">
          <bdi dir="ltr">{maxFormatted}</bdi>
        </span>
      </div>

      <TextField
        id="goal-transfer-amount-input"
        label={`${tr("amount", { fr: "Montant", en: "Amount", ar: "المبلغ" })} (${symbol})`}
        inputMode="decimal"
        placeholder={getCurrencyDecimals(effectiveCurrency) === 3 ? "50.000" : "50.00"}
        trailing={
          <div className="flex items-center gap-1.5">
            {maxAmount > 0 && (
              <button
                type="button"
                onClick={() =>
                  setValue("amount", String(maxAmount), { shouldValidate: true })
                }
                className="rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-text)] transition hover:border-[var(--accent)] cursor-pointer"
              >
                {tr("max_label", { fr: "Max", en: "Max", ar: "الأقصى" })}
              </button>
            )}
            <span className="text-xs font-bold text-[var(--muted)]">{symbol}</span>
          </div>
        }
        error={translateValidation(tr, errors.amount?.message)}
        {...register("amount")}
      />

      <div className="flex items-center justify-end gap-2.5 pt-2">
        <Button type="button" variant="subtle" size="md" onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          size="md"
          data-testid="goal-transfer-submit-btn"
          loading={isSubmitting || isPending}
        >
          {mode === "fund"
            ? tr("goal_fund_action", { fr: "Alimenter", en: "Fund", ar: "تمويل" })
            : tr("goal_withdraw_action", { fr: "Retirer", en: "Withdraw", ar: "سحب" })}
        </Button>
      </div>
    </form>
  );
}

export default SavingsGoalsPanel;
