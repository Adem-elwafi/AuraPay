import { useState } from "react";
import { Ban, Check, Copy, Eye, EyeOff, Lock, Nfc } from "lucide-react";
import type { CardStatus } from "../../api/types";
import { cn } from "../../lib/cn";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { MoneyValue } from "../ui/primitives";
import { useTr } from "../useTr";

export interface EliteCardProps {
  balance: number;
  walletId: string;
  holder: string;
  expiry: string;
  tier?: string;
  interactive?: boolean;
  className?: string;
  maskedPan?: string;
  status?: CardStatus;
  cardLabel?: string;
  currencyOverride?: string;
  freezeOverride?: boolean;
}

const getDiscreetPlaceholder = (currency: string, isRtl: boolean): string => {
  switch (currency.toUpperCase()) {
    case "TND":
      return isRtl ? "•••• د.ت" : "•••• DT";
    case "EUR":
      return "•••• €";
    case "USD":
      return "•••• $";
    default:
      return `•••• ${currency}`;
  }
};

/**
 * The SmartWallet payment card - shared across visual showcases and dashboard.
 * Colors come from --card-bg / --card-back / --card-ink, so it follows the active theme.
 */
export default function EliteCard({
  balance,
  walletId,
  holder,
  expiry,
  tier = "Platinum Elite",
  interactive = false,
  className,
  maskedPan,
  status,
  cardLabel,
  currencyOverride,
  freezeOverride,
}: EliteCardProps) {
  const { t, isRtl } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode, toggleDiscreetMode, cardFrozen } = usePreferences();
  const [copied, setCopied] = useState(false);

  const effectiveCurrency = currencyOverride?.trim() ? currencyOverride.trim().toUpperCase() : currency;
  const isFrozen = freezeOverride ?? (status !== undefined ? status === "FROZEN" : cardFrozen);
  const isCancelled = status === "CANCELLED";
  const displayNumber = maskedPan?.trim() ? maskedPan : walletId;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(displayNumber.replace(/\s/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked - ignore */
    }
  };

  return (
    <div
      className={cn(
        // Container-query context + bounded proportions (never a giant card on wide containers)
        "relative isolate @container/card w-full max-w-[430px] min-h-[192px] min-[380px]:aspect-[1.586] max-h-[268px] select-none",
        (isFrozen || isCancelled) && "opacity-90 saturate-75",
        isCancelled && "grayscale-[35%]",
        className
      )}
    >
      {/* FinBank rear silhouette: offset matte card peeking behind the front card */}
      <div
        aria-hidden
        className="pointer-events-none absolute end-0 top-0 h-[92%] w-[94%] rounded-xl bg-[var(--card-back)]/45"
      />

      {/* Front flat matte card */}
      <div
        className="absolute bottom-0 end-2 start-0 top-2 flex flex-col overflow-hidden rounded-xl bg-[var(--card-bg)] p-4 text-[var(--card-ink)] @[300px]/card:p-5 @[360px]/card:p-6"
      >
        {/* Concentric corner arc watermark */}
        <svg
          aria-hidden
          viewBox="0 0 200 200"
          fill="none"
          className="pointer-events-none absolute -bottom-14 -end-12 h-52 w-52 opacity-[0.12] rtl:-scale-x-100"
        >
          <circle cx="100" cy="100" r="86" stroke="currentColor" strokeWidth="22" />
          <circle cx="100" cy="100" r="44" stroke="currentColor" strokeWidth="12" />
        </svg>

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-[9px] @[300px]/card:text-[10px] font-semibold uppercase tracking-[0.18em] @[360px]/card:tracking-[0.24em] opacity-75">
                  {t("balance_label")}
                </p>
                {cardLabel && (
                  <span className="max-w-[140px] @[360px]/card:max-w-[160px] truncate rounded-md bg-[var(--card-ink)]/12 px-2 py-0.5 text-[9px] @[360px]/card:text-[10px] font-semibold tracking-wide">
                    {cardLabel}
                  </span>
                )}
              </div>
              <div className="mt-1 max-w-full min-w-0 text-[clamp(1.125rem,6.8cqi,1.95rem)] leading-tight tracking-tight">
                {discreetMode ? (
                  <span dir="ltr" className="tabular block max-w-full truncate whitespace-nowrap font-bold tracking-[-0.025em]">
                    {getDiscreetPlaceholder(effectiveCurrency, isRtl)}
                  </span>
                ) : (
                  <MoneyValue value={balance} currency={effectiveCurrency} className="max-w-full" />
                )}
              </div>
            </div>
            <div className="shrink-0 text-end">
              <p className="text-sm @[300px]/card:text-base @[360px]/card:text-lg font-bold leading-none tracking-tight">Vaultis</p>
              <p className="mt-1 text-[8px] @[300px]/card:text-[9px] font-semibold uppercase tracking-[0.14em] @[360px]/card:tracking-[0.2em] opacity-70">{tier}</p>
              {isFrozen && (
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-[var(--card-ink)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--card-bg)]">
                  <Lock className="h-2.5 w-2.5" aria-hidden />
                  {t("card_frozen")}
                </span>
              )}
              {!isFrozen && isCancelled && (
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-[var(--negative)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                  <Ban className="h-2.5 w-2.5" aria-hidden />
                  {tr("card_cancelled", { fr: "Annulée", ar: "ملغاة", en: "Cancelled" })}
                </span>
              )}
            </div>
          </div>

          {/* Flat EMV chip + contactless */}
          <div className="flex flex-1 items-center gap-2 @[360px]/card:gap-3">
            <div className="relative h-6 w-9 @[300px]/card:h-7 @[300px]/card:w-10 @[360px]/card:h-8 @[360px]/card:w-11 rounded-md bg-[var(--card-ink)]/85">
              <div className="absolute inset-x-1.5 top-1/2 h-px bg-[var(--card-bg)]/40" />
              <div className="absolute inset-y-1.5 start-1/2 w-px bg-[var(--card-bg)]/40" />
              <div className="absolute inset-x-2 inset-y-2 rounded-[3px] border border-[var(--card-bg)]/40" />
            </div>
            <Nfc className="h-4 w-4 @[360px]/card:h-5 @[360px]/card:w-5 opacity-75" aria-hidden />
          </div>

          {/* PAN row */}
          <div className="flex min-w-0 items-center justify-between gap-2">
            <p
              className="tabular min-w-0 truncate whitespace-nowrap font-mono text-[clamp(0.75rem,3.6cqi,0.95rem)] tracking-[0.08em] @[300px]/card:tracking-[0.12em] @[360px]/card:tracking-[0.16em]"
              dir="ltr"
            >
              {displayNumber}
            </p>
            {interactive && (
              <div className="flex shrink-0 items-center gap-1.5">
                <button type="button" onClick={copy} aria-label={t("copy")} className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--card-ink)]/12 text-current transition hover:bg-[var(--card-ink)]/20 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--card-ink)]">
                  {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
                </button>
                <button
                  type="button"
                  onClick={toggleDiscreetMode}
                  aria-label={discreetMode ? t("nav_show_balances") : t("nav_hide_balances")}
                  className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--card-ink)]/12 text-current transition hover:bg-[var(--card-ink)]/20 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--card-ink)]"
                >
                  {discreetMode ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <EyeOff className="h-3.5 w-3.5" aria-hidden />}
                </button>
              </div>
            )}
          </div>

          {/* Holder + expiry row */}
          <div className="mt-1.5 flex min-w-0 items-end justify-between gap-3 @[360px]/card:mt-2">
            <div className="min-w-0">
              <p className="text-[8px] @[300px]/card:text-[9px] font-semibold uppercase tracking-[0.14em] @[360px]/card:tracking-[0.2em] opacity-70">{t("card_holder")}</p>
              <p className="mt-0.5 truncate text-[11px] @[300px]/card:text-[12px] @[360px]/card:text-[13px] font-semibold uppercase">{holder}</p>
            </div>
            <div className="shrink-0 text-end">
              <p className="text-[8px] @[300px]/card:text-[9px] font-semibold uppercase tracking-[0.14em] @[360px]/card:tracking-[0.2em] opacity-70">{t("card_expires")}</p>
              <p className="tabular mt-0.5 text-[11px] @[300px]/card:text-[12px] @[360px]/card:text-[13px] font-semibold">{expiry}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export { EliteCard };
