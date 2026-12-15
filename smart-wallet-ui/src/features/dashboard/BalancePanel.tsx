import { ArrowDownLeft, ArrowUpRight, CreditCard, Settings2, Snowflake } from "lucide-react";
import { Card, CardAction, CardHeader } from "../../components/ui/Card";
import EliteCard from "../../components/brand/EliteCard";
import { ProgressBar, StatusDot } from "../../components/ui/primitives";
import { cn } from "../../lib/cn";
import { formatMoney } from "../../lib/format";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { useTr } from "../../components/useTr";
import type { Wallet } from "../../api/types";

export interface BalancePanelProps {
  wallet: Wallet | null;
  holder: string;
  monthlyLimit?: number;
  monthlySpent?: number;
  onDepositClick?: () => void;
  onWithdrawClick?: () => void;
  onSettingsClick?: () => void;
}

/** Card + its controls side by side (stacks on mobile). */
export default function BalancePanel({
  wallet,
  holder,
  monthlyLimit,
  monthlySpent = 0,
  onDepositClick,
  onWithdrawClick,
  onSettingsClick,
}: BalancePanelProps) {
  const { t } = useLanguage();
  const tr = useTr();
  const { showToast } = useToast();
  const { currency, discreetMode, monthlyBudget, cardFrozen: isFrozen, toggleCardFrozen } = usePreferences();
  const limit = monthlyLimit ?? monthlyBudget;
  const money = (value: number) => (discreetMode ? "••••" : formatMoney(value, currency));
  const balance = wallet?.balance ?? 0;
  const walletId = wallet?.accountNumber
    ? wallet.accountNumber.replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim()
    : "SW-3 6395 5390 7";

  const usedPct = Math.min(100, Math.max(0, (monthlySpent / limit) * 100));

  const toggleFreeze = () => {
    toggleCardFrozen();
    showToast({
      type: "info",
      message: isFrozen
        ? tr("card_unfrozen_toast", { fr: "Carte réactivée.", ar: "تم تفعيل البطاقة.", en: "Card unfrozen." })
        : tr("card_frozen_toast", { fr: "Carte gelée.", ar: "تم تجميد البطاقة.", en: "Card frozen." }),
    });
  };

  const limitTone = usedPct >= 100 ? "negative" : usedPct >= 80 ? "warning" : "accent";
  const remaining = Math.max(0, limit - monthlySpent);

  return (
    <Card variant="hero">
      <CardHeader
        title={t('balance_title')}
        description={t('balance_main')}
        icon={CreditCard}
        action={<CardAction onClick={onSettingsClick}>{t('manage')}</CardAction>}
      />

      <div className="mt-6 grid min-w-0 items-start gap-6 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className={`relative mx-auto w-full max-w-[430px] transition-[opacity,filter] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] md:mx-0 ${isFrozen ? "opacity-70 grayscale-[35%]" : ""}`}>
          <EliteCard
            balance={balance}
            walletId={walletId}
            holder={holder}
            expiry="05/28"
            interactive
          />
        </div>

        <div className="flex h-full min-w-0 flex-col gap-4">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[var(--muted)]">{t('monthly_limit')}</p>
                <p className="mt-1 tabular text-lg font-semibold tracking-tight text-[var(--text)]">{money(remaining)}</p>
                <p className="mt-0.5 text-[12px] text-[var(--muted)]">{t('budget_remaining')}</p>
              </div>
              <p className="tabular shrink-0 text-sm font-semibold text-[var(--text)]">{Math.round(usedPct)} %</p>
            </div>
            <ProgressBar value={usedPct} label={t('monthly_limit_used')} className="mt-3" tone={limitTone} />
            <p className="mt-2.5 text-[12px] text-[var(--muted)]">
              <span className="tabular font-medium text-[var(--text-secondary)]">{money(monthlySpent)}</span> {t('limit_spent_of')}{" "}
              <span className="tabular">{money(limit)}</span>
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-1.5">
            <button
              type="button"
              onClick={onDepositClick}
              className="flex min-w-0 min-h-[44px] flex-col items-center justify-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-1.5 py-2 text-[11px] sm:text-xs font-semibold text-[var(--text)] transition-[background-color,border-color,color] duration-200 hover:bg-[var(--surface-3)] hover:border-[var(--line-strong)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <ArrowDownLeft className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden />
              <span className="min-w-0 truncate">{t('deposit')}</span>
            </button>

            <button
              type="button"
              onClick={onWithdrawClick}
              className="flex min-w-0 min-h-[44px] flex-col items-center justify-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-1.5 py-2 text-[11px] sm:text-xs font-semibold text-[var(--text)] transition-[background-color,border-color,color] duration-200 hover:bg-[var(--surface-3)] hover:border-[var(--line-strong)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden />
              <span className="min-w-0 truncate">{t('withdraw')}</span>
            </button>

            <button
              type="button"
              onClick={toggleFreeze}
              aria-pressed={isFrozen}
              className={cn(
                "flex min-w-0 min-h-[44px] flex-col items-center justify-center gap-1 rounded-md border px-1.5 py-2 text-[11px] sm:text-xs font-semibold transition-[background-color,border-color,color] duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                isFrozen
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                  : "border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-3)] hover:border-[var(--line-strong)]"
              )}
            >
              <Snowflake className={cn("h-4 w-4 shrink-0", isFrozen ? "text-[var(--accent-text)]" : "text-[var(--muted)]")} aria-hidden />
              <span className="min-w-0 truncate">{isFrozen ? t('unfreeze_card') : t('freeze_card')}</span>
            </button>
          </div>

          <div className="mt-auto flex min-w-0 items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
            <StatusDot tone={isFrozen ? "info" : "positive"}>
              {isFrozen ? t('card_frozen') : t('card_active')}
            </StatusDot>
            <button
              type="button"
              onClick={onSettingsClick}
              className="inline-flex min-w-0 items-center gap-1.5 text-[12px] font-semibold text-[var(--accent-text)] hover:text-[var(--text)] cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{tr("manage_cards", { fr: "Gérer les cartes", en: "Manage cards", ar: "إدارة البطاقات" })}</span>
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}

export { BalancePanel };
