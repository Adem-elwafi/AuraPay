import { useState, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import axios from "axios";
import { KeyRound, Lock } from "lucide-react";
import api, { getApiErrorMessage } from "../../api/axiosConfig";
import { Card, CardContent, CardFooter, CardHeader } from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import TextField from "../../components/ui/TextField";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { supabase } from "../../lib/supabase";
import { createProfilePasswordFormSchema, translateValidation, type ProfilePasswordValues } from "../../core/validation";
import { ProfileAlert, type SessionMode } from "./ProfileIdentityCard";

const EMPTY_PASSWORDS = { currentPassword: "", newPassword: "", confirmPassword: "" };

export default function ProfileSecurityCard({ mode, onDemoAttempt }: { mode: SessionMode; onDemoAttempt: () => void }) {
  const { t } = useLanguage();
  const tr = useTr();
  const { showToast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<ProfilePasswordValues>({
    // Supabase updates the password of the signed-in session: cloud mode has no current password
    resolver: zodResolver(createProfilePasswordFormSchema({ requireCurrent: mode !== "cloud" })),
    defaultValues: EMPTY_PASSWORDS,
    reValidateMode: "onSubmit",
  });
  const [currentPassword, newPassword, confirmPassword] = useWatch({
    control,
    name: ["currentPassword", "newPassword", "confirmPassword"],
  });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const changePassword = async (values: ProfilePasswordValues) => {
    setPasswordSaving(true);
    try {
      if (mode === "cloud") {
        if (!supabase) throw new Error("Supabase unavailable");
        const { error: authError } = await supabase.auth.updateUser({ password: values.newPassword });
        if (authError) throw new Error(authError.message);
      } else {
        await api.put("/v1/profile/password", {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        });
      }
      const message = tr("profile_password_saved", {
        fr: "Mot de passe mis à jour avec succès.",
        ar: "تم تغيير كلمة المرور بنجاح.",
        en: "Password updated.",
      });
      setPasswordSuccess(message);
      showToast({ type: "success", message });
      reset(EMPTY_PASSWORDS);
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

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "local") return;
    if (mode === "demo") {
      onDemoAttempt();
      return;
    }
    setPasswordError(null);
    setPasswordSuccess(null);

    // Validation errors are shown in the card's alert, a mismatch first
    void handleSubmit(changePassword, (invalid) => {
      const failed = invalid.confirmPassword ?? invalid.newPassword ?? invalid.currentPassword;
      setPasswordError(translateValidation(tr, failed?.message) ?? null);
    })(e);
  };

  return (
    <form noValidate onSubmit={handlePasswordSubmit}>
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
              {passwordError && <ProfileAlert tone="error" title={t("error")} message={passwordError} />}
              {passwordSuccess && <ProfileAlert tone="success" title={t("success")} message={passwordSuccess} />}

              {/* Supabase updates the password of the signed-in session: no current password is checked */}
              {mode !== "cloud" && (
                <TextField
                  id="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  label={t("current_password")}
                  icon={Lock}
                  {...register("currentPassword")}
                  aria-invalid={Boolean(errors.currentPassword)}
                  placeholder="••••••••••••"
                  disabled={passwordSaving}
                />
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
                <TextField
                  id="newPassword"
                  type="password"
                  autoComplete="new-password"
                  label={t("new_password")}
                  icon={Lock}
                  {...register("newPassword")}
                  aria-invalid={Boolean(errors.newPassword)}
                  placeholder="••••••••••••"
                  disabled={passwordSaving}
                />
                <TextField
                  id="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  label={t("confirm_password")}
                  icon={Lock}
                  {...register("confirmPassword")}
                  aria-invalid={Boolean(errors.confirmPassword)}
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
                  (mode !== "cloud" && !currentPassword) ||
                  !newPassword ||
                  !confirmPassword
                }
              >
                {passwordSaving ? t("loading") : t("change_password")}
              </Button>
            </CardFooter>
          </>
        )}
      </Card>
    </form>
  );
}
