import { useState } from "react";
import { Coins, Globe, Eye, EyeOff, RotateCcw } from "lucide-react";
import { Card, CardHeader } from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences, type SupportedCurrency } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { formatMoney } from "../../lib/format";
import { parseLocalizedAmount } from "../../lib/money";
import { cn } from "../../lib/cn";

const LABEL_CLASS = "text-xs font-bold uppercase tracking-wider text-[var(--muted)] block mb-1.5";

const choiceClass = (active: boolean) =>
  cn(
    "flex min-w-0 flex-col items-center justify-center p-2 sm:p-3 rounded-2xl border text-center transition cursor-pointer",
    active
      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] ring-2 ring-[var(--accent-20)] font-bold"
      : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--text)]"
  );

export function Switch({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out",
        checked ? "bg-[var(--accent)]" : "bg-[var(--line-strong)]"
      )}
    >
      <span
        className={cn(
          "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[var(--surface)] transition duration-200 ease-in-out",
          checked ? "ltr:translate-x-5 rtl:-translate-x-5" : "translate-x-0"
        )}
      />
    </button>
  );
}

export default function GeneralSettingsTab() {
  const { t, language, setLanguage, isRtl } = useLanguage();
  const tr = useTr();
  const {
    currency,
    monthlyBudget,
    alertThreshold,
    discreetMode,
    setCurrency,
    setMonthlyBudget,
    setAlertThreshold,
    toggleDiscreetMode,
  } = usePreferences();
  const { showToast } = useToast();
  const symbol = currency === "TND" ? (isRtl ? "د.ت" : "DT") : currency === "EUR" ? "€" : "$";

  // The budget is typed as a draft and committed on save
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));
  const [prevBudget, setPrevBudget] = useState(monthlyBudget);
  if (monthlyBudget !== prevBudget) {
    setPrevBudget(monthlyBudget);
    setBudgetDraft(String(monthlyBudget));
  }
  const draftValue = parseLocalizedAmount(budgetDraft);

  const handleSaveBudget = () => {
    if (!(draftValue > 0)) {
      showToast({ type: "error", message: t("invalid_amount_error") });
      return;
    }
    setMonthlyBudget(draftValue);
    showToast({ type: "success", message: t("settings_saved") });
  };

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {/* Currency & Budget */}
      <Card className="flex min-w-0 flex-col justify-between">
        <div>
          <CardHeader title={t("settings_budget_section")} icon={Coins} />
          <div className="mt-5 space-y-4">
            <div>
              <span className={LABEL_CLASS}>{t("settings_currency_label")}</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { code: "TND", desc: tr("currency_tnd", { fr: "Dinar Tunisien (3 décimales)", ar: "الدينار التونسي (3 أرقام عشرية)", en: "Tunisian Dinar (3 decimals)" }) },
                    { code: "EUR", desc: "Euro" },
                    { code: "USD", desc: tr("currency_usd", { fr: "Dollar US", ar: "الدولار الأمريكي", en: "US Dollar" }) },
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
                    <span className="text-[10px] mt-0.5 text-[var(--muted)]">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="settings-budget" className={LABEL_CLASS}>
                {t("settings_monthly_budget")} ({symbol})
              </label>
              <div className="relative">
                <input
                  id="settings-budget"
                  inputMode="decimal"
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] ps-4 pe-16 py-2.5 text-sm font-semibold text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                  placeholder="2000"
                />
                <span className="absolute end-4 top-2.5 text-xs font-bold text-[var(--muted)]">{symbol}</span>
              </div>
              <p className="text-[11px] text-[var(--subtle)] mt-1">
                {tr("settings_budget_hint", {
                  fr: "Ce montant définit la jauge de suivi des dépenses sur le tableau de bord.",
                  ar: "يحدد هذا المبلغ مؤشر متابعة المصاريف في لوحة التحكم.",
                  en: "This amount drives the spending gauge on the dashboard.",
                })}
              </p>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label htmlFor="settings-threshold" className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  {t("settings_alert_threshold")}
                </label>
                <span className="text-xs font-extrabold text-[var(--accent)]">
                  {alertThreshold}% ({formatMoney((monthlyBudget * alertThreshold) / 100, currency)})
                </span>
              </div>
              <input
                id="settings-threshold"
                type="range"
                min="50"
                max="100"
                step="5"
                value={alertThreshold}
                onChange={(e) => setAlertThreshold(parseInt(e.target.value, 10))}
                className="w-full accent-[var(--accent)] h-2 rounded-lg bg-[var(--surface-2)] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[var(--subtle)] mt-1">
                <span>50%</span>
                <span>100%</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[var(--line)] flex justify-end">
          <Button size="sm" onClick={handleSaveBudget}>
            {t("save")}
          </Button>
        </div>
      </Card>

      {/* Language & Display */}
      <Card className="min-w-0">
        <CardHeader
          title={tr("settings_display_title", { fr: "Langue & Affichage", ar: "اللغة والعرض", en: "Language & Display" })}
          description={tr("settings_display_hint", { fr: "Interface et accessibilité", ar: "الواجهة وإمكانية الوصول", en: "Interface & Accessibility" })}
          icon={Globe}
        />
        <div className="mt-5 space-y-4">
          <div>
            <span className={LABEL_CLASS}>{t("nav_language")}</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "fr", label: "Français" },
                  { id: "ar", label: "العربية" },
                  { id: "en", label: "English" },
                ] as const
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
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex items-center justify-between gap-2">
            <div className="min-w-0 space-y-0.5 pe-2">
              <div className="flex items-center gap-2">
                {discreetMode ? (
                  <EyeOff className="h-4 w-4 text-[var(--accent)]" />
                ) : (
                  <Eye className="h-4 w-4 text-[var(--muted)]" />
                )}
                <span className="text-sm font-bold text-[var(--text)]">{t("nav_discreet_mode")}</span>
              </div>
              <p className="text-xs text-[var(--muted)]">
                {tr("settings_discreet_hint", {
                  fr: "Masque les montants (••••) pour préserver votre vie privée en public.",
                  ar: "يخفي المبالغ (••••) للحفاظ على خصوصيتك في الأماكن العامة.",
                  en: "Hides amounts (••••) to protect your privacy in public.",
                })}
              </p>
            </div>
            <Switch checked={discreetMode} onToggle={toggleDiscreetMode} label={t("nav_discreet_mode")} />
          </div>

          <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs text-[var(--muted)]">
              {tr("settings_onboarding_hint", {
                fr: "Reconfigurez la langue, la devise et le budget initial.",
                ar: "أعد ضبط اللغة والعملة والميزانية الأولية.",
                en: "Reconfigure language, currency and initial budget.",
              })}
            </span>
            <Button
              variant="outline"
              size="sm"
              to="/dashboard?onboarding=1"
              data-testid="replay-onboarding-btn"
            >
              <RotateCcw className="h-4 w-4" aria-hidden />
              {tr("settings_replay_onboarding", {
                fr: "Relancer l'assistant de démarrage",
                ar: "إعادة تشغيل معالج الإعداد",
                en: "Replay setup wizard",
              })}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
