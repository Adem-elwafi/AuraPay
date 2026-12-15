import { useMemo, useState } from "react";
import { ArrowRight, Check, Copy, CreditCard, Eye, EyeOff, Gauge, Link2 } from "lucide-react";
import { Link } from "react-router-dom";
import EliteCard from "../components/brand/EliteCard";
import { Alert, Button, Card, CardHeader, PageHeader, Skeleton } from "../components/ui";
import { ProgressBar } from "../components/ui/primitives";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { useCardsQuery, useDashboardAnalyticsQuery, useWalletsQuery } from "../core/query";
import CardControlsPanel from "../features/cards/CardControlsPanel";
import WalletSwitcherPanel from "../features/cards/WalletSwitcherPanel";
import { cn } from "../lib/cn";
import { formatMoney } from "../lib/format";

const LINK_CLASS =
  "flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)]";

export default function CardsPage() {
  const { user, wallet } = useAuth();
  const { t } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode, toggleDiscreetMode, cardFrozen, monthlyBudget } = usePreferences();
  const { showToast } = useToast();

  const cardsQuery = useCardsQuery();
  const walletsQuery = useWalletsQuery();
  const analyticsQuery = useDashboardAnalyticsQuery();

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const cards = useMemo(() => cardsQuery.data ?? [], [cardsQuery.data]);
  const wallets = useMemo(() => walletsQuery.data ?? [], [walletsQuery.data]);

  const primaryCard = useMemo(
    () => cards.find((c) => c.status !== "CANCELLED") ?? cards[0] ?? null,
    [cards]
  );

  const activeCard = useMemo(
    () => (selectedCardId ? cards.find((c) => c.id === selectedCardId) ?? primaryCard : primaryCard),
    [cards, primaryCard, selectedCardId]
  );

  const cardWallet = useMemo(() => {
    if (activeCard?.walletId != null) {
      const matched = wallets.find(
        (w) => String(w.id ?? w.accountNumber) === String(activeCard.walletId)
      );
      if (matched) return matched;
    }
    return wallets.find((w) => w.isPrimary) ?? wallet ?? null;
  }, [activeCard, wallets, wallet]);

  // null = still loading or unavailable
  const spent = analyticsQuery.data?.stats.totalExpenses ?? null;
  const statsFailed = analyticsQuery.isError;

  const account = cardWallet?.accountNumber ?? wallet?.accountNumber ?? "";
  const effectiveCurrency = cardWallet?.currency || currency;
  const effectiveMonthlyLimit = activeCard?.monthlyLimit ?? monthlyBudget;
  const money = (value: number) => (discreetMode ? "••••" : formatMoney(value, effectiveCurrency));
  const usedPct = spent !== null && effectiveMonthlyLimit > 0 ? (spent / effectiveMonthlyLimit) * 100 : 0;

  const copyAccount = async () => {
    const valueToCopy = (activeCard?.maskedPan || account).replace(/\s/g, "");
    if (!valueToCopy) return;
    try {
      await navigator.clipboard.writeText(valueToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      showToast({
        type: "error",
        message: tr("copy_failed", { fr: "Copie impossible.", ar: "تعذر النسخ.", en: "Could not copy." }),
      });
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-5 text-[var(--text)]">
      <PageHeader
        title={t("nav_cards")}
        subtitle={tr("cards_subtitle", {
          fr: "Cartes virtuelles, contrôles serveur et portefeuilles multi-devises",
          ar: "البطاقات الافتراضية والتحكم بالحدود والمحافظ متعددة العملات",
          en: "Virtual cards, server-enforced controls and multi-currency wallets",
        })}
        actions={
          <Button variant="outline" size="sm" to="/budgets" className="rounded-full">
            {tr("nav_budgets", { fr: "Budgets", ar: "الميزانيات", en: "Budgets" })}{" "}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
          </Button>
        }
      />

      {cardsQuery.isError && (
        <Alert
          variant="danger"
          action={
            <Button variant="subtle" size="sm" onClick={() => void cardsQuery.refetch()}>
              {t("retry")}
            </Button>
          }
        >
          {tr("cards_load_error", {
            fr: "Impossible de charger vos cartes.",
            ar: "تعذر تحميل بطاقاتك.",
            en: "Could not load your cards.",
          })}
        </Alert>
      )}

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-12">
        {/* Left Column: Card Carousel + Visual Card + Monthly Limit + Quick Links */}
        <div className="min-w-0 space-y-6 lg:col-span-6">
          <div className="min-w-0 space-y-4">
            {cards.length > 1 && (
              <div
                role="tablist"
                aria-label={tr("cards_selector_label", {
                  fr: "Sélectionner une carte",
                  ar: "اختر بطاقة",
                  en: "Select a card",
                })}
                className="flex flex-wrap gap-2"
              >
                {cards.map((card) => {
                  const selected = card.id === activeCard?.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      data-testid={`card-selector-${card.id}`}
                      onClick={() => setSelectedCardId(card.id)}
                      className={cn(
                        "inline-flex min-w-0 max-w-full items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                          : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--text)]"
                      )}
                    >
                      <CreditCard className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{card.label}</span>
                      <span className="shrink-0 font-mono text-[11px] opacity-75" dir="ltr">
                        ••{card.last4}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {cardsQuery.isPending && !cardsQuery.data ? (
              <Skeleton className="h-52 w-full max-w-[430px] mx-auto lg:mx-0 rounded-2xl" />
            ) : (
              <EliteCard
                balance={cardWallet?.balance ?? wallet?.balance ?? 0}
                walletId={account || "—"}
                maskedPan={activeCard?.maskedPan}
                cardLabel={activeCard?.label}
                currencyOverride={cardWallet?.currency}
                holder={user?.fullName?.trim() || user?.username || "—"}
                expiry={activeCard?.expiry ?? "05/28"}
                status={activeCard?.status}
                freezeOverride={activeCard ? activeCard.status === "FROZEN" : cardFrozen}
                interactive
                className="mx-auto lg:mx-0"
              />
            )}

            <div className="mx-auto grid w-full max-w-[430px] gap-2.5 min-[420px]:grid-cols-2 lg:mx-0">
              <Button
                variant="outline"
                className="min-w-0"
                onClick={() => void copyAccount()}
                disabled={!activeCard?.maskedPan && !account}
              >
                {copied ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : <Copy className="h-4 w-4 shrink-0" aria-hidden />}
                <span className="truncate">
                  {t("copy")} ·{" "}
                  {activeCard?.maskedPan
                    ? tr("cards_card_number", { fr: "N° de carte", ar: "رقم البطاقة", en: "Card no." })
                    : tr("cards_account_number", { fr: "N° de compte", ar: "رقم الحساب", en: "Account no." })}
                </span>
              </Button>
              <Button variant="subtle" className="min-w-0" onClick={toggleDiscreetMode} aria-pressed={discreetMode}>
                {discreetMode ? <Eye className="h-4 w-4 shrink-0" aria-hidden /> : <EyeOff className="h-4 w-4 shrink-0" aria-hidden />}
                <span className="truncate">{discreetMode ? t("nav_show_balances") : t("nav_hide_balances")}</span>
              </Button>
            </div>
          </div>

          <Card>
            <CardHeader
              title={tr("cards_limit_title", {
                fr: "Limite de dépenses mensuelle",
                ar: "حد الإنفاق الشهري",
                en: "Monthly spending limit",
              })}
              icon={Gauge}
            />
            {statsFailed ? (
              <Alert
                variant="danger"
                className="mt-4"
                action={
                  <Button variant="subtle" size="sm" onClick={() => void analyticsQuery.refetch()}>
                    {t("retry")}
                  </Button>
                }
              >
                {tr("cards_stats_error", {
                  fr: "Impossible de charger les dépenses du mois.",
                  ar: "تعذر تحميل مصاريف الشهر.",
                  en: "Could not load this month's spending.",
                })}
              </Alert>
            ) : spent === null ? (
              <Skeleton className="mt-4 h-10 w-full" />
            ) : (
              <div className="mt-4">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="tabular font-semibold">
                    <bdi dir="ltr">{money(spent)}</bdi> / <bdi dir="ltr">{money(effectiveMonthlyLimit)}</bdi>
                  </span>
                  <span className="tabular text-xs text-[var(--muted)]" dir="ltr">
                    {Math.floor(usedPct)} %
                  </span>
                </div>
                <ProgressBar
                  value={usedPct}
                  label={tr("cards_limit_title", {
                    fr: "Limite de dépenses mensuelle",
                    ar: "حد الإنفاق الشهري",
                    en: "Monthly spending limit",
                  })}
                />
                {activeCard && (
                  <p className="mt-2 text-xs text-[var(--muted)]">
                    {tr("card_daily_limit", {
                      fr: "Plafond journalier",
                      ar: "الحد اليومي",
                      en: "Daily limit",
                    })}
                    : <bdi dir="ltr" className="font-semibold text-[var(--text)]">{money(activeCard.dailyLimit)}</bdi>
                  </p>
                )}
                {usedPct >= 100 && <p className="mt-2 text-xs font-semibold text-[var(--negative)]">{t("budget_exceeded")}</p>}
              </div>
            )}
            <Button className="mt-4" variant="subtle" size="sm" to="/settings?tab=general">
              {tr("cards_edit_limit", {
                fr: "Préférences du budget",
                ar: "تفضيلات الميزانية",
                en: "Budget preferences",
              })}
            </Button>
          </Card>

          <Card>
            <CardHeader
              title={tr("cards_quick_links", {
                fr: "Accès rapides",
                ar: "روابط سريعة",
                en: "Quick links",
              })}
              icon={Link2}
            />
            <div className="mt-4 space-y-2">
              {([
                ["/transfers", t("mode_p2p")],
                ["/transactions", t("nav_transactions")],
              ] as const).map(([to, label]) => (
                <Link key={to} to={to} className={LINK_CLASS}>
                  {label}
                  <ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden />
                </Link>
              ))}
            </div>
          </Card>
        </div>

        {/* Right Column: Card Controls Panel + Wallet Switcher Panel */}
        <div className="min-w-0 space-y-6 lg:col-span-6">
          <CardControlsPanel
            card={activeCard}
            isPrimaryCard={Boolean(activeCard && primaryCard && activeCard.id === primaryCard.id)}
            isLoading={cardsQuery.isPending && !cardsQuery.data}
            wallets={wallets}
            onCardCreated={(created) => setSelectedCardId(created.id)}
          />

          <WalletSwitcherPanel />
        </div>
      </div>
    </div>
  );
}
