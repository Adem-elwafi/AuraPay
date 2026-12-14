import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import axios from "axios";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  HandCoins,
  QrCode,
  Search,
  Send,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getApiErrorMessage } from "../api/axiosConfig";
import type { Beneficiary, RecipientLookupResult, TransactionResponse } from "../api/types";
import {
  Alert,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Skeleton,
  Tabs,
  TextField,
} from "../components/ui";
import { TransactionUndoToast } from "../components/ui/TransactionUndoToast";
import { Avatar, Badge } from "../components/ui/primitives";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { extractQuickContacts, type QuickContact } from "../core/categories";
import {
  useBeneficiariesQuery,
  useCreateBeneficiaryMutation,
  useMoneyRequestsQuery,
  useTransactionHistoryQuery,
  useUndoTransactionMutation,
} from "../core/query";
import { getRepository } from "../core/repository";
import { QuickTransfer, RecentActivity } from "../features/dashboard";
import BeneficiaryDirectoryPanel from "../features/transfers/BeneficiaryDirectoryPanel";
import MoneyRequestsPanel from "../features/transfers/MoneyRequestsPanel";
import QrPayPanel from "../features/transfers/QrPayPanel";
import { formatMoney } from "../lib/format";
import type { QrPaymentPayload } from "../lib/qrPayload";

type TransfersTab = "send" | "beneficiaries" | "qr" | "requests";

const normalizeAcc = (v?: string | null) => (v ?? "").replace(/\s+/g, "").toUpperCase();

