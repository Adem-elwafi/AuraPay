import { useMemo, useState, type FormEvent } from "react";
import { Check, Copy, FileText, QrCode, ScanLine, Send, Sparkles } from "lucide-react";
import { Alert, Button, Card, CardHeader, EmptyState, TextField } from "../../components/ui";
import { Badge } from "../../components/ui/primitives";
import { useTr } from "../../components/useTr";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { formatMoney } from "../../lib/format";
import { getCurrencyDecimals, parseLocalizedAmount } from "../../lib/money";
import {
  buildQrSvgMatrix,
  decodeQrPaymentUri,
  encodeQrPaymentUri,
  type QrPaymentPayload,
} from "../../lib/qrPayload";

export interface QrPayPanelProps {
  accountNumber?: string;
  accountName?: string;
  currency?: string;
  onUseQrPayload?: (payload: QrPaymentPayload) => void;
}

export default function QrPayPanel({
  accountNumber: propAccountNumber,
  accountName: propAccountName,
  currency: propCurrency,
  onUseQrPayload,
}: QrPayPanelProps) {
  const { wallet, user } = useAuth();
  const { t, isRtl } = useLanguage();
  const tr = useTr();
  const { currency: prefCurrency } = usePreferences();
  const { showToast } = useToast();

  const effectiveAccount = (propAccountNumber ?? wallet?.accountNumber ?? "").trim();
  const effectiveName = (propAccountName ?? user?.fullName?.trim() ?? user?.username ?? "").trim();
  const effectiveCurrency = (propCurrency ?? wallet?.currency ?? prefCurrency ?? "TND").toUpperCase();
  const decimals = getCurrencyDecimals(effectiveCurrency);
  const symbol = effectiveCurrency === "TND" ? (isRtl ? "د.ت" : "DT") : effectiveCurrency === "EUR" ? "€" : "$";

  const [amountInput, setAmountInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [copiedUri, setCopiedUri] = useState(false);

  const [decodeInput, setDecodeInput] = useState("");
  const [decoded, setDecoded] = useState<QrPaymentPayload | null>(null);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const parsedAmount = useMemo(() => {
    if (!amountInput.trim()) return undefined;
    const val = parseLocalizedAmount(amountInput);
    return Number.isFinite(val) && val > 0 ? val : undefined;
  }, [amountInput]);

  const qrUri = useMemo(() => {
    if (!effectiveAccount) return "";
    return encodeQrPaymentUri({
      accountNumber: effectiveAccount,
      name: effectiveName || undefined,
      amount: parsedAmount,
      note: noteInput.trim() || undefined,
      currency: effectiveCurrency,
    });
  }, [effectiveAccount, effectiveName, parsedAmount, noteInput, effectiveCurrency]);

  const qrSvg = useMemo(() => {
    if (!qrUri) return null;
    const matrix = buildQrSvgMatrix(qrUri);
    const size = matrix.length;
    const parts: string[] = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (matrix[r][c]) {
          parts.push(`M${c + 1},${r + 1}h1v1h-1z`);
        }
      }
    }
    return { size, viewBox: `0 0 ${size + 2} ${size + 2}`, pathD: parts.join("") };
  }, [qrUri]);

  const handleCopyUri = async () => {
    if (!qrUri) return;
    try {
      await navigator.clipboard.writeText(qrUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1600);
      showToast({
        type: "success",
        message: tr("qr_uri_copied", {
          fr: "Lien QR copié dans le presse-papiers.",
          ar: "تم نسخ رابط الدفع QR.",
          en: "QR payment URI copied.",
        }),
      });
    } catch {
      showToast({
        type: "error",
        message: tr("copy_failed", {
          fr: "Copie impossible.",
          ar: "تعذر النسخ.",
          en: "Could not copy.",
        }),
      });
    }
  };

  const handleDecode = (e: FormEvent) => {
    e.preventDefault();
    setDecodeError(null);
    const result = decodeQrPaymentUri(decodeInput);
    if (!result) {
      setDecoded(null);
      setDecodeError(
        tr("qr_decode_invalid", {
          fr: "Payload QR invalide. Saisissez un lien vaultis://pay?..., un JSON ou un numéro SW-...",
          ar: "رمز QR غير صالح. أدخل رابط vaultis://pay?... أو JSON أو رقم حساب SW-...",
          en: "Invalid QR payload. Enter a vaultis://pay?... URI, JSON object, or SW-... account.",
        })
      );
      return;
    }
    setDecoded(result);
  };

  const qrAriaLabel = tr("qr_svg_aria", {
    fr: `Code QR de paiement pour ${effectiveName || effectiveAccount}`,
    ar: `رمز QR للدفع إلى ${effectiveName || effectiveAccount}`,
    en: `Payment QR code for ${effectiveName || effectiveAccount}`,
  });

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-12">
      {/* Receive QR */}
      <Card className="min-w-0 lg:col-span-6">
        <CardHeader
          icon={QrCode}
          title={tr("qr_receive_title", {
            fr: "Recevoir via QR",
            ar: "الاستلام عبر رمز QR",
            en: "Receive via QR",
          })}
          description={tr("qr_receive_desc", {
            fr: "Générez un code QR instantané avec montant et libellé optionnels.",
            ar: "أنشئ رمز QR فوري مع إمكانية تحديد المبلغ والملاحظة.",
            en: "Generate an instant QR code with an optional amount and note.",
          })}
        />

        {!effectiveAccount || !qrSvg ? (
          <EmptyState
            className="mt-4"
            icon={QrCode}
            title={tr("qr_no_wallet", {
              fr: "Compte indisponible",
              ar: "الحساب غير متاح",
              en: "Account unavailable",
            })}
            description={tr("qr_no_wallet_desc", {
              fr: "Connectez un portefeuille actif pour générer votre QR de réception.",
              ar: "فعّل محفظة نشطة لإنشاء رمز QR الخاص بك.",
              en: "Activate a wallet to generate your receive QR code.",
            })}
          />
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-5 shadow-none">
              {/* Always white background + pure black modules for WCAG contrast and reliable camera scanning */}
              <div className="rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] p-4 shadow-none">
                <svg
                  role="img"
                  aria-label={qrAriaLabel}
                  viewBox={qrSvg.viewBox}
                  shapeRendering="crispEdges"
                  className="h-44 w-44 sm:h-52 sm:w-52"
                >
                  <rect width={qrSvg.size + 2} height={qrSvg.size + 2} fill="var(--surface)" />
                  <path d={qrSvg.pathD} fill="var(--text)" />
                </svg>
              </div>

              <div className="mt-3 text-center">
                {effectiveName && (
                  <p className="text-sm font-semibold text-[var(--text)]" dir="auto">
                    {effectiveName}
                  </p>
                )}
                <p className="tabular font-mono text-xs text-[var(--muted)]">
                  <bdi dir="ltr">{effectiveAccount}</bdi>
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label={tr("qr_amount_optional", {
                  fr: `Montant optionnel (${symbol})`,
                  ar: `المبلغ اختياري (${symbol})`,
                  en: `Optional amount (${symbol})`,
                })}
                inputMode="decimal"
                placeholder={decimals === 3 ? "0.000" : "0.00"}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value.replace(/[^\d٠-٩۰-۹٫٬.,\s]/g, ""))}
              />

              <TextField
                label={tr("qr_note_optional", {
                  fr: "Note / Motif",
                  ar: "ملاحظة / السبب",
                  en: "Note / Reference",
                })}
                icon={FileText}
                placeholder={tr("qr_note_placeholder", {
                  fr: "Ex. Café, Dîner...",
                  ar: "مثال: قهوة، عشاء...",
                  en: "e.g. Coffee, Dinner...",
                })}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                maxLength={140}
              />
            </div>

            <div className="flex flex-col gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3 sm:flex-row sm:items-center sm:justify-between">
              <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-[var(--muted)]" dir="ltr">
                {qrUri}
              </code>
              <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyUri()}>
                {copiedUri ? <Check className="h-4 w-4 text-[var(--positive)]" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copiedUri ? t("copied") : tr("qr_copy_uri", { fr: "Copier le lien", ar: "نسخ الرابط", en: "Copy URI" })}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Decode / Scan QR Payload */}
      <Card className="min-w-0 lg:col-span-6">
        <CardHeader
          icon={ScanLine}
          title={tr("qr_scan_title", {
            fr: "Scanner / Décoder un QR",
            ar: "مسح / فك تشفير QR",
            en: "Scan / Decode QR Payload",
          })}
          description={tr("qr_scan_desc", {
            fr: "Collez un lien vaultis://pay?..., un objet JSON ou un identifiant SW-...",
            ar: "الصق رابط vaultis://pay?... أو كائن JSON أو رقم SW-...",
            en: "Paste a vaultis://pay?... URI, JSON payload, or SW-... account ID.",
          })}
        />

        <form onSubmit={handleDecode} className="mt-5 space-y-3" noValidate>
          <TextField
            data-testid="qr-decode-input"
            label={tr("qr_payload_label", {
              fr: "Contenu du QR",
              ar: "محتوى رمز QR",
              en: "QR payload",
            })}
            icon={ScanLine}
            dir="ltr"
            placeholder="vaultis://pay?account=SW-8821904412&amount=25"
            value={decodeInput}
            onChange={(e) => {
              setDecodeInput(e.target.value);
              if (decodeError) setDecodeError(null);
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" data-testid="qr-decode-btn">
              <Sparkles className="h-4 w-4" aria-hidden />
              {tr("qr_decode_btn", {
                fr: "Décoder le QR",
                ar: "فك التشفير",
                en: "Decode QR",
              })}
            </Button>
            {qrUri && (
              <Button
                type="button"
                variant="subtle"
                size="sm"
                onClick={() => {
                  setDecodeInput(qrUri);
                  setDecodeError(null);
                }}
              >
                {tr("qr_use_mine_test", {
                  fr: "Tester avec mon QR",
                  ar: "اختبار برمزي",
                  en: "Fill my QR",
                })}
              </Button>
            )}
          </div>
        </form>

        {decodeError && (
          <Alert variant="danger" className="mt-4">
            {decodeError}
          </Alert>
        )}

        {decoded ? (
          <div
            data-testid="qr-decoded-card"
            className="mt-5 space-y-3 rounded-2xl border border-[var(--accent-25)] bg-[var(--accent-soft)] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 text-start">
                <p className="text-xs font-medium text-[var(--accent-text)]">
                  {tr("qr_decoded_ready", {
                    fr: "QR vérifié et prêt pour le paiement",
                    ar: "تم التحقق من الرمز وهو جاهز للدفع",
                    en: "Verified QR payload ready to pay",
                  })}
                </p>
                <p className="mt-0.5 truncate text-base font-bold text-[var(--text)]" dir="auto">
                  {decoded.name || decoded.accountNumber}
                </p>
                <p className="tabular font-mono text-xs text-[var(--muted)]">
                  <bdi dir="ltr">{decoded.accountNumber}</bdi>
                </p>
              </div>
              {decoded.currency && <Badge variant="accent">{decoded.currency}</Badge>}
            </div>

            {(decoded.amount !== undefined || decoded.note) && (
              <div className="grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-xs sm:grid-cols-2">
                {decoded.amount !== undefined && (
                  <div>
                    <span className="text-[var(--muted)]">
                      {tr("qr_parsed_amount", { fr: "Montant", ar: "المبلغ", en: "Amount" })}:{" "}
                    </span>
                    <span className="tabular font-semibold text-[var(--text)]">
                      <bdi dir="ltr">{formatMoney(decoded.amount, decoded.currency || effectiveCurrency)}</bdi>
                    </span>
                  </div>
                )}
                {decoded.note && (
                  <div className="min-w-0">
                    <span className="text-[var(--muted)]">
                      {tr("qr_parsed_note", { fr: "Note", ar: "الملاحظة", en: "Note" })}:{" "}
                    </span>
                    <span className="font-medium text-[var(--text)]" dir="auto">
                      {decoded.note}
                    </span>
                  </div>
                )}
              </div>
            )}

            {onUseQrPayload && (
              <Button type="button" block onClick={() => onUseQrPayload(decoded)}>
                <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
                {tr("qr_send_with_this", {
                  fr: "Envoyer avec ce QR",
                  ar: "الدفع باستخدام هذا الرمز",
                  en: "Send with this QR",
                })}
              </Button>
            )}
          </div>
        ) : (
          !decodeError && (
            <EmptyState
              className="mt-5"
              icon={ScanLine}
              title={tr("qr_waiting_title", {
                fr: "En attente d'un code QR",
                ar: "في انتظار رمز QR",
                en: "Waiting for a QR payload",
              })}
              description={tr("qr_waiting_desc", {
                fr: "Les détails du destinataire, le montant et la note apparaîtront ici après décodage.",
                ar: "ستظهر تفاصيل المستلم والمبلغ والملاحظة هنا بعد فك التشفير.",
                en: "Recipient details, amount, and note will appear here once decoded.",
              })}
            />
          )
        )}
      </Card>
    </div>
  );
}
