import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Coins, Database, Laptop, LogOut, MailCheck, RefreshCw, Send, Shield, Trash2, Wifi } from "lucide-react";
import api, { getApiErrorMessage } from "../../api/axiosConfig";
import BottomSheet from "../../components/ui/BottomSheet";
import { Card, CardContent, CardHeader } from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import TextField from "../../components/ui/TextField";
import { Badge } from "../../components/ui/primitives";
import { isDemoSession } from "../../components/appEvents";
import { useTr } from "../../components/useTr";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { clearLedgerCache, queryClient } from "../../core/query";
import { useUiStore } from "../../core/store";
import { db, getCurrentOwnerId } from "../../lib/db";
import { formatDateTime } from "../../lib/format";
import { findLocalAccountByToken, isLocalSession } from "../../lib/localAuth";
import { isSupabaseConfigured, supabase } from "../../lib/supabase";
import { useSyncEngine } from "../../services/syncEngine";

function StatusCard({ icon: Icon, title, value }: { icon: typeof Shield; title: string; value: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-start">
      <div className="mt-0.5 rounded-lg bg-[var(--accent-soft)] p-2 text-[var(--accent)]">
        <Icon className="h-4 w-4" aria-hidden />
      </div>
      <div className="min-w-0">
        <h3 className="text-xs font-semibold text-[var(--text)]">{title}</h3>
        <p className="mt-0.5 break-words text-[11px] text-[var(--muted)]">{value}</p>
      </div>
    </div>
  );
}

function describeClientDevice(): string {
  if (typeof navigator === "undefined") return "Web client";
  const ua = navigator.userAgent;
  const browser = ua.includes("Edg/")
    ? "Edge"
    : ua.includes("Chrome/")
      ? "Chrome"
      : ua.includes("Firefox/")
        ? "Firefox"
        : ua.includes("Safari/")
          ? "Safari"
          : "Browser";
  const os = ua.includes("Windows")
    ? "Windows"
    : ua.includes("Android")
      ? "Android"
      : ua.includes("iPhone") || ua.includes("iPad")
        ? "iOS"
        : ua.includes("Mac OS")
          ? "macOS"
          : ua.includes("Linux")
            ? "Linux"
            : "Device";
  return `${browser} · ${os}`;
}