export default function TransfersPage() {
  const { user, wallet, logout, refreshUserData } = useAuth();
  const { t } = useLanguage();
  const tr = useTr();
  const { currency } = usePreferences();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const historyQuery = useTransactionHistoryQuery();
  const beneficiariesQuery = useBeneficiariesQuery();
  const moneyRequestsQuery = useMoneyRequestsQuery();
  const undoMutation = useUndoTransactionMutation();
  const createBeneficiaryMutation = useCreateBeneficiaryMutation();

  const [activeTab, setActiveTab] = useState<TransfersTab>("send");
  const [undoable, setUndoable] = useState<TransactionResponse | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // Recipient lookup & quick-fill state
  const [lookupInput, setLookupInput] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<RecipientLookupResult | null>(null);
  const [lookupNotFound, setLookupNotFound] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [qrContextHint, setQrContextHint] = useState<QrPaymentPayload | null>(null);

  const transactions = useMemo(
    () => (Array.isArray(historyQuery.data) ? historyQuery.data : []),
    [historyQuery.data]
  );
  const beneficiaries = useMemo(
    () => (Array.isArray(beneficiariesQuery.data) ? beneficiariesQuery.data : []),
    [beneficiariesQuery.data]
  );
  const moneyRequests = useMemo(
    () => (Array.isArray(moneyRequestsQuery.data) ? moneyRequestsQuery.data : []),
    [moneyRequestsQuery.data]
  );
  const pendingRequestsCount = useMemo(
    () => moneyRequests.filter((r) => r.status === "PENDING").length,
    [moneyRequests]
  );

  const isUnauthorized =
    axios.isAxiosError(historyQuery.error) &&
    historyQuery.error.response?.status === 401 &&
    localStorage.getItem("token") !== "sw-demo-session";
  const loading = historyQuery.isPending;
  const failed = historyQuery.isError && !isUnauthorized;

  useEffect(() => {
    if (isUnauthorized) logout();
  }, [isUnauthorized, logout]);

  const recentContacts = useMemo(
    () => extractQuickContacts(transactions, wallet?.accountNumber),
    [transactions, wallet?.accountNumber]
  );

  // Merge lookupResult (at index 0) + saved beneficiaries + recent transfer contacts
  const mergedContacts = useMemo<QuickContact[]>(() => {
    const list: QuickContact[] = [];
    const seen = new Set<string>();

    const pushUnique = (contact: QuickContact) => {
      const norm = normalizeAcc(contact.walletId);
      if (!norm || seen.has(norm)) return;
      seen.add(norm);
      list.push(contact);
    };

    if (lookupResult) {
      pushUnique({
        id: "lookup",
        name: lookupResult.displayName,
        walletId: lookupResult.accountNumber,
      });
    }

    for (const b of beneficiaries) {
      pushUnique({
        id: `ben-${b.id}`,
        name: b.name,
        walletId: b.accountNumber,
      });
    }

    for (const c of recentContacts) {
      pushUnique(c);
    }

    return list;
  }, [lookupResult, beneficiaries, recentContacts]);

  // A P2P transfer is the only operation that carries both account numbers
  const transfers = useMemo(
    () => transactions.filter((tx) => tx.senderAccountNumber && tx.recipientAccountNumber),
    [transactions]
  );

  const onTransferSuccess = (tx?: TransactionResponse) => {
    void refreshUserData().catch(() => undefined);
    // Offline-queued entries have negative ids and cannot be undone on the server
    if (tx?.id && !(typeof tx.id === "number" && tx.id < 0)) setUndoable(tx);
  };

  const undo = useCallback(
    async (tx: TransactionResponse) => {
      await undoMutation.mutateAsync(tx.id);
      await refreshUserData().catch(() => undefined);
      showToast({
        type: "success",
        message: tr("undo_success", {
          fr: "Opération annulée.",
          ar: "تم إلغاء العملية.",
          en: "Transaction undone.",
        }),
      });
    },
    [undoMutation, refreshUserData, showToast, tr]
  );

  const dismissUndo = useCallback(() => setUndoable(null), []);

  const copy = useCallback(
    async (account: string, notify = false) => {
      try {
        await navigator.clipboard.writeText(account.replace(/\s/g, ""));
        setCopied(account);
        window.setTimeout(() => setCopied((prev) => (prev === account ? null : prev)), 1600);
        if (notify) {
          showToast({
            type: "success",
            message: tr("transfers_account_copied", {
              fr: "Compte copié. Sélectionnez la pastille contact ci-dessous.",
              ar: "تم نسخ رقم الحساب. اختر جهة الاتصال أدناه.",
              en: "Account copied. Tap the contact chip below to fill it.",
            }),
          });
        }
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
    },
    [showToast, tr]
  );

  const handleLookupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const query = lookupInput.trim();
    if (!query) return;

    setLookupLoading(true);
    setLookupError(null);
    setLookupNotFound(false);
    setQrContextHint(null);

    try {
      const result = await getRepository().beneficiaries.lookupRecipient(query);
      setLookupResult(result);
      if (!result) {
        setLookupNotFound(true);
      }
    } catch (err) {
      setLookupResult(null);
      setLookupError(
        getApiErrorMessage(
          err,
          tr("lookup_error", {
            fr: "Impossible d'effectuer la recherche.",
            ar: "تعذر إجراء البحث.",
            en: "Could not look up recipient.",
          })
        )
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const isLookupAlreadyBeneficiary = useMemo(() => {
    if (!lookupResult) return false;
    const target = normalizeAcc(lookupResult.accountNumber);
    return beneficiaries.some((b) => normalizeAcc(b.accountNumber) === target);
  }, [lookupResult, beneficiaries]);

  const handleSaveLookupAsBeneficiary = async () => {
    if (!lookupResult || isLookupAlreadyBeneficiary) return;
    try {
      await createBeneficiaryMutation.mutateAsync({
        name: lookupResult.displayName,
        accountNumber: lookupResult.accountNumber,
        handle: lookupResult.handle || undefined,
        email: lookupResult.email || undefined,
        phone: lookupResult.phone || undefined,
        bankLabel: "Vaultis",
      });
      showToast({
        type: "success",
        message: tr("lookup_saved_ben", {
          fr: `${lookupResult.displayName} ajouté aux bénéficiaires.`,
          ar: `تمت إضافة ${lookupResult.displayName} إلى المستفيدين.`,
          en: `Saved ${lookupResult.displayName} as a beneficiary.`,
        }),
      });
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("ben_create_error", {
            fr: "Impossible d'ajouter ce bénéficiaire.",
            ar: "تعذر إضافة هذا المستفيد.",
            en: "Could not add beneficiary.",
          })
        ),
      });
    }
  };

  const handlePayBeneficiary = (beneficiary: Beneficiary) => {
    setLookupResult({
      accountNumber: beneficiary.accountNumber,
      displayName: beneficiary.name,
      handle: beneficiary.handle ?? null,
      email: beneficiary.email ?? null,
      phone: beneficiary.phone ?? null,
      source: "beneficiary",
    });
    setLookupNotFound(false);
    setLookupError(null);
    setQrContextHint(null);
    setActiveTab("send");
    void navigator.clipboard?.writeText(beneficiary.accountNumber.replace(/\s/g, "")).catch(() => undefined);
    showToast({
      type: "info",
      message: tr("ben_pay_selected", {
        fr: `${beneficiary.name} prêt ci-dessous — touchez sa pastille pour remplir le destinataire.`,
        ar: `${beneficiary.name} جاهز أدناه — اضغط على البطاقة لملء المستلم.`,
        en: `${beneficiary.name} pinned below — tap their contact chip to fill recipient.`,
      }),
    });
  };

  const handleUseQrPayload = (payload: QrPaymentPayload) => {
    setLookupResult({
      accountNumber: payload.accountNumber,
      displayName: payload.name || payload.accountNumber,
      source: "manual",
    });
    setQrContextHint(payload);
    setLookupNotFound(false);
    setLookupError(null);
    setActiveTab("send");
    void navigator.clipboard?.writeText(payload.accountNumber.replace(/\s/g, "")).catch(() => undefined);
    showToast({
      type: "success",
      message: tr("qr_applied_toast", {
        fr: "Destinataire QR prêt ci-dessous — touchez sa pastille pour remplir le virement.",
        ar: "بيانات QR جاهزة أدناه — اضغط على جهة الاتصال لملء التحويل.",
        en: "QR recipient pinned below — tap their chip to fill the transfer.",
      }),
    });
  };

  const sourceLabel = (source: RecipientLookupResult["source"]): string => {
    switch (source) {
      case "beneficiary":
        return tr("lookup_source_beneficiary", {
          fr: "Bénéficiaire",
          ar: "مستفيد",
          en: "Beneficiary",
        });
      case "directory":
        return tr("lookup_source_directory", {
          fr: "Annuaire Vaultis",
          ar: "دليل Vaultis",
          en: "Vaultis Directory",
        });
      case "wallet":
        return tr("lookup_source_wallet", {
          fr: "Portefeuille",
          ar: "محفظة",
          en: "Wallet",
        });
      case "manual":
      default:
        return tr("lookup_source_manual", {
          fr: "Compte SW",
          ar: "حساب SW",
          en: "SW Account",
        });
    }
  };

  const tabItems = [
    {
      id: "send",
      label: tr("transfers_tab_send", {
        fr: "Envoyer & Rechercher",
        ar: "إرسال وبحث",
        en: "Send & Lookup",
      }),
      icon: Send,
    },
    {
      id: "beneficiaries",
      label: tr("transfers_tab_beneficiaries", {
        fr: "Bénéficiaires",
        ar: "المستفيدون",
        en: "Beneficiaries",
      }),
      icon: Users,
      badge: beneficiaries.length > 0 ? beneficiaries.length : undefined,
    },
    {
      id: "qr",
      label: tr("transfers_tab_qr", {
        fr: "QR Pay",
        ar: "دفع QR",
        en: "QR Pay",
      }),
      icon: QrCode,
    },
    {
      id: "requests",
      label: tr("transfers_tab_requests", {
        fr: "Demandes & Partage",
        ar: "الطلبات والتقسيم",
        en: "Requests & Split",
      }),
      icon: HandCoins,
      badge: pendingRequestsCount > 0 ? pendingRequestsCount : undefined,
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-5 text-[var(--text)]">
      <PageHeader
        title={t("mode_p2p")}
        subtitle={t("p2p_subtitle")}
        actions={
          <Button variant="outline" size="sm" to="/transactions">
            {t("nav_transactions")} <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
          </Button>
        }
      />

      {failed && (
        <Alert
          variant="danger"
          action={
            <Button variant="subtle" size="sm" onClick={() => void historyQuery.refetch()}>
              {t("retry")}
            </Button>
          }
        >
          {tr("tx_load_error", {
            fr: "Impossible de charger l'historique des transactions",
            ar: "تعذر تحميل سجل المعاملات",
            en: "Unable to load transaction history",
          })}
        </Alert>
      )}

      <Tabs
        tabs={tabItems}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as TransfersTab)}
        ariaLabel={tr("transfers_tabs_aria", {
          fr: "Modes de transfert et paiements",
          ar: "أقسام التحويلات والمدفوعات",
          en: "Transfers and payment modes",
        })}
      />

      {activeTab === "send" && (
        <div role="tabpanel" className="grid min-w-0 gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-5 lg:col-span-7">
            {/* Recipient Lookup Bar */}
            <Card>
              <CardHeader
                icon={Search}
                title={tr("lookup_title", {
                  fr: "Rechercher un destinataire",
                  ar: "البحث عن مستلم",
                  en: "Recipient Lookup",
                })}
                description={tr("lookup_desc", {
                  fr: "Trouvez un compte via @pseudo, e-mail, téléphone ou numéro SW-...",
                  ar: "ابحث عبر @المعرّف أو البريد أو الهاتف أو رقم الحساب SW-...",
                  en: "Verify a recipient by @username, email, phone, or SW-... account.",
                })}
              />

              <form onSubmit={(e) => void handleLookupSubmit(e)} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <TextField
                  data-testid="recipient-lookup-input"
                  className="min-w-0 flex-1"
                  icon={Search}
                  placeholder={tr("lookup_placeholder", {
                    fr: "@yasmine, email, +216... ou SW-...",
                    ar: "@yasmine أو البريد أو الهاتف أو SW-...",
                    en: "@username, email, phone, or SW-...",
                  })}
                  aria-label={tr("lookup_input_aria", {
                    fr: "Identifiant du destinataire à rechercher",
                    ar: "معرّف المستلم للبحث",
                    en: "Recipient identifier to look up",
                  })}
                  value={lookupInput}
                  onChange={(e) => {
                    setLookupInput(e.target.value);
                    if (lookupNotFound) setLookupNotFound(false);
                    if (lookupError) setLookupError(null);
                  }}
                />
                <Button
                  type="submit"
                  data-testid="recipient-lookup-btn"
                  loading={lookupLoading}
                  disabled={!lookupInput.trim() || lookupLoading}
                  className="shrink-0"
                >
                  {tr("lookup_btn", {
                    fr: "Rechercher",
                    ar: "بحث",
                    en: "Lookup",
                  })}
                </Button>
              </form>

              {lookupError && (
                <Alert variant="danger" className="mt-3">
                  {lookupError}
                </Alert>
              )}

              {lookupNotFound && (
                <Alert variant="warning" className="mt-3">
                  {tr("lookup_not_found", {
                    fr: "Aucun destinataire trouvé pour cet identifiant.",
                    ar: "لم يتم العثور على مستلم لهذا المعرّف.",
                    en: "No recipient found for that identifier.",
                  })}
                </Alert>
              )}

              {lookupResult && (
                <div
                  data-testid="recipient-lookup-result"
                  className="mt-4 space-y-3 rounded-2xl border border-[var(--accent-25)] bg-[var(--accent-soft)] p-4"
                >
                  {/* Inline status banner */}
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                    <span>
                      {lookupResult.displayName} · <bdi dir="ltr">{lookupResult.accountNumber}</bdi>
                    </span>
                    <Badge variant="accent">{sourceLabel(lookupResult.source)}</Badge>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={lookupResult.displayName} size={38} />
                      <div className="min-w-0 text-start">
                        <p className="truncate text-sm font-bold text-[var(--text)]" dir="auto">
                          {lookupResult.displayName}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--muted)]">
                          <span className="tabular font-mono">
                            <bdi dir="ltr">{lookupResult.accountNumber}</bdi>
                          </span>
                          {lookupResult.handle && (
                            <span className="font-medium text-[var(--accent-text)]">
                              <bdi dir="ltr">{lookupResult.handle}</bdi>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void copy(lookupResult.accountNumber, true)}
                      >
                        {copied === lookupResult.accountNumber ? (
                          <Check className="h-3.5 w-3.5 text-[var(--positive)]" aria-hidden />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden />
                        )}
                        {tr("lookup_use_copy", {
                          fr: "Utiliser / Copier",
                          ar: "استخدام / نسخ",
                          en: "Use / Copy Account",
                        })}
                      </Button>

                      {isLookupAlreadyBeneficiary ? (
                        <Badge variant="positive" className="gap-1 py-1.5 px-2.5">
                          <UserCheck className="h-3.5 w-3.5" aria-hidden />
                          {tr("lookup_already_saved", {
                            fr: "Enregistré",
                            ar: "محفوظ",
                            en: "Saved",
                          })}
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="subtle"
                          loading={createBeneficiaryMutation.isPending}
                          onClick={() => void handleSaveLookupAsBeneficiary()}
                        >
                          <UserPlus className="h-3.5 w-3.5" aria-hidden />
                          {tr("lookup_save_ben", {
                            fr: "Enregistrer",
                            ar: "حفظ كمستفيد",
                            en: "Save as Beneficiary",
                          })}
                        </Button>
                      )}
                    </div>
                  </div>

                  {qrContextHint && (qrContextHint.amount !== undefined || qrContextHint.note) && (
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--muted)]">
                      {tr("qr_context_hint", {
                        fr: "Paramètres QR détectés :",
                        ar: "تفاصيل رمز QR:",
                        en: "QR payment details:",
                      })}{" "}
                      {qrContextHint.amount !== undefined && (
                        <strong className="tabular text-[var(--text)]">
                          <bdi dir="ltr">
                            {formatMoney(qrContextHint.amount, qrContextHint.currency || currency)}
                          </bdi>
                        </strong>
                      )}
                      {qrContextHint.amount !== undefined && qrContextHint.note ? " · " : ""}
                      {qrContextHint.note && (
                        <span className="text-[var(--text)]" dir="auto">
                          {qrContextHint.note}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </Card>

            <Card>
              <QuickTransfer
                balance={wallet?.balance}
                contacts={mergedContacts}
                initialMode="p2p"
                standalone
                onTransferSuccess={onTransferSuccess}
              />
            </Card>
          </div>

          <div className="min-w-0 space-y-6 lg:col-span-5">
            <Card>
              <CardHeader
                title={t("recent_contacts")}
                icon={Users}
                action={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setActiveTab("beneficiaries")}
                  >
                    {tr("transfers_manage_ben", {
                      fr: "Gérer",
                      ar: "إدارة",
                      en: "Manage",
                    })}
                  </Button>
                }
              />
              {loading ? (
                <Skeleton className="mt-4 h-28 w-full" />
              ) : mergedContacts.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title={tr("transfers_no_contacts", {
                    fr: "Aucun contact récent",
                    ar: "لا توجد جهات اتصال حديثة",
                    en: "No recent contacts",
                  })}
                  description={tr("transfers_no_contacts_hint", {
                    fr: "Vos bénéficiaires apparaîtront ici après un virement.",
                    ar: "سيظهر المستفيدون هنا بعد أول تحويل.",
                    en: "People you pay will show up here.",
                  })}
                />
              ) : (
                <ul className="mt-3 divide-y divide-[var(--line)]">
                  {mergedContacts.map((contact) => (
                    <li key={contact.id} className="flex min-w-0 items-center gap-3 py-2.5">
                      <Avatar name={contact.name} />
                      <div className="min-w-0 flex-1 text-start">
                        <p className="truncate text-sm font-semibold" dir="auto">
                          {contact.name}
                        </p>
                        <p className="tabular truncate font-mono text-xs text-[var(--muted)]">
                          <bdi dir="ltr">{contact.walletId}</bdi>
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => void copy(contact.walletId)}
                        aria-label={`${t("copy")} ${contact.name}`}
                      >
                        {copied === contact.walletId ? (
                          <Check className="h-4 w-4 text-[var(--positive)]" aria-hidden />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden />
                        )}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {loading ? (
              <Skeleton className="h-64 w-full rounded-2xl" />
            ) : (
              <RecentActivity
                items={transfers}
                currentAccountNumber={wallet?.accountNumber}
                onViewAll={() => navigate("/transactions")}
              />
            )}
          </div>
        </div>
      )}

      {activeTab === "beneficiaries" && (
        <div role="tabpanel">
          <BeneficiaryDirectoryPanel onPayBeneficiary={handlePayBeneficiary} />
        </div>
      )}

      {activeTab === "qr" && (
        <div role="tabpanel">
          <QrPayPanel
            accountNumber={wallet?.accountNumber}
            accountName={user?.fullName?.trim() || user?.username}
            currency={wallet?.currency || currency}
            onUseQrPayload={handleUseQrPayload}
          />
        </div>
      )}

      {activeTab === "requests" && (
        <div role="tabpanel">
          <MoneyRequestsPanel />
        </div>
      )}

      {undoable && (
        <TransactionUndoToast
          key={undoable.id}
          transaction={undoable}
          onUndo={undo}
          onDismiss={dismissUndo}
        />
      )}
    </div>
  );
}
