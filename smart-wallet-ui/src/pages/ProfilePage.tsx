import { useEffect, useState, type FormEvent, type ChangeEvent } from "react";
import axios from "axios";
import {
  AlertCircle,
  AtSign,
  Camera,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Database,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Shield,
  Trash2,
  User as UserIcon,
  Wallet as WalletIcon,
  Wifi,
} from "lucide-react";
import api, { getApiErrorMessage } from "../api/axiosConfig";
import type { Profile, UpdateProfileRequest } from "../api/types";
import { useAuth } from "../context/AuthContext";
import { Card, CardContent, CardFooter, CardHeader } from "../components/ui/Card";
import Button from "../components/ui/Button";
import TextField from "../components/ui/TextField";
import { Badge, Pill } from "../components/ui/primitives";
import { isDemoSession, openSyncCenter } from "../components/appEvents";
import { useTr } from "../components/useTr";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { useSyncEngine } from "../services/syncEngine";
import { formatDateTime, formatMoney } from "../lib/format";
import { isLocalToken } from "../lib/localAuth";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

type SessionMode = "cloud" | "local" | "demo" | "api";

const DEMO_PROFILE: Profile = {
  id: 1,
  username: "adem_dev",
  fullName: "Adem Elwafi",
  email: "adem@smartwallet.com",
  avatarUrl: "",
};

const toFormData = (p: Profile): UpdateProfileRequest => ({
  email: p.email || "",
  fullName: p.fullName || "",
  avatarUrl: p.avatarUrl || "",
});

/** Reads the profile from whichever backend owns the current session. */
async function loadProfile(): Promise<{ mode: SessionMode; profile: Profile }> {
  if (isDemoSession()) return { mode: "demo", profile: DEMO_PROFILE };

  const local = isLocalToken(localStorage.getItem("token"));
  if (!local && isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) {
      const { user } = session;
      const { data: row, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (error) throw new Error(error.message);
      return {
        mode: "cloud",
        profile: {
          id: user.id,
          username: row?.username || user.user_metadata?.username || user.email?.split("@")[0] || "",
          fullName: row?.full_name || user.user_metadata?.full_name || "",
          email: user.email || "",
          avatarUrl: row?.avatar_url || "",
        },
      };
    }
  }

  const { data } = await api.get<Profile>("/v1/profile/me");
  return { mode: local ? "local" : "api", profile: data };
}

function Alert({ tone, title, message }: { tone: "error" | "success"; title: string; message: string }) {
  const Icon = tone === "error" ? AlertCircle : CheckCircle2;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "flex items-start gap-3 rounded-2xl border border-[rgba(251,113,133,0.3)] bg-[var(--negative-15)] p-4 text-sm text-[var(--negative)]"
          : "flex items-start gap-3 rounded-2xl border border-[var(--accent-30)] bg-[var(--accent-10)] p-4 text-sm text-[var(--positive)]"
      }
    >
      <Icon className="h-5 w-5 shrink-0 mt-0.5" />
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-xs mt-0.5 opacity-90">{message}</p>
      </div>
    </div>
  );
}