export default function ProfileSessionCard({ storageLabel }: { storageLabel: string }) {
  const { user, isLocalMode, logout } = useAuth();
  const { t, language, isRtl } = useLanguage();
  const tr = useTr();
  const { currency } = usePreferences();
  const { showToast, confirm } = useToast();
  const openSyncDrawer = useUiStore((s) => s.openSyncDrawer);
  const { isOnline, simulatedOffline, pendingCount, failedCount, lastSyncTime } = useSyncEngine();

  const isDemo = isDemoSession();
  const isLocal = isLocalMode || isLocalSession();
  const isCloudSession = !isDemo && !isLocal && isSupabaseConfigured && Boolean(supabase);

  const [cloudEmail, setCloudEmail] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState<boolean | null>(null);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (!isCloudSession || !supabase) return;
    let cancelled = false;

    void supabase.auth.getUser().then(({ data, error }) => {
      if (cancelled || error || !data.user) return;
      setCloudEmail(data.user.email ?? null);
      setEmailVerified(Boolean(data.user.email_confirmed_at));
    });

    return () => {
      cancelled = true;
    };
  }, [isCloudSession]);

  const connectivity = simulatedOffline ? t("sync_simulated_offline") : isOnline ? t("sync_online") : t("sync_offline");
  const deviceDetails = useMemo(() => describeClientDevice(), []);

  const verificationState = useMemo(() => {
    if (isDemo || isLocal) {
      return {
        variant: "default" as const,
        label: tr("profile_email_demo_local", {
          fr: "Session Démo / Locale",
          en: "Demo / Local session",
          ar: "جلسة تجريبية / محلية",
        }),
      };
    }
    if (isCloudSession) {
      if (emailVerified) {
        return {
          variant: "positive" as const,
          label: tr("profile_email_verified", {
            fr: "Vérifié",
            en: "Verified",
            ar: "تم التحقق",
          }),
        };
      }
      return {
        variant: "negative" as const,
        label: tr("profile_email_pending", {
          fr: "Vérification en attente",
          en: "Pending verification",
          ar: "في انتظار التحقق",
        }),
      };
    }
    return {
      variant: "positive" as const,
      label: tr("profile_email_verified", {
        fr: "Vérifié",
        en: "Verified",
        ar: "تم التحقق",
      }),
    };
  }, [isDemo, isLocal, isCloudSession, emailVerified, tr]);

  const handleResendVerification = async () => {
    const targetEmail = cloudEmail || user?.email;
    if (!supabase || !targetEmail) return;

    setResendingVerification(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: targetEmail,
      });
      if (error) throw new Error(error.message);
      showToast({
        type: "success",
        message: tr("profile_resend_verification_ok", {
          fr: "E-mail de vérification renvoyé. Consultez votre boîte de réception.",
          en: "Verification email sent. Please check your inbox.",
          ar: "تمت إعادة إرسال بريد التحقق. يرجى التحقق من بريدك الوارد.",
        }),
      });
    } catch (err: unknown) {
      showToast({
        type: "error",
        message:
          err instanceof Error && err.message
            ? err.message
            : tr("profile_resend_verification_err", {
                fr: "Impossible de renvoyer l'e-mail de vérification.",
                en: "Could not resend the verification email.",
                ar: "تعذرت إعادة إرسال بريد التحقق.",
              }),
      });
    } finally {
      setResendingVerification(false);
    }
  };

  const handleSignOutAll = async () => {
    const accepted = await confirm({
      title: tr("profile_signout_all_title", {
        fr: "Déconnecter toutes les sessions ?",
        en: "Sign out all sessions?",
        ar: "تسجيل الخروج من جميع الجلسات؟",
      }),
      message: tr("profile_signout_all_msg", {
        fr: "Cette action révoquera votre session active sur cet appareil et sur vos autres navigateurs connectés.",
        en: "This will end your active session on this device and across all other signed-in browsers.",
        ar: "سيؤدي هذا إلى إنهاء جلستك النشطة على هذا الجهاز وعلى جميع المتصفحات الأخرى.",
      }),
      confirmLabel: tr("profile_signout_all_confirm", {
        fr: "Tout déconnecter",
        en: "Sign out all",
        ar: "تسجيل الخروج للكل",
      }),
      variant: "danger",
    });

    if (!accepted) return;

    setSigningOutAll(true);
    try {
      if (isSupabaseConfigured && supabase && !isDemo && !isLocal) {
        await supabase.auth.signOut({ scope: "global" }).catch(() => undefined);
      }
      showToast({
        type: "info",
        message: tr("profile_signout_all_done", {
          fr: "Toutes vos sessions ont été déconnectées.",
          en: "All active sessions have been signed out.",
          ar: "تم تسجيل الخروج من جميع الجلسات النشطة.",
        }),
      });
      logout();
    } finally {
      setSigningOutAll(false);
    }
  };

  const targetEmail = cloudEmail || user?.email;
  const showResendButton = isCloudSession && emailVerified === false && Boolean(targetEmail);

  const normalizedDeleteInput = deleteConfirmText.trim().toUpperCase();
  const isDeleteConfirmed = normalizedDeleteInput === "DELETE" || normalizedDeleteInput === "SUPPRIMER";

  const closeDeleteModal = () => {
    if (deletingAccount) return;
    setDeleteOpen(false);
    setDeleteConfirmText("");
  };

  const handleDeleteAccount = async () => {
    if (!isDeleteConfirmed || deletingAccount) return;

    if (isDemoSession()) {
      showToast({
        type: "info",
        message: tr("profile_delete_demo_readonly", {
          fr: "Les données Démo sont en lecture seule : le compte de démonstration ne peut pas être supprimé.",
          en: "Demo data is read-only: the demo account cannot be deleted.",
          ar: "بيانات العرض التجريبي للقراءة فقط: لا يمكن حذف الحساب التجريبي.",
        }),
      });
      setDeleteOpen(false);
      setDeleteConfirmText("");
      return;
    }

    setDeletingAccount(true);
    try {
      const ownerId = getCurrentOwnerId();
      const token = localStorage.getItem("token");
      const localAccount = findLocalAccountByToken(token);

      if (isCloudSession && supabase) {
        const { error } = await supabase.rpc("delete_own_account_data_rpc");
        if (error) {
          throw new Error(error.message);
        }
      } else if (!isLocal) {
        await api.delete("/v1/profile");
      }

      // Purge local IndexedDB owner records
      await Promise.all([
        db.transactions.where("ownerId").equals(ownerId).delete(),
        db.wallet.where("ownerId").equals(ownerId).delete(),
        db.sync_queue.where("ownerId").equals(ownerId).delete(),
        db.budgets.where("ownerId").equals(ownerId).delete(),
        db.cards.where("ownerId").equals(ownerId).delete(),
        db.beneficiaries.where("ownerId").equals(ownerId).delete(),
        db.money_requests.where("ownerId").equals(ownerId).delete(),
        db.savings_goals.where("ownerId").equals(ownerId).delete(),
        db.recurring_bills.where("ownerId").equals(ownerId).delete(),
        db.categorization_rules.where("ownerId").equals(ownerId).delete(),
      ]);

      // Remove localAuth entry when operating on a local account
      if (localAccount) {
        try {
          const raw = localStorage.getItem("vaultis_local_accounts");
          const parsed: unknown = raw ? JSON.parse(raw) : [];
          if (Array.isArray(parsed)) {
            const remaining = parsed.filter(
              (a: unknown) => !(a && typeof a === "object" && "id" in a && (a as { id: unknown }).id === localAccount.id)
            );
            localStorage.setItem("vaultis_local_accounts", JSON.stringify(remaining));
          }
        } catch {
          localStorage.removeItem("vaultis_local_accounts");
        }
      }

      clearLedgerCache(queryClient);
      queryClient.clear();

      showToast({
        type: "success",
        message: tr("profile_delete_success", {
          fr: "Votre compte et vos données associées ont été supprimés.",
          en: "Your account and associated data have been deleted.",
          ar: "تم حذف حسابك والبيانات المرتبطة به.",
        }),
      });

      setDeleteOpen(false);
      setDeleteConfirmText("");
      logout();
    } catch (err: unknown) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("profile_delete_failed", {
            fr: "Impossible de supprimer le compte pour le moment.",
            en: "Could not delete the account right now.",
            ar: "تعذر حذف الحساب حالياً.",
          })
        ),
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title={tr("profile_status_title", {
          fr: "Statut de session & architecture",
          ar: "حالة الجلسة والبنية",
          en: "Session & Architecture Status",
        })}
        icon={Shield}
      />
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-start">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 rounded-lg bg-[var(--accent-soft)] p-2 text-[var(--accent)]">
              <MailCheck className="h-4 w-4" aria-hidden />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-[var(--text)]">
                {tr("profile_email_verification", {
                  fr: "Vérification de l'e-mail",
                  en: "Email verification",
                  ar: "التحقق من البريد الإلكتروني",
                })}
              </h3>
              <p className="mt-0.5 truncate text-[11px] text-[var(--muted)]">{targetEmail || "—"}</p>
            </div>
          </div>
          <Badge variant={verificationState.variant}>{verificationState.label}</Badge>
        </div>

        {showResendButton && (
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            loading={resendingVerification}
            onClick={() => void handleResendVerification()}
          >
            <Send className="h-3.5 w-3.5" aria-hidden />
            {tr("profile_resend_verification", {
              fr: "Renvoyer l'e-mail de vérification",
              en: "Resend verification email",
              ar: "إعادة إرسال بريد التحقق",
            })}
          </Button>
        )}

        <StatusCard
          icon={Laptop}
          title={tr("profile_active_session", {
            fr: "Session active & appareil",
            en: "Active session & device",
            ar: "الجلسة النشطة والجهاز",
          })}
          value={`${user?.username ? `@${user.username} · ` : ""}${deviceDetails} · ${connectivity}`}
        />

        <StatusCard
          icon={Database}
          title={tr("profile_storage_mode", {
            fr: "Stockage actif",
            ar: "التخزين النشط",
            en: "Active storage mode",
          })}
          value={storageLabel}
        />

        <StatusCard
          icon={Wifi}
          title={tr("profile_sync_health", {
            fr: "Santé de la synchronisation",
            ar: "حالة المزامنة",
            en: "Offline-first sync health",
          })}
          value={`${connectivity} · ${pendingCount} ${t("sync_pending_count")} · ${failedCount} ${t("sync_failed_count")} · ${t("sync_last_synced")}: ${lastSyncTime ? formatDateTime(lastSyncTime) : "—"}`}
        />

        <Button size="sm" variant="outline" className="w-full" onClick={openSyncDrawer}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden /> {t("sync_title")}
        </Button>

        <StatusCard
          icon={Coins}
          title={tr("profile_locale", {
            fr: "Devise & langue",
            ar: "العملة واللغة",
            en: "Currency & locale",
          })}
          value={`${currency} · ${language.toUpperCase()} · ${isRtl ? "RTL" : "LTR"}`}
        />

        <Button
          size="sm"
          variant="danger"
          className="w-full"
          loading={signingOutAll}
          onClick={() => void handleSignOutAll()}
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden />
          {tr("profile_signout_all", {
            fr: "Déconnecter toutes les sessions",
            en: "Sign out all sessions",
            ar: "تسجيل الخروج من جميع الجلسات",
          })}
        </Button>

        {/* Danger Zone — Delete Account */}
        <div className="mt-4 rounded-2xl border border-[var(--negative-soft)] bg-[var(--negative-soft)] p-4 text-start space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--negative)]" aria-hidden />
            <div className="min-w-0">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--negative)]">
                {tr("profile_danger_zone", {
                  fr: "Zone de danger",
                  en: "Danger Zone",
                  ar: "منطقة الخطر",
                })}
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
                {tr("profile_delete_desc", {
                  fr: "Supprime définitivement votre compte ainsi que toutes vos transactions, cartes, budgets et objectifs.",
                  en: "Permanently deletes your account along with all transactions, cards, budgets, and goals.",
                  ar: "يحذف حسابك نهائياً مع جميع معاملاتك وبطاقاتك وميزانياتك وأهدافك.",
                })}
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            variant="danger"
            data-testid="delete-account-open-btn"
            className="w-full"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            {tr("profile_delete_account_btn", {
              fr: "Supprimer mon compte",
              en: "Delete account",
              ar: "حذف الحساب",
            })}
          </Button>
        </div>
      </CardContent>

      <BottomSheet
        isOpen={deleteOpen}
        onClose={closeDeleteModal}
        size="md"
        headerIcon={<AlertTriangle className="h-5 w-5 text-[var(--negative)]" aria-hidden />}
        title={tr("profile_delete_modal_title", {
          fr: "Supprimer définitivement le compte",
          en: "Permanently Delete Account",
          ar: "حذف الحساب نهائياً",
        })}
        subtitle={tr("profile_delete_modal_sub", {
          fr: "Action irréversible · RGPD / INPDP 2004-63",
          en: "Irreversible action · GDPR / INPDP 2004-63",
          ar: "إجراء نهائي لا يمكن التراجع عنه",
        })}
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--negative-soft)] bg-[var(--negative-soft)] p-3.5 text-xs leading-relaxed text-[var(--text)] shadow-none">
            {tr("profile_delete_warning", {
              fr: "Cette opération efface immédiatement votre profil, votre historique local (IndexedDB) et vos données synchronisées dans le Cloud. Aucune récupération n'est possible.",
              en: "This action immediately erases your profile, local IndexedDB ledger, and synchronized cloud data. Recovery is not possible.",
              ar: "سيؤدي هذا الإجراء فوراً إلى مسح ملفك الشخصي وسجلك المحلي وبياناتك السحابية المتزامنة دون إمكانية الاسترجاع.",
            })}
          </div>

          <TextField
            id="delete-account-confirm-input"
            data-testid="delete-account-confirm-input"
            label={tr("profile_delete_confirm_label", {
              fr: "Saisissez DELETE ou SUPPRIMER pour confirmer",
              en: "Type DELETE to confirm",
              ar: "اكتب DELETE للتأكيد",
            })}
            placeholder="DELETE"
            autoComplete="off"
            spellCheck={false}
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            disabled={deletingAccount}
          />

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button type="button" size="sm" variant="ghost" onClick={closeDeleteModal} disabled={deletingAccount}>
              {t("cancel")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              data-testid="delete-account-submit-btn"
              loading={deletingAccount}
              disabled={!isDeleteConfirmed || deletingAccount}
              onClick={() => void handleDeleteAccount()}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              {tr("profile_delete_confirm_submit", {
                fr: "Confirmer la suppression",
                en: "Confirm Delete",
                ar: "تأكيد الحذف",
              })}
            </Button>
          </div>
        </div>
      </BottomSheet>
    </Card>
  );
}
