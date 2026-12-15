import { useState, type FormEvent, type ChangeEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  AtSign,
  Camera,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  Mail,
  RefreshCw,
  Trash2,
  User as UserIcon,
  Wallet as WalletIcon,
} from "lucide-react";
import api, { getApiErrorMessage } from "../../api/axiosConfig";
import type { Profile } from "../../api/types";
import { useAuth } from "../../context/AuthContext";
import { Card, CardContent, CardFooter, CardHeader } from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import TextField from "../../components/ui/TextField";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { formatMoney } from "../../lib/format";
import { uploadAvatarMedia } from "../../lib/mediaStorage";
import { supabase } from "../../lib/supabase";
import { createProfileIdentityFormSchema, translateValidation, type ProfileIdentityFormValues } from "../../core/validation";

export type SessionMode = "cloud" | "local" | "demo" | "api";

export function ProfileAlert({ tone, title, message }: { tone: "error" | "success"; title: string; message: string }) {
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
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="text-xs mt-0.5 opacity-90">{message}</p>
      </div>
    </div>
  );
}

const toFormData = (p: Profile | null): ProfileIdentityFormValues => ({
  email: p?.email || "",
  fullName: p?.fullName || "",
  avatarUrl: p?.avatarUrl || "",
});

interface ProfileIdentityCardProps {
  mode: SessionMode;
  /** Already loaded (or failed to load, then null) when this card mounts. */
  profile: Profile | null;
  onProfileSaved: (profile: Profile) => void;
  onDemoAttempt: () => void;
}

