import { useState } from "react";
import { Ban, Check, Copy, Eye, EyeOff, Lock, Nfc } from "lucide-react";
import type { CardStatus } from "../../api/types";
import { formatMoney } from "../../lib/format";
import { cn } from "../../lib/cn";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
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
 * The SmartWallet payment card — shared across visual showcases and dashboard.
 * Colors come from --card-grad / --card-ink, so it follows the active theme.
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
      /* clipboard blocked — ignore */
    }
  };

  return (
    <div
      className={cn(
        "relative isolate min-h-[200px] sm:aspect-[1.586] w-full overflow-hidden rounded-2xl p-4 sm:p-6 md:p-7 select-none transition-all duration-300",
        "shadow-sm border border-white/15",
        (isFrozen || isCancelled) && "opacity-90 saturate-75",
        isCancelled && "grayscale-[35%]",
        className
      )}
      style={{ background: "var(--card-grad)", color: "var(--card-ink)" }}
    >
      {/* sheen + guilloché texture */}
      <div aria-hidden className="absolute -end-16 -top-24 -z-10 h-72 w-72 rounded-full bg-white/25 blur-3xl pointer-events-none" />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[repeating-linear-gradient(115deg,transparent_0_14px,rgba(255,255,255,0.05)_14px_15px)] pointer-events-none"
      />

      <div className="flex h-full flex-col justify-between gap-3.5 sm:gap-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] sm:tracking-[0.28em] opacity-75">
                {t("balance_label")}
              </p>
              {cardLabel && (
                <span className="max-w-[160px] truncate rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold tracking-wide ring-1 ring-white/20">
                  {cardLabel}
                </span>
              )}
            </div>
            <p
              className="tabular whitespace-nowrap mt-1 text-[clamp(1.25rem,5.8vw,2.25rem)] font-bold leading-tight tracking-tight"
              dir="ltr"
            >
              {discreetMode
                ? getDiscreetPlaceholder(effectiveCurrency, isRtl)
                : formatMoney(balance, effectiveCurrency)}
            </p>
          </div>
          <div className="shrink-0 text-end">
            <p className="font-display text-lg italic leading-none sm:text-2xl">Vaultis</p>
            <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.18em] sm:tracking-[0.22em] opacity-70">{tier}</p>
            {isFrozen && (
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200 ring-1 ring-white/20">
                <Lock className="h-2.5 w-2.5" aria-hidden />
                {t("card_frozen")}
              </span>
            )}
            {!isFrozen && isCancelled && (
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-rose-950/70 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-rose-200 ring-1 ring-rose-300/30">
                <Ban className="h-2.5 w-2.5" aria-hidden />
                {tr("card_cancelled", { fr: "Annulée", ar: "ملغاة", en: "Cancelled" })}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p
            className="tabular whitespace-nowrap truncate font-mono text-[13px] tracking-[0.12em] sm:text-base sm:tracking-[0.18em]"
            dir="ltr"
          >
            {displayNumber}
          </p>
          {interactive && (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={copy}
                aria-label={t("copy")}
                className="grid h-7 w-7 place-items-center rounded-lg bg-black/15 transition hover:bg-black/25 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
              </button>
              <button
                type="button"
                onClick={toggleDiscreetMode}
                aria-label={discreetMode ? t("nav_show_balances") : t("nav_hide_balances")}
                className="grid h-7 w-7 place-items-center rounded-lg bg-black/15 transition hover:bg-black/25 cursor-pointer"
              >
                {discreetMode ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <EyeOff className="h-3.5 w-3.5" aria-hidden />}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 gap-5 sm:gap-8">
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] sm:tracking-[0.24em] opacity-70">{t("card_holder")}</p>
              <p className="mt-0.5 truncate text-[12px] sm:text-[13px] font-semibold uppercase">{holder}</p>
            </div>
            <div className="shrink-0">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] sm:tracking-[0.24em] opacity-70">{t("card_expires")}</p>
              <p className="tabular mt-0.5 text-[12px] sm:text-[13px] font-semibold">{expiry}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Nfc className="h-4 w-4 sm:h-5 sm:w-5 opacity-70" aria-hidden />
            {/* chip */}
            <div className="relative h-7 w-10 sm:h-9 sm:w-12 rounded-lg bg-[linear-gradient(135deg,#f8fafc,#cbd5e1_45%,#94a3b8)] ring-1 ring-black/10">
              <div className="absolute inset-x-1.5 sm:inset-x-2 top-1/2 h-px bg-black/20" />
              <div className="absolute inset-y-1 sm:inset-y-1.5 start-1/2 w-px bg-black/20" />
              <div className="absolute inset-y-2 sm:inset-y-2.5 inset-x-1.5 sm:inset-x-2 rounded-sm border border-black/15" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export { EliteCard };
