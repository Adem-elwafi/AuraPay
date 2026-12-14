import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Plus, Sparkles, Trash2 } from "lucide-react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { Badge, Button, Card, CardHeader, Select, Skeleton, Switch, TextField } from "../../components/ui";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { DEFAULT_CATEGORIES, usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { resolveCategoryLabel } from "../../core/categories";
import {
  useCategorizationRulesQuery,
  useCreateCategorizationRuleMutation,
  useDeleteCategorizationRuleMutation,
  useToggleCategorizationRuleMutation,
} from "../../core/query";
import {
  createCategorizationRuleSchema,
  translateValidation,
  type CreateCategorizationRuleValues,
} from "../../core/validation";

export function CategorizationRulesPanel() {
  const { t, language } = useLanguage();
  const tr = useTr();
  const { categories } = usePreferences();
  const { showToast } = useToast();

  const rulesQuery = useCategorizationRulesQuery();
  const createRuleMutation = useCreateCategorizationRuleMutation();
  const toggleRuleMutation = useToggleCategorizationRuleMutation();
  const deleteRuleMutation = useDeleteCategorizationRuleMutation();

  const categoryOptions = useMemo(() => {
    const enabled = categories.filter((c) => c.enabled);
    const base = enabled.length > 0 ? enabled : DEFAULT_CATEGORIES;
    const ids = base.map((c) => c.id);
    if (!ids.includes("REVENUS")) {
      ids.push("REVENUS");
    }
    return ids.map((id) => ({
      value: id,
      label: resolveCategoryLabel(id, categories, t, language),
    }));
  }, [categories, language, t]);

  const defaultCategory = categoryOptions[0]?.value ?? "ALIMENTATION";

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateCategorizationRuleValues>({
    resolver: zodResolver(createCategorizationRuleSchema) as Resolver<CreateCategorizationRuleValues>,
    defaultValues: {
      pattern: "",
      category: defaultCategory,
      priority: 10,
    },
  });

  const rules = useMemo(() => {
    const raw = Array.isArray(rulesQuery.data) ? rulesQuery.data : [];
    return [...raw].sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
  }, [rulesQuery.data]);

  const onSubmit = async (values: CreateCategorizationRuleValues) => {
    const priorityNum =
      typeof values.priority === "number" ? values.priority : Number(String(values.priority ?? 10).trim());
    try {
      await createRuleMutation.mutateAsync({
        pattern: values.pattern.trim(),
        category: values.category,
        priority: Number.isInteger(priorityNum) ? priorityNum : 10,
        enabled: true,
      });
      reset({
        pattern: "",
        category: values.category,
        priority: 10,
      });
      showToast({
        type: "success",
        message: tr("rule_created_toast", {
          fr: "Règle de catégorisation ajoutée.",
          ar: "تمت إضافة قاعدة التصنيف.",
          en: "Categorization rule added.",
        }),
      });
    } catch (err) {
      showToast({
        type: "error",
        message:
          err instanceof Error && err.message
            ? err.message
            : tr("rule_create_error", {
                fr: "Impossible d'ajouter cette règle.",
                ar: "تعذر إضافة هذه القاعدة.",
                en: "Could not add this rule.",
              }),
      });
    }
  };

  const handleToggle = async (id: string, enabled: boolean) => {
    try {
      await toggleRuleMutation.mutateAsync({ id, enabled });
    } catch {
      showToast({
        type: "error",
        message: tr("rule_toggle_error", {
          fr: "Impossible de modifier cette règle.",
          ar: "تعذر تحديث هذه القاعدة.",
          en: "Could not update this rule.",
        }),
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteRuleMutation.mutateAsync(id);
      showToast({
        type: "success",
        message: tr("rule_deleted_toast", {
          fr: "Règle supprimée.",
          ar: "تم حذف القاعدة.",
          en: "Rule deleted.",
        }),
      });
    } catch {
      showToast({
        type: "error",
        message: tr("rule_delete_error", {
          fr: "Impossible de supprimer cette règle.",
          ar: "تعذر حذف هذه القاعدة.",
          en: "Could not delete this rule.",
        }),
      });
    }
  };

  const patternError = translateValidation(tr, errors.pattern?.message);
  const categoryError = translateValidation(tr, errors.category?.message);
  const priorityError = translateValidation(tr, errors.priority?.message);

  return (
    <Card>
      <CardHeader
        eyebrow={tr("rules_eyebrow", {
          fr: "Automatisation",
          ar: "الأتمتة",
          en: "Automation",
        })}
        title={tr("rules_panel_title", {
          fr: "Règles de catégorisation automatique",
          ar: "قواعد التصنيف التلقائي",
          en: "Auto-categorization rules",
        })}
        description={tr("rules_panel_desc", {
          fr: "Classez automatiquement vos dépenses et relevés importés selon un mot-clé.",
          ar: "صنّف مصاريفك وكشوف حسابك تلقائياً حسب الكلمات المفتاحية.",
          en: "Automatically classify expenses and imported statements by keyword.",
        })}
        icon={Sparkles}
      />

      {/* Add rule form */}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit(onSubmit)(e);
        }}
        className="mt-5 grid gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)]/60 p-4 sm:grid-cols-12 sm:items-end"
      >
        <div className="sm:col-span-5">
          <TextField
            label={tr("rule_pattern_label", {
              fr: "Mot-clé / Motif",
              ar: "الكلمة المفتاحية",
              en: "Keyword / Pattern",
            })}
            placeholder={tr("rule_pattern_placeholder", {
              fr: "Ex: STEG, Carrefour, Bolt...",
              ar: "مثال: STEG، كارفور...",
              en: "e.g. STEG, Carrefour, Bolt...",
            })}
            data-testid="rule-pattern-input"
            error={patternError}
            {...register("pattern")}
          />
        </div>

        <div className="sm:col-span-4">
          <Controller
            name="category"
            control={control}
            render={({ field }) => (
              <Select
                label={tr("rule_category_label", {
                  fr: "Catégorie cible",
                  ar: "الفئة المستهدفة",
                  en: "Target category",
                })}
                ariaLabel={tr("rule_category_label", {
                  fr: "Catégorie cible",
                  ar: "الفئة المستهدفة",
                  en: "Target category",
                })}
                options={categoryOptions}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
          {categoryError && <p className="mt-1.5 text-[12px] text-[var(--negative)]">{categoryError}</p>}
        </div>

        <div className="sm:col-span-2">
          <TextField
            type="number"
            min={1}
            max={999}
            label={tr("rule_priority_label", {
              fr: "Priorité",
              ar: "الأولوية",
              en: "Priority",
            })}
            error={priorityError}
            {...register("priority")}
          />
        </div>

        <div className="sm:col-span-1 sm:flex sm:justify-end">
          <Button
            type="submit"
            size="md"
            data-testid="rule-add-btn"
            loading={isSubmitting || createRuleMutation.isPending}
            className="w-full sm:w-auto"
            aria-label={tr("rule_add_aria", {
              fr: "Ajouter la règle",
              ar: "إضافة القاعدة",
              en: "Add rule",
            })}
          >
            <Plus className="h-4 w-4" aria-hidden />
            <span className="sm:hidden">{t("add")}</span>
          </Button>
        </div>
      </form>

      {/* Rules list */}
      <div className="mt-5">
        {rulesQuery.isPending && !rulesQuery.data ? (
          <div className="space-y-2.5" role="status" aria-label={t("loading")}>
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        ) : rules.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--line-strong)] px-4 py-8 text-center text-xs text-[var(--muted)]">
            {tr("rules_empty", {
              fr: "Aucune règle configurée pour le moment.",
              ar: "لا توجد قواعد مفعلة حالياً.",
              en: "No categorization rules configured yet.",
            })}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)]">
            {rules.map((rule) => {
              const catLabel = resolveCategoryLabel(rule.category, categories, t, language);
              const enabled = rule.enabled !== false;
              return (
                <li
                  key={rule.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-[var(--surface-2)]/40"
                >
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <span className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--text)]">
                      {rule.pattern}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--muted)] rtl:rotate-180" aria-hidden />
                    <Badge variant="accent">{catLabel}</Badge>
                    <Badge variant="outline">P{rule.priority ?? 10}</Badge>
                  </div>

                  <div className="flex items-center gap-3">
                    <Switch
                      checked={enabled}
                      onChange={(next) => void handleToggle(rule.id, next)}
                      label={`${rule.pattern} → ${catLabel}`}
                      disabled={toggleRuleMutation.isPending}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleDelete(rule.id)}
                      disabled={deleteRuleMutation.isPending}
                      aria-label={`${t("delete")} ${rule.pattern}`}
                      className="h-8 w-8 text-[var(--muted)] hover:text-[var(--negative)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}

export default CategorizationRulesPanel;