function StatusCard({ icon: Icon, title, value }: { icon: typeof Shield; title: string; value: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3 text-start">
      <div className="mt-0.5 rounded-lg bg-[var(--accent-soft)] p-2 text-[var(--accent)]">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <h4 className="text-xs font-semibold text-[var(--text)]">{title}</h4>
        <p className="text-[11px] text-[var(--muted)] mt-0.5">{value}</p>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { wallet, refreshUserData } = useAuth();
  const { t, language, isRtl } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode } = usePreferences();
  const { showToast } = useToast();
  const { isOnline, simulatedOffline, pendingCount, failedCount, lastSyncTime } = useSyncEngine();

  const [mode, setMode] = useState<SessionMode>(() => (isDemoSession() ? "demo" : "api"));
  const [profile, setProfile] = useState<Profile | null>(null);
  const [formData, setFormData] = useState<UpdateProfileRequest>({ email: "", fullName: "", avatarUrl: "" });

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [passwordState, setPasswordState] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadProfile()
      .then((result) => {
        if (cancelled) return;
        setMode(result.mode);
        setProfile(result.profile);
        setFormData(toFormData(result.profile));
      })
      .catch((err: unknown) => {
        console.warn("Profile load failed:", err);
        if (!cancelled) setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const displayName =
    formData.fullName?.trim() || profile?.fullName || profile?.username || tr("profile_member", { fr: "Membre", ar: "عضو", en: "Member" });

  const initials = (() => {
    const parts = displayName.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0] ?? "SW").substring(0, 2).toUpperCase();
  })();

  const modeLabel: Record<SessionMode, string> = {
    cloud: "Supabase Cloud",
    api: "Spring Boot API",
    local: t("sync_local_only"),
    demo: t("sync_demo_mode"),
  };

  const explainDemo = () =>
    showToast({
      type: "info",
      message: tr("profile_demo_readonly", {
        fr: "Le profil Démo est en lecture seule : aucune modification n'est envoyée à un serveur.",
        ar: "الملف التجريبي للقراءة فقط: لا يتم إرسال أي تعديل إلى الخادم.",
        en: "The Demo profile is read-only: no change is sent to any server.",
      }),
    });

  // Local accounts have nowhere to store a picture
  const avatarEditable = mode !== "local";
  const emailEditable = mode !== "cloud";

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError(null);
    setSuccess(null);
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError(
        tr("profile_image_too_large", {
          fr: "L'image est trop volumineuse (maximum 5 Mo).",
          ar: "الصورة كبيرة جداً (الحد الأقصى 5 ميغابايت).",
          en: "The image is too large (5 MB maximum).",
        })
      );
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData((prev) => ({ ...prev, avatarUrl: reader.result as string }));
      setError(null);
      setSuccess(null);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setFormData((prev) => ({ ...prev, avatarUrl: "" }));
    setError(null);
    setSuccess(null);
  };

  const saveCloudProfile = async (): Promise<Profile> => {
    if (!supabase || !profile) throw new Error("Supabase unavailable");
    const fullName = formData.fullName?.trim() || "";
    const username = profile.username || undefined;
    const { error: upsertError } = await supabase.from("profiles").upsert({
      id: profile.id,
      full_name: fullName,
      username,
      email: profile.email,
      avatar_url: formData.avatarUrl || null,
      updated_at: new Date().toISOString(),
    });
    if (upsertError) throw new Error(upsertError.message);
    const { error: authError } = await supabase.auth.updateUser({ data: { full_name: fullName, username } });
    if (authError) throw new Error(authError.message);
    return { ...profile, fullName, avatarUrl: formData.avatarUrl || "" };
  };

  const handleSubmitProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === "demo") {
      explainDemo();
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const updated =
        mode === "cloud" ? await saveCloudProfile() : (await api.put<Profile>("/v1/profile/me", formData)).data;

      setProfile(updated);
      setFormData(toFormData(updated));
      const message = tr("profile_saved", {
        fr: "Votre profil a été mis à jour avec succès.",
        ar: "تم تحديث ملفك الشخصي بنجاح.",
        en: "Your profile has been updated.",
      });
      setSuccess(message);
      showToast({ type: "success", message });
      // Refresh AuthContext so that Header avatar and name update instantly
      void refreshUserData().catch(() => undefined);
    } catch (err: unknown) {
      const fallback = tr("profile_save_failed", {
        fr: "Impossible de mettre à jour le profil.",
        ar: "تعذر تحديث الملف الشخصي.",
        en: "Could not update the profile.",
      });
      setError(mode === "cloud" && err instanceof Error ? err.message : getApiErrorMessage(err, fallback));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === "local") return;
    if (mode === "demo") {
      explainDemo();
      return;
    }
    setPasswordError(null);
    setPasswordSuccess(null);

    if (passwordState.newPassword !== passwordState.confirmPassword) {
      setPasswordError(
        tr("profile_password_mismatch", {
          fr: "Les nouveaux mots de passe ne correspondent pas.",
          ar: "كلمتا المرور الجديدتان غير متطابقتين.",
          en: "The new passwords do not match.",
        })
      );
      return;
    }
    if (passwordState.newPassword.length < 8) {
      setPasswordError(
        tr("profile_password_short", {
          fr: "Le mot de passe doit contenir au moins 8 caractères.",
          ar: "يجب أن تحتوي كلمة المرور على 8 أحرف على الأقل.",
          en: "The password needs at least 8 characters.",
        })
      );
      return;
    }

    setPasswordSaving(true);
    try {
      if (mode === "cloud") {
        if (!supabase) throw new Error("Supabase unavailable");
        const { error: authError } = await supabase.auth.updateUser({ password: passwordState.newPassword });
        if (authError) throw new Error(authError.message);
      } else {
        await api.put("/v1/profile/password", {
          currentPassword: passwordState.currentPassword,
          newPassword: passwordState.newPassword,
        });
      }
      const message = tr("profile_password_saved", {
        fr: "Mot de passe mis à jour avec succès.",
        ar: "تم تغيير كلمة المرور بنجاح.",
        en: "Password updated.",
      });
      setPasswordSuccess(message);
      showToast({ type: "success", message });
      setPasswordState({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err: unknown) {
      // Never fake a success: the Spring endpoint may not exist
      const fallback = tr("profile_password_failed", {
        fr: "Erreur lors du changement de mot de passe.",
        ar: "تعذر تغيير كلمة المرور.",
        en: "Could not change the password.",
      });
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        setPasswordError(
          tr("profile_password_unavailable", {
            fr: "Le changement de mot de passe n'est pas encore disponible.",
            ar: "تغيير كلمة المرور غير متاح بعد.",
            en: "Changing the password is not available yet.",
          })
        );
      } else {
        setPasswordError(mode === "cloud" && err instanceof Error ? err.message : getApiErrorMessage(err, fallback));
      }
    } finally {
      setPasswordSaving(false);
    }
  };

  const accountNumber = wallet?.accountNumber ?? "—";

  const copyAccountNumber = async () => {
    if (!wallet?.accountNumber) return;
    try {
      await navigator.clipboard.writeText(wallet.accountNumber);
      showToast({ type: "success", message: t("copied") });
    } catch {
      showToast({ type: "error", message: tr("profile_copy_failed", { fr: "Copie impossible.", ar: "تعذر النسخ.", en: "Could not copy." }) });
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-[var(--accent-20)] border-t-[var(--accent)]" />
          <span className="text-sm font-medium uppercase tracking-[0.2em] text-[var(--muted)]">{t("loading")}</span>
        </div>
      </div>
    );
  }

  const connectivity = simulatedOffline ? t("sync_simulated_offline") : isOnline ? t("sync_online") : t("sync_offline");

  return (
    <div className="relative space-y-8 animate-in fade-in duration-300">
      {/* Page Title */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Pill icon={Shield} className="mb-3">
            Vaultis · SmartWallet
          </Pill>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">{t("profile_title")}</h1>
          <p className="mt-1 text-sm text-[var(--muted)] sm:text-base">{t("profile_subtitle")}</p>
        </div>
        <Badge variant="accent">{modeLabel[mode]}</Badge>
      </div>

      {loadFailed && (
        <Alert
          tone="error"
          title={t("error")}
          message={tr("profile_load_failed", { fr: "Impossible de charger le profil.", ar: "تعذر تحميل الملف الشخصي.", en: "Could not load the profile." })}
        />
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Avatar & Status */}
        <div className="space-y-6 lg:col-span-5">
          <Card className="text-center overflow-hidden">
            <CardHeader title={tr("profile_identity", { fr: "Profil Numérique", ar: "الهوية الرقمية", en: "Digital Profile" })} className="text-start" />

            <CardContent className="mt-2 flex flex-col items-center">
              <div className="relative my-4 h-28 w-28 rounded-full overflow-hidden ring-4 ring-[var(--accent)] ring-offset-4 ring-offset-[var(--bg)] bg-[var(--surface-2)] flex items-center justify-center shadow-sm">
                {formData.avatarUrl ? (
                  <img
                    src={formData.avatarUrl}
                    alt={tr("profile_avatar_alt", { fr: "Avatar utilisateur", ar: "صورة المستخدم", en: "User avatar" })}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-display text-3xl font-bold tracking-wider text-[var(--accent)] select-none">{initials}</span>
                )}
              </div>

              <h2 className="text-xl font-bold tracking-tight text-[var(--text)]">{displayName}</h2>
              <p className="mt-0.5 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]" dir="ltr">
                @{profile?.username || "—"}
              </p>

              {avatarEditable ? (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <label
                    htmlFor="avatar-upload"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] shadow-2xs transition cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
                    {tr("profile_upload_photo", { fr: "Importer une photo", ar: "رفع صورة", en: "Upload a photo" })}
                  </label>
                  <input id="avatar-upload" type="file" accept="image/*" onChange={handleImageUpload} disabled={saving} className="sr-only" />

                  {formData.avatarUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 transition cursor-pointer shadow-2xs"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t("delete")}
                    </button>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-[11px] text-[var(--muted)]">
                  {tr("profile_local_no_avatar", {
                    fr: "La photo de profil n'est pas disponible pour les comptes locaux.",
                    ar: "صورة الملف الشخصي غير متاحة للحسابات المحلية.",
                    en: "Profile pictures are not available for local accounts.",
                  })}
                </p>
              )}
            </CardContent>

            <div className="mt-6 border-t border-[var(--line)] pt-4 space-y-3 text-start">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--muted)] flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-[var(--subtle)]" /> {t("account_number")}
                </span>
                <button
                  type="button"
                  onClick={() => void copyAccountNumber()}
                  className="font-mono font-medium text-[var(--text)] flex items-center gap-1 hover:text-[var(--accent-light)] transition cursor-pointer"
                  title={t("copy")}
                >
                  <span dir="ltr">{accountNumber}</span>
                  <Copy className="h-3 w-3" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--muted)] flex items-center gap-1.5">
                  <WalletIcon className="h-3.5 w-3.5 text-[var(--subtle)]" /> {t("balance_label")}
                </span>
                <span className="font-semibold text-[var(--text)] text-end">
                  {wallet?.balance == null ? "—" : discreetMode ? "••••" : formatMoney(wallet.balance, currency)}
                </span>
              </div>
            </div>
          </Card>

          {/* Session & Architecture Status */}
          <Card>
            <CardHeader
              title={tr("profile_status_title", { fr: "Statut de session & architecture", ar: "حالة الجلسة والبنية", en: "Session & Architecture Status" })}
              icon={Shield}
            />
            <CardContent className="space-y-3">
              <StatusCard
                icon={Database}
                title={tr("profile_storage_mode", { fr: "Stockage actif", ar: "التخزين النشط", en: "Active storage mode" })}
                value={modeLabel[mode]}
              />
              <StatusCard
                icon={Wifi}
                title={tr("profile_sync_health", { fr: "Santé de la synchronisation", ar: "حالة المزامنة", en: "Offline-first sync health" })}
                value={`${connectivity} · ${pendingCount} ${t("sync_pending_count")} · ${failedCount} ${t("sync_failed_count")} · ${t("sync_last_synced")}: ${lastSyncTime ? formatDateTime(lastSyncTime) : "—"}`}
              />
              <Button size="sm" variant="outline" className="w-full" onClick={openSyncCenter}>
                <RefreshCw className="h-3.5 w-3.5" /> {t("sync_title")}
              </Button>
              <StatusCard
                icon={Coins}
                title={tr("profile_locale", { fr: "Devise & langue", ar: "العملة واللغة", en: "Currency & locale" })}
                value={`${currency} · ${language.toUpperCase()} · ${isRtl ? "RTL" : "LTR"}`}
              />
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Forms */}
        <div className="space-y-6 lg:col-span-7">
          <form onSubmit={handleSubmitProfile}>
            <Card>
              <CardHeader title={t("personal_info")} icon={UserIcon} />
              <CardContent className="space-y-5">
                {error && <Alert tone="error" title={t("error")} message={error} />}
                {success && <Alert tone="success" title={t("success")} message={success} />}

                <TextField
                  id="fullName"
                  name="fullName"
                  label={t("full_name")}
                  icon={UserIcon}
                  value={formData.fullName || ""}
                  onChange={handleInputChange}
                  disabled={saving}
                />
                <TextField
                  id="email"
                  name="email"
                  type="email"
                  label={t("email")}
                  icon={Mail}
                  value={formData.email || ""}
                  onChange={handleInputChange}
                  disabled={saving || !emailEditable}
                />
                <TextField id="username" name="username" label={t("username")} icon={AtSign} value={profile?.username || ""} disabled />
                <TextField id="accountNumber" label={t("account_number")} icon={CreditCard} value={accountNumber} disabled />
              </CardContent>

              <CardFooter className="flex items-center justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    if (!profile) return;
                    setFormData(toFormData(profile));
                    setError(null);
                    setSuccess(null);
                  }}
                  disabled={saving}
                >
                  <RefreshCw className="h-4 w-4" /> {t("reset")}
                </Button>
                <Button type="submit" variant="primary" loading={saving} disabled={saving || !profile}>
                  {saving ? t("loading") : t("save")}
                </Button>
              </CardFooter>
            </Card>
          </form>

          <form onSubmit={handlePasswordSubmit}>
            <Card>
              <CardHeader title={t("change_password")} eyebrow={t("security")} icon={KeyRound} />

              {mode === "local" ? (
                <CardContent>
                  <p className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4 text-xs text-[var(--muted)]">
                    {tr("profile_local_password", {
                      fr: "Le changement de mot de passe n'est pas disponible pour les comptes locaux, stockés uniquement dans ce navigateur.",
                      ar: "تغيير كلمة المرور غير متاح للحسابات المحلية المخزنة في هذا المتصفح فقط.",
                      en: "Password changes are not available for local accounts, which live only in this browser.",
                    })}
                  </p>
                </CardContent>
              ) : (
                <>
                  <CardContent className="space-y-5">
                    {passwordError && <Alert tone="error" title={t("error")} message={passwordError} />}
                    {passwordSuccess && <Alert tone="success" title={t("success")} message={passwordSuccess} />}

                    {/* Supabase updates the password of the signed-in session: no current password is checked */}
                    {mode !== "cloud" && (
                      <TextField
                        id="currentPassword"
                        type="password"
                        autoComplete="current-password"
                        label={t("current_password")}
                        icon={Lock}
                        value={passwordState.currentPassword}
                        onChange={(e) => setPasswordState((prev) => ({ ...prev, currentPassword: e.target.value }))}
                        placeholder="••••••••••••"
                        disabled={passwordSaving}
                      />
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <TextField
                        id="newPassword"
                        type="password"
                        autoComplete="new-password"
                        label={t("new_password")}
                        icon={Lock}
                        value={passwordState.newPassword}
                        onChange={(e) => setPasswordState((prev) => ({ ...prev, newPassword: e.target.value }))}
                        placeholder="••••••••••••"
                        disabled={passwordSaving}
                      />
                      <TextField
                        id="confirmPassword"
                        type="password"
                        autoComplete="new-password"
                        label={t("confirm_password")}
                        icon={Lock}
                        value={passwordState.confirmPassword}
                        onChange={(e) => setPasswordState((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                        placeholder="••••••••••••"
                        disabled={passwordSaving}
                      />
                    </div>
                  </CardContent>

                  <CardFooter className="flex justify-end">
                    <Button
                      type="submit"
                      variant="subtle"
                      loading={passwordSaving}
                      disabled={
                        passwordSaving ||
                        (mode !== "cloud" && !passwordState.currentPassword) ||
                        !passwordState.newPassword ||
                        !passwordState.confirmPassword
                      }
                    >
                      {passwordSaving ? t("loading") : t("change_password")}
                    </Button>
                  </CardFooter>
                </>
              )}
            </Card>
          </form>
        </div>
      </div>
    </div>
  );
}
