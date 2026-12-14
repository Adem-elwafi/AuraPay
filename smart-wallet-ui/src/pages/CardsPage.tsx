import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, Copy, Eye, EyeOff, Gauge, Link2, Lock, Snowflake, Unlock } from "lucide-react";
import { Link } from "react-router-dom";
import { Alert, Button, Card, CardHeader, PageHeader, Skeleton } from "../components/ui";
import { ProgressBar } from "../components/ui/primitives";
import EliteCard from "../components/brand/EliteCard";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { cn } from "../lib/cn";
import { formatMoney } from "../lib/format";
import { getDashboardStats } from "../services/analytics.service";

const LINK_CLASS =
  "flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)]";

export default function CardsPage() {
  const { user, wallet } = useAuth();
  const { t } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode, toggleDiscreetMode, cardFrozen, toggleCardFrozen, monthlyBudget } = usePreferences();
  const { showToast } = useToast();

  // null = still loading or unavailable
  const [spent, setSpent] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const stats = await getDashboardStats();
      setSpent(stats.totalExpenses);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void load());
    const onUpdate = () => void load();
    window.addEventListener("vaultis-tx-updated", onUpdate);
    return () => window.removeEventListener("vaultis-tx-updated", onUpdate);
  }, [load]);

  const account = wallet?.accountNumber ?? "";
  const money = (value: number) => (discreetMode ? "••••" : formatMoney(value, currency));
  const usedPct = spent !== null && monthlyBudget > 0 ? (spent / monthlyBudget) * 100 : 0;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(account.replace(/\s/g, ""));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      showToast({ type: "error", message: tr("copy_failed", { fr: "Copie impossible.", ar: "تعذر النسخ.", en: "Could not copy." }) });
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-5 text-[var(--text)]">
      <PageHeader
        title={t("nav_cards")}
        subtitle={tr("cards_subtitle", { fr: "Votre carte, sa sécurité et vos limites", ar: "بطاقتك وأمانها وحدودها", en: "Your card, its security and limits" })}
        actions={
          <Button variant="outline" size="sm" to="/budgets">
            {tr("nav_budgets", { fr: "Budgets", ar: "الميزانيات", en: "Budgets" })} <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
          </Button>
        }
      />

      <div className="grid min-w-0 gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-6">
          <EliteCard
            balance={wallet?.balance ?? 0}
            walletId={account || "—"}
            holder={user?.fullName?.trim() || user?.username || "—"}
            expiry="05/28"
            interactive
          />
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Button variant="outline" onClick={() => void copy()} disabled={!account}>
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {t("copy")} · {tr("cards_account_number", { fr: "N° de compte", ar: "رقم الحساب", en: "Account no." })}
            </Button>
            <Button variant="subtle" onClick={toggleDiscreetMode} aria-pressed={discreetMode}>
              {discreetMode ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />}
              {discreetMode ? t("nav_show_balances") : t("nav_hide_balances")}
            </Button>
          </div>
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-6">
          <Card>
            <CardHeader title={tr("cards_security_title", { fr: "Verrouillage de la carte", ar: "قفل البطاقة", en: "Card lock" })} icon={Snowflake} />
            <p
              role="status"
              className={cn(
                "mt-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
                cardFrozen
                  ? "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              )}
            >
              {cardFrozen ? <Lock className="h-3.5 w-3.5" aria-hidden /> : <Unlock className="h-3.5 w-3.5" aria-hidden />}
              {cardFrozen ? t("card_frozen") : tr("cards_active", { fr: "Carte active", ar: "البطاقة نشطة", en: "Card active" })}
            </p>
            <p className="mt-3 text-xs text-[var(--muted)]">
              {tr("cards_local_lock", {
                fr: "Ce verrou est enregistré sur cet appareil uniquement : il bloque la saisie de dépenses ici, mais ne bloque pas la carte auprès de la banque ni sur vos autres appareils.",
                ar: "هذا القفل محفوظ على هذا الجهاز فقط: يمنع تسجيل المصاريف هنا، لكنه لا يجمد البطاقة لدى البنك ولا على أجهزتك الأخرى.",
                en: "This lock is stored on this device only: it blocks expense entry here, but does not block the card with the bank or on your other devices.",
              })}
            </p>
            <Button className="mt-4" variant={cardFrozen ? "primary" : "outline"} block onClick={toggleCardFrozen}>
              {cardFrozen ? t("unfreeze_card") : t("freeze_card")}
            </Button>
          </Card>

          <Card>
            <CardHeader title={tr("cards_limit_title", { fr: "Limite de dépenses mensuelle", ar: "حد الإنفاق الشهري", en: "Monthly spending limit" })} icon={Gauge} />
            {failed ? (
              <Alert variant="danger" className="mt-4" action={<Button variant="subtle" size="sm" onClick={() => void load()}>{t("retry")}</Button>}>
                {tr("cards_stats_error", { fr: "Impossible de charger les dépenses du mois.", ar: "تعذر تحميل مصاريف الشهر.", en: "Could not load this month's spending." })}
              </Alert>
            ) : spent === null ? (
              <Skeleton className="mt-4 h-10 w-full" />
            ) : (
              <div className="mt-4">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="tabular font-semibold">
                    <bdi dir="ltr">{money(spent)}</bdi> / <bdi dir="ltr">{money(monthlyBudget)}</bdi>
                  </span>
                  <span className="tabular text-xs text-[var(--muted)]" dir="ltr">{Math.floor(usedPct)} %</span>
                </div>
                <ProgressBar value={usedPct} label={tr("cards_limit_title", { fr: "Limite de dépenses mensuelle", ar: "حد الإنفاق الشهري", en: "Monthly spending limit" })} />
                {usedPct >= 100 && <p className="mt-2 text-xs font-semibold text-[var(--negative)]">{t("budget_exceeded")}</p>}
              </div>
            )}
            <Button className="mt-4" variant="subtle" size="sm" to="/settings?tab=general">
              {tr("cards_edit_limit", { fr: "Modifier la limite", ar: "تعديل الحد", en: "Edit limit" })}
            </Button>
          </Card>

          <Card>
            <CardHeader title={tr("cards_quick_links", { fr: "Accès rapides", ar: "روابط سريعة", en: "Quick links" })} icon={Link2} />
            <div className="mt-4 space-y-2">
              {([["/transfers", t("mode_p2p")], ["/transactions", t("nav_transactions")]] as const).map(([to, label]) => (
                <Link key={to} to={to} className={LINK_CLASS}>
                  {label}
                  <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden />
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
