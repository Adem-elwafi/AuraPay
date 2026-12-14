import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Wallet } from "lucide-react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import type { CategoryBudget } from "../../api/types";
import { BottomSheet, Button, Select, Switch, TextField } from "../../components/ui";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { resolveCategoryLabel } from "../../core/categories";
import { useUpsertBudgetMutation } from "../../core/query";
import {
  createCategoryBudgetSchema,
  translateValidation,
  type CategoryBudgetValues,
} from "../../core/validation";
import { parseLocalizedAmount } from "../../lib/money";

export interface EnvelopeEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthYear: string;
  monthLabel: string;
  editingBudget: CategoryBudget | null;
  existingCategories?: string[];
}

export function EnvelopeEditorModal({
  isOpen,
  onClose,
  monthYear,
  monthLabel,
  editingBudget,
  existingCategories = [],
}: EnvelopeEditorModalProps) {
  const tr = useTr();

  const title = editingBudget
    ? tr("envelope_edit_title", {
        fr: "Modifier l'enveloppe",
        en: "Edit Envelope",
        ar: "تعديل الغلاف",
      })
    : tr("envelope_create_title", {
        fr: "Nouvelle enveloppe",
        en: "New Envelope",
        ar: "غلاف جديد",
      });

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={monthLabel}
      headerIcon={<Wallet className="h-5 w-5" aria-hidden />}
      size="md"
    >
      <EnvelopeEditorForm
        key={`${editingBudget?.id ?? "new"}-${monthYear}`}
        onClose={onClose}
        monthYear={monthYear}
        editingBudget={editingBudget}
        existingCategories={existingCategories}
      />
    </BottomSheet>
  );
}

interface EnvelopeEditorFormProps {
  onClose: () => void;
  monthYear: string;
  editingBudget: CategoryBudget | null;
  existingCategories: string[];
}

function EnvelopeEditorForm({
  onClose,
  monthYear,
  editingBudget,
  existingCategories,
}: EnvelopeEditorFormProps) {
  const { t, language, isRtl } = useLanguage();
  const tr = useTr();
  const { currency, categories } = usePreferences();
  const { showToast } = useToast();
  const upsertBudget = useUpsertBudgetMutation();

  const symbol = currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : "$";

  const categoryOptions = useMemo(() => {
    const enabled = categories.filter((c) => c.enabled && c.id !== "REVENUS");
    const ids = enabled.map((c) => c.id);
    if (editingBudget && !ids.includes(editingBudget.category)) {
      ids.push(editingBudget.category);
    }
    if (ids.length === 0) {
      ids.push("AUTRE");
    }
    return ids.map((id) => ({
      value: id,
      label: resolveCategoryLabel(id, categories, t, language),
    }));
  }, [categories, editingBudget, language, t]);

  const defaultCategory = useMemo(() => {
    if (editingBudget) return editingBudget.category;
    const existingSet = new Set(existingCategories);
    const available = categoryOptions.find((opt) => !existingSet.has(opt.value));
    return available?.value ?? categoryOptions[0]?.value ?? "AUTRE";
  }, [categoryOptions, editingBudget, existingCategories]);

  const schema = useMemo(() => createCategoryBudgetSchema(currency), [currency]);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CategoryBudgetValues>({
    resolver: zodResolver(schema) as Resolver<CategoryBudgetValues>,
    defaultValues: {
      category: defaultCategory,
      monthlyLimit: editingBudget ? String(editingBudget.monthlyLimit) : "",
      rollover: editingBudget ? Boolean(editingBudget.rollover) : false,
    },
  });

  const onSubmit = async (values: CategoryBudgetValues) => {
    const parsedAmount = parseLocalizedAmount(values.monthlyLimit);
    try {
      await upsertBudget.mutateAsync({
        category: values.category,
        monthlyLimit: parsedAmount,
        monthYear,
        rollover: Boolean(values.rollover),
      });
      showToast({
        type: "success",
        message: editingBudget
          ? tr("envelope_updated_toast", {
              fr: "Enveloppe mise à jour avec succès.",
              en: "Envelope updated.",
              ar: "تم تحديث الغلاف بنجاح.",
            })
          : tr("envelope_created_toast", {
              fr: "Enveloppe enregistrée avec succès.",
              en: "Envelope saved.",
              ar: "تم حفظ الغلاف بنجاح.",
            }),
      });
      onClose();
    } catch (err) {
      showToast({
        type: "error",
        message:
          err instanceof Error && err.message
            ? err.message
            : tr("envelope_save_error", {
                fr: "Impossible d'enregistrer cette enveloppe.",
                en: "Could not save this envelope.",
                ar: "تعذر حفظ هذا الغلاف.",
              }),
      });
    }
  };

  const categoryError = translateValidation(tr, errors.category?.message);
  const amountError = translateValidation(tr, errors.monthlyLimit?.message);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit(onSubmit)(e);
      }}
      className="space-y-4"
    >
      <div>
        <Controller
          name="category"
          control={control}
          render={({ field }) => (
            <Select
              id="envelope-category-select"
              label={tr("category", { fr: "Catégorie", en: "Category", ar: "التصنيف" })}
              ariaLabel={tr("category", { fr: "Catégorie", en: "Category", ar: "التصنيف" })}
              options={categoryOptions}
              value={field.value}
              onChange={field.onChange}
              disabled={Boolean(editingBudget)}
            />
          )}
        />
        {categoryError && <p className="mt-1.5 text-[12px] text-[var(--negative)]">{categoryError}</p>}
      </div>

      <TextField
        id="envelope-monthly-limit"
        label={`${tr("envelope_monthly_limit_label", {
          fr: "Plafond mensuel",
          en: "Monthly limit",
          ar: "الحد الشهري",
        })} (${symbol})`}
        inputMode="decimal"
        placeholder="500"
        trailing={<span className="text-xs font-bold text-[var(--muted)]">{symbol}</span>}
        error={amountError}
        {...register("monthlyLimit")}
      />

      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3">
        <Controller
          name="rollover"
          control={control}
          render={({ field }) => (
            <Switch
              id="envelope-rollover-switch"
              checked={field.value}
              onChange={field.onChange}
              label={tr("envelope_rollover_label", {
                fr: "Reporter le solde non dépensé",
                en: "Rollover unused balance",
                ar: "ترحيل الرصيد غير المنفق",
              })}
              title={tr("envelope_rollover_label", {
                fr: "Reporter le solde non dépensé",
                en: "Rollover unused balance",
                ar: "ترحيل الرصيد غير المنفق",
              })}
              description={tr("envelope_rollover_hint", {
                fr: "Ajoute le reste du mois précédent au plafond de ce mois.",
                en: "Adds any unspent balance from last month to this month's limit.",
                ar: "يضيف الرصيد المتبقي من الشهر السابق إلى حد هذا الشهر.",
              })}
            />
          )}
        />
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-2">
        <Button type="button" variant="subtle" size="md" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          size="md"
          data-testid="envelope-save-btn"
          loading={isSubmitting || upsertBudget.isPending}
        >
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

export default EnvelopeEditorModal;
