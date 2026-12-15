import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Coins, Globe, Layers, Sparkles, Target, Wallet } from "lucide-react";
import { BottomSheet, Button, TextField } from "../../components/ui";
import { useTr } from "../../components/useTr";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences, type SupportedCurrency } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { resolveCategoryLabel } from "../../core/categories";
import { useCreateDepositMutation } from "../../core/query";
import { cn } from "../../lib/cn";
import type { Language } from "../../lib/i18n";
import { parseLocalizedAmount } from "../../lib/money";

export interface OnboardingWizardProps {
  isOpen: boolean;
  onClose: () => void;
}

const TOTAL_STEPS = 4;
const ONBOARDING_DONE_KEY = "sw_onboarding_done";
const BUDGET_PRESETS = [1000, 2000, 3500, 5000];

const choiceClass = (active: boolean) =>
  cn(
    "flex min-w-0 flex-col items-center justify-center rounded-2xl border p-2.5 sm:p-3.5 text-center transition cursor-pointer",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
    active
      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-2 ring-[var(--accent-20)] font-bold"
      : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--text)]"
  );

export default function OnboardingWizard({ isOpen, onClose }: OnboardingWizardProps) {
  const { language, setLanguage, t, isRtl } = useLanguage();
  const tr = useTr();
  const { currency, setCurrency, categories, toggleCategory, monthlyBudget, setMonthlyBudget } = usePreferences();
  const { refreshUserData } = useAuth();
  const { showToast } = useToast();
  const createDeposit = useCreateDepositMutation();

  const [step, setStep] = useState(1);
  const [openingBalance, setOpeningBalance] = useState("");
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setStep(1);
      setOpeningBalance("");
      setBudgetDraft(String(monthlyBudget));
      setError(null);
      setSubmitting(false);
    }
  }

  const symbol = currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : "$";

  const markDoneAndClose = () => {
    if (typeof window !== "undefined") {
      localStorage.setItem(ONBOARDING_DONE_KEY, "true");
    }
    onClose();
  };

  const handleNext = () => {
    setError(null);
    if (step === 2 && openingBalance.trim() !== "") {
      const parsed = parseLocalizedAmount(openingBalance);
      if (parsed < 0) {
        setError(t("invalid_amount_error"));
        return;
      }
    }
    setStep((prev) => Math.min(TOTAL_STEPS, prev + 1));
  };

  const handleFinish = async () => {
    setError(null);
    const parsedBudget = parseLocalizedAmount(budgetDraft);
    if (!(parsedBudget > 0)) {
      setError(t("invalid_amount_error"));
      return;
    }

    setSubmitting(true);
    try {
      setMonthlyBudget(parsedBudget);

      const openingAmount = openingBalance.trim() ? parseLocalizedAmount(openingBalance) : 0;
      if (openingAmount > 0) {
        await createDeposit.mutateAsync({
          amount: openingAmount,
          description: tr("onboarding_opening_desc", {
            fr: "Solde d'ouverture",
            en: "Opening balance",
            ar: "الرصيد الافتتاحي",
          }),
        });
        await refreshUserData().catch(() => undefined);
      }

      if (typeof window !== "undefined") {
        localStorage.setItem(ONBOARDING_DONE_KEY, "true");
      }
      showToast({
        type: "success",
        message: tr("onboarding_completed_toast", {
          fr: "Configuration initiale terminée.",
          en: "Initial setup completed.",
          ar: "تم إكمال الإعداد الأولي.",
        }),
      });
      onClose();
    } catch {
      setError(
        tr("onboarding_submit_error", {
          fr: "Impossible d'enregistrer le solde initial. Réessayez.",
          en: "Could not save opening balance. Please try again.",
          ar: "تعذر حفظ الرصيد الافتتاحي. يرجى المحاولة مرة أخرى.",
        })
      );
    } finally {
      setSubmitting(false);
    }
  };

  const stepMeta = [
    {
      icon: Globe,
      title: tr("onboarding_step1_title", {
        fr: "Langue et devise",
        en: "Language & currency",
        ar: "اللغة والعملة",
      }),
      subtitle: tr("onboarding_step1_desc", {
        fr: "Personnalisez l'affichage et la devise principale de votre portefeuille.",
        en: "Customize your interface language and primary wallet currency.",
        ar: "خصّص لغة الواجهة والعملة الأساسية لمحفظتك.",
      }),
    },
    {
      icon: Wallet,
      title: tr("onboarding_step2_title", {
        fr: "Solde d'ouverture (optionnel)",
        en: "Opening balance (optional)",
        ar: "الرصيد الافتتاحي (اختياري)",
      }),
      subtitle: tr("onboarding_step2_desc", {
        fr: "Ajoutez votre solde de départ ou passez directement à l'étape suivante.",
        en: "Add a starting balance or skip straight to the next step.",
        ar: "أضف رصيدك الابتدائي أو انتقل مباشرة إلى الخطوة التالية.",
      }),
    },
    {
      icon: Layers,
      title: tr("onboarding_step3_title", {
        fr: "Catégories de dépenses",
        en: "Spending categories",
        ar: "فئات المصاريف",
      }),
      subtitle: tr("onboarding_step3_desc", {
        fr: "Activez les catégories que vous utilisez au quotidien.",
        en: "Toggle the spending categories you want to track.",
        ar: "فعّل فئات المصاريف التي تستخدمها يومياً.",
      }),
    },
    {
      icon: Target,
      title: tr("onboarding_step4_title", {
        fr: "Objectif de budget mensuel",
        en: "Monthly budget goal",
        ar: "هدف الميزانية الشهرية",
      }),
      subtitle: tr("onboarding_step4_desc", {
        fr: "Définissez votre plafond mensuel pour suivre vos dépenses en temps réel.",
        en: "Set your monthly spending cap to track progress in real time.",
        ar: "حدد سقفك الشهري لمتابعة مصاريفك لحظة بلحظة.",
      }),
    },
  ][step - 1];

  const StepIcon = stepMeta.icon;

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={markDoneAndClose}
      size="lg"
      title={tr("onboarding_title", {
        fr: "Bienvenue sur SmartWallet",
        en: "Welcome to SmartWallet",
        ar: "مرحباً بك في SmartWallet",
      })}
      subtitle={tr("onboarding_subtitle", {
        fr: "Configuration rapide en 4 étapes",
        en: "Quick 4-step setup",
        ar: "إعداد سريع في 4 خطوات",
      })}
      headerIcon={<Sparkles className="h-5 w-5" aria-hidden />}
    >
      <div data-testid="onboarding-wizard" className="space-y-5">
        {/* Progress bar & Step indicator */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
              <StepIcon className="h-4 w-4 text-[var(--accent)]" aria-hidden />
              <span>{stepMeta.title}</span>
            </div>
            <span
              data-testid="onboarding-step-indicator"
              className="tabular shrink-0 rounded-full border border-[var(--line)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--accent-text)]"
            >
              {step} / {TOTAL_STEPS}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className={cn(
                  "h-1.5 rounded-full transition-colors duration-200",
                  idx <= step ? "bg-[var(--accent)]" : "bg-[var(--surface-2)]"
                )}
              />
            ))}
          </div>
          <p className="text-xs text-[var(--muted)]">{stepMeta.subtitle}</p>
        </div>

        {/* Step 1: Language & Currency */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                {t("nav_language")}
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    { id: "fr", label: "Français", code: "FR" },
                    { id: "en", label: "English", code: "EN" },
                    { id: "ar", label: "العربية", code: "AR" },
                  ] satisfies { id: Language; label: string; code: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    lang={item.id}
                    aria-pressed={language === item.id}
                    onClick={() => setLanguage(item.id)}
                    className={choiceClass(language === item.id)}
                  >
                    <span className="max-w-full truncate text-xs sm:text-sm font-bold">{item.label}</span>
                    <span className="mt-0.5 text-[11px] uppercase text-[var(--muted)]">{item.code}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                {t("settings_currency_label")}
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      code: "TND",
                      desc: tr("currency_tnd", {
                        fr: "Dinar Tunisien",
                        en: "Tunisian Dinar",
                        ar: "الدينار التونسي",
                      }),
                    },
                    { code: "EUR", desc: "Euro" },
                    {
                      code: "USD",
                      desc: tr("currency_usd", {
                        fr: "Dollar US",
                        en: "US Dollar",
                        ar: "الدولار الأمريكي",
                      }),
                    },
                  ] satisfies { code: SupportedCurrency; desc: string }[]
                ).map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    aria-pressed={currency === item.code}
                    onClick={() => setCurrency(item.code)}
                    className={choiceClass(currency === item.code)}
                  >
                    <span className="text-sm font-bold">{item.code}</span>
                    <span className="mt-0.5 text-[11px] text-[var(--muted)]">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Optional Opening Balance */}
        {step === 2 && (
          <div className="space-y-4">
            <TextField
              id="onboarding-opening-balance"
              label={tr("onboarding_opening_label", {
                fr: `Montant du dépôt initial (${symbol})`,
                en: `Initial deposit amount (${symbol})`,
                ar: `مبلغ الإيداع الأولي (${symbol})`,
              })}
              icon={Coins}
              inputMode="decimal"
              value={openingBalance}
              onChange={(e) => {
                setOpeningBalance(e.target.value);
                setError(null);
              }}
              placeholder="0"
              trailing={<span className="text-xs font-bold text-[var(--muted)]">{symbol}</span>}
              hint={tr("onboarding_opening_hint", {
                fr: "Laissez vide ou 0 pour démarrer sans dépôt initial.",
                en: "Leave blank or 0 to start without an initial deposit.",
                ar: "اتركه فارغاً أو 0 للبدء دون إيداع أولي.",
              })}
              error={error}
            />
          </div>
        )}

        {/* Step 3: Active Spending Categories */}
        {step === 3 && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {categories.map((cat) => {
              const label = resolveCategoryLabel(cat.id, categories, t, language);
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={cat.enabled}
                  onClick={() => toggleCategory(cat.id)}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-start transition cursor-pointer",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                    cat.enabled
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]"
                      : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] opacity-75 hover:opacity-100"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden
                    />
                    <span className="truncate text-xs font-semibold">{label}</span>
                  </span>
                  <span
                    className={cn(
                      "grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                      cat.enabled
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "border-[var(--line-strong)] bg-transparent text-transparent"
                    )}
                    aria-hidden
                  >
                    <Check className="h-3 w-3" />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Step 4: Monthly Budget Goal */}
        {step === 4 && (
          <div className="space-y-4">
            <TextField
              id="onboarding-monthly-budget"
              label={`${t("settings_monthly_budget")} (${symbol})`}
              icon={Target}
              inputMode="decimal"
              value={budgetDraft}
              onChange={(e) => {
                setBudgetDraft(e.target.value);
                setError(null);
              }}
              placeholder="2000"
              trailing={<span className="text-xs font-bold text-[var(--muted)]">{symbol}</span>}
              error={error}
            />

            <div className="flex flex-wrap gap-2">
              {BUDGET_PRESETS.map((preset) => {
                const isSelected = parseLocalizedAmount(budgetDraft) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setBudgetDraft(String(preset));
                      setMonthlyBudget(preset);
                      setError(null);
                    }}
                    className={cn(
                      "rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                      isSelected
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                        : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]"
                    )}
                  >
                    {preset} {symbol}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
          <Button type="button" variant="ghost" size="sm" onClick={markDoneAndClose} disabled={submitting}>
            {tr("onboarding_skip", {
              fr: "Passer",
              en: "Skip",
              ar: "تخطي",
            })}
          </Button>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setError(null);
                  setStep((prev) => Math.max(1, prev - 1));
                }}
                disabled={submitting}
              >
                <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
                {tr("onboarding_back", {
                  fr: "Retour",
                  en: "Back",
                  ar: "رجوع",
                })}
              </Button>
            )}

            {step < TOTAL_STEPS ? (
              <Button
                type="button"
                size="sm"
                data-testid="onboarding-next-btn"
                onClick={handleNext}
              >
                {tr("onboarding_next", {
                  fr: "Suivant",
                  en: "Next",
                  ar: "التالي",
                })}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                data-testid="onboarding-finish-btn"
                loading={submitting}
                onClick={() => void handleFinish()}
              >
                <Check className="h-4 w-4" aria-hidden />
                {tr("onboarding_finish", {
                  fr: "Terminer",
                  en: "Finish",
                  ar: "إنهاء",
                })}
              </Button>
            )}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