export default function ProfileIdentityCard({ mode, profile, onProfileSaved, onDemoAttempt }: ProfileIdentityCardProps) {
  const { wallet, refreshUserData } = useAuth();
  const { t } = useLanguage();
  const tr = useTr();
  const { currency, discreetMode } = usePreferences();
  const { showToast } = useToast();

  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Local accounts have nowhere to store a picture
  const avatarEditable = mode !== "local";
  const emailEditable = mode !== "cloud";

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    clearErrors,
    control,
    formState: { errors },
  } = useForm<ProfileIdentityFormValues>({
    resolver: zodResolver(createProfileIdentityFormSchema({ emailEditable })),
    defaultValues: toFormData(profile),
    reValidateMode: "onSubmit",
  });
  const fullName = useWatch({ control, name: "fullName" });
  const avatarUrl = useWatch({ control, name: "avatarUrl" });

  const displayName =
    fullName.trim() || profile?.fullName || profile?.username || tr("profile_member", { fr: "Membre", ar: "عضو", en: "Member" });

  const initials = (() => {
    const parts = displayName.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0] ?? "SW").substring(0, 2).toUpperCase();
  })();

  const accountNumber = wallet?.accountNumber ?? "—";

  const clearAlerts = () => {
    setError(null);
    setSuccess(null);
  };

  const field = (name: "fullName" | "email") =>
    register(name, {
      onChange: () => {
        clearErrors(name);
        clearAlerts();
      },
    });

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (mode === "demo") {
      onDemoAttempt();
      return;
    }

    setUploadingAvatar(true);
    clearAlerts();
    try {
      const url = await uploadAvatarMedia(file, profile?.id ? String(profile.id) : undefined);
      setValue("avatarUrl", url, { shouldDirty: true });
      showToast({
        type: "success",
        message: tr("profile_avatar_ready", {
          fr: "Photo optimisée. Enregistrez votre profil pour l'appliquer.",
          ar: "تم تحسين الصورة. احفظ ملفك الشخصي لتطبيقها.",
          en: "Photo optimized. Save your profile to apply it.",
        }),
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : tr("profile_avatar_upload_failed", {
              fr: "Impossible de traiter cette image.",
              ar: "تعذرت معالجة هذه الصورة.",
              en: "Could not process this image.",
            });
      setError(msg);
      showToast({ type: "error", message: msg });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = () => {
    setValue("avatarUrl", "");
    clearAlerts();
  };

  const saveCloudProfile = async (data: ProfileIdentityFormValues): Promise<Profile> => {
    if (!supabase || !profile) throw new Error("Supabase unavailable");
    const fullName = data.fullName;
    const username = profile.username || undefined;
    const { error: upsertError } = await supabase.from("profiles").upsert({
      id: profile.id,
      full_name: fullName,
      username,
      email: profile.email,
      avatar_url: data.avatarUrl || null,
      updated_at: new Date().toISOString(),
    });
    if (upsertError) throw new Error(upsertError.message);
    const { error: authError } = await supabase.auth.updateUser({ data: { full_name: fullName, username } });
    if (authError) throw new Error(authError.message);
    return { ...profile, fullName, avatarUrl: data.avatarUrl };
  };

  const saveProfile = async (data: ProfileIdentityFormValues) => {
    setSaving(true);
    clearAlerts();

    try {
      const updated =
        mode === "cloud" ? await saveCloudProfile(data) : (await api.put<Profile>("/v1/profile/me", data)).data;

      onProfileSaved(updated);
      reset(toFormData(updated));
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

  const handleSubmitProfile = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "demo") {
      onDemoAttempt();
      return;
    }
    clearAlerts();
    void handleSubmit(saveProfile)(e);
  };

  const copyAccountNumber = async () => {
    if (!wallet?.accountNumber) return;
    try {
      await navigator.clipboard.writeText(wallet.accountNumber);
      showToast({ type: "success", message: t("copied") });
    } catch {
      showToast({ type: "error", message: tr("profile_copy_failed", { fr: "Copie impossible.", ar: "تعذر النسخ.", en: "Could not copy." }) });
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      <Card className="text-center overflow-hidden">
        <CardHeader title={tr("profile_identity", { fr: "Profil Numérique", ar: "الهوية الرقمية", en: "Digital Profile" })} className="text-start" />

        <CardContent className="mt-2 flex flex-col items-center">
          <div className="relative my-4 h-28 w-28 rounded-full overflow-hidden ring-4 ring-[var(--accent)] ring-offset-4 ring-offset-[var(--bg)] bg-[var(--surface-2)] flex items-center justify-center shadow-none">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={tr("profile_avatar_alt", { fr: "Avatar utilisateur", ar: "صورة المستخدم", en: "User avatar" })}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="font-display text-3xl font-bold tracking-wider text-[var(--accent)] select-none">{initials}</span>
            )}
          </div>

          <h2 className="max-w-full break-words text-xl font-bold tracking-tight text-[var(--text)]">{displayName}</h2>
          <p className="mt-0.5 max-w-full break-all text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]" dir="ltr">
            @{profile?.username || "—"}
          </p>

          {avatarEditable ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <label
                htmlFor="avatar-upload"
                aria-disabled={saving || uploadingAvatar}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] shadow-none transition cursor-pointer"
              >
                {uploadingAvatar ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" aria-hidden />
                ) : (
                  <Camera className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden />
                )}
                {uploadingAvatar
                  ? t("loading")
                  : tr("profile_upload_photo", { fr: "Importer une photo", ar: "رفع صورة", en: "Upload a photo" })}
              </label>
              <input
                id="avatar-upload"
                type="file"
                accept="image/*"
                onChange={(e) => void handleImageUpload(e)}
                disabled={saving || uploadingAvatar}
                className="sr-only"
              />

              {avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--negative-soft)] bg-[var(--negative-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--negative)] hover:opacity-90 transition cursor-pointer shadow-none"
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
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--muted)] flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5 text-[var(--subtle)]" /> {t("account_number")}
            </span>
            <button
              type="button"
              onClick={() => void copyAccountNumber()}
              className="min-w-0 font-mono font-medium text-[var(--text)] flex items-center gap-1 hover:text-[var(--accent-light)] transition cursor-pointer"
              title={t("copy")}
            >
              <span dir="ltr" className="break-all">{accountNumber}</span>
              <Copy className="h-3 w-3 shrink-0" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--muted)] flex items-center gap-1.5">
              <WalletIcon className="h-3.5 w-3.5 text-[var(--subtle)]" /> {t("balance_label")}
            </span>
            <span className="font-semibold text-[var(--text)] text-end">
              {wallet?.balance == null ? "—" : discreetMode ? "••••" : formatMoney(wallet.balance, currency)}
            </span>
          </div>
        </div>
      </Card>

      <form noValidate onSubmit={handleSubmitProfile}>
        <Card>
          <CardHeader title={t("personal_info")} icon={UserIcon} />
          <CardContent className="space-y-5">
            {error && <ProfileAlert tone="error" title={t("error")} message={error} />}
            {success && <ProfileAlert tone="success" title={t("success")} message={success} />}

            <TextField
              id="fullName"
              label={t("full_name")}
              icon={UserIcon}
              {...field("fullName")}
              error={translateValidation(tr, errors.fullName?.message)}
              disabled={saving}
            />
            <TextField
              id="email"
              type="email"
              label={t("email")}
              icon={Mail}
              {...field("email")}
              error={translateValidation(tr, errors.email?.message)}
              disabled={saving || !emailEditable}
            />
            <TextField id="username" name="username" label={t("username")} icon={AtSign} value={profile?.username || ""} disabled />
            <TextField id="accountNumber" label={t("account_number")} icon={CreditCard} value={accountNumber} disabled />
          </CardContent>

          <CardFooter className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                if (!profile) return;
                reset(toFormData(profile));
                clearAlerts();
              }}
              disabled={saving}
            >
              <RefreshCw className="h-4 w-4" /> {t("reset")}
            </Button>
            <Button type="submit" variant="primary" loading={saving} disabled={saving || uploadingAvatar || !profile}>
              {saving ? t("loading") : t("save")}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
