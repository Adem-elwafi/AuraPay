import { useEffect, useRef, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Lock } from "lucide-react";
import api, { getApiErrorMessage } from "../api/axiosConfig";
import UnifiedAuthLayout from "../components/layout/UnifiedAuthLayout";
import { Alert, Button, TextField } from "../components/ui";
import { useTr } from "../components/useTr";
import { useLanguage } from "../context/LanguageContext";
import { useToast } from "../context/ToastContext";
import { resetPasswordSchema, translateValidation, type ResetPasswordValues } from "../core/validation";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t } = useLanguage();
  const tr = useTr();
  const { showToast } = useToast();

  const token = searchParams.get("token")?.trim() || "";

  const {
    register,
    handleSubmit,
    clearErrors,
    formState: { errors },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
    reValidateMode: "onSubmit",
    shouldFocusError: false,
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [hasSupabaseSession, setHasSupabaseSession] = useState<boolean>(!isSupabaseConfigured);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let cancelled = false;

    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) {
        setHasSupabaseSession(Boolean(data.session));
      }
    });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled) {
        setHasSupabaseSession(Boolean(session));
      }
    });

    return () => {
      cancelled = true;
      authSub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const field = (name: keyof ResetPasswordValues) =>
    register(name, {
      onChange: () => {
        clearErrors(name);
        setServerError(null);
      },
    });

  const missingTokenGuidance = tr("auth_reset_missing_token", {
    fr: "Aucun jeton ou session de récupération actif n'a été détecté. Demandez un nouveau lien de réinitialisation avant de continuer.",
    en: "No active recovery session or reset token was found. Request a new password reset link before continuing.",
    ar: "لم يتم العثور على رمز أو جلسة استعادة نشطة. اطلب رابط إعادة تعيين جديد قبل المتابعة.",
  });

  const hasValidRecoveryContext = isSupabaseConfigured ? hasSupabaseSession : Boolean(token);

  const onValid = async ({ password }: ResetPasswordValues) => {
    setLoading(true);
    setServerError(null);

    try {
      if (isSupabaseConfigured && supabase) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
          setServerError(missingTokenGuidance);
          return;
        }

        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          throw new Error(error.message);
        }
      } else if (token) {
        await api.post("/v1/auth/reset-password", {
          token,
          newPassword: password,
        });
      } else {
        setServerError(missingTokenGuidance);
        return;
      }

      const successMsg = tr("auth_reset_success", {
        fr: "Votre mot de passe a été mis à jour. Redirection vers la connexion…",
        en: "Your password has been updated. Redirecting to sign in…",
        ar: "تم تحديث كلمة المرور الخاصة بك. جارٍ التوجيه إلى تسجيل الدخول…",
      });
      setSuccess(true);
      showToast({ type: "success", message: successMsg });
      redirectTimerRef.current = setTimeout(() => {
        navigate("/login", { replace: true });
      }, 1200);
    } catch (err: unknown) {
      setServerError(
        getApiErrorMessage(
          err,
          tr("auth_reset_failed", {
            fr: "Impossible de réinitialiser le mot de passe. Le lien est peut-être expiré.",
            en: "Could not reset your password. The reset link may have expired.",
            ar: "تعذر إعادة تعيين كلمة المرور. قد يكون الرابط منتهي الصلاحية.",
          })
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const submit = (e: FormEvent) => {
    setServerError(null);
    void handleSubmit(onValid)(e);
  };

  const toggleVisibilityLabel = (visible: boolean) =>
    visible
      ? tr("auth_hide_password", {
          fr: "Masquer le mot de passe",
          en: "Hide password",
          ar: "إخفاء كلمة المرور",
        })
      : tr("auth_show_password", {
          fr: "Afficher le mot de passe",
          en: "Show password",
          ar: "إظهار كلمة المرور",
        });

  return (
    <UnifiedAuthLayout
      title={tr("auth_reset_title", {
        fr: "Nouveau mot de passe",
        en: "Reset password",
        ar: "إعادة تعيين كلمة المرور",
      })}
      subtitle={tr("auth_reset_subtitle", {
        fr: "Définissez un nouveau mot de passe sécurisé pour votre compte Vaultis.",
        en: "Set a new secure password for your Vaultis account.",
        ar: "عيّن كلمة مرور جديدة وآمنة لحساب فولتيس الخاص بك.",
      })}
      type="login"
      mascotGreeting={tr("auth_reset_mascot", {
        fr: "Sécurisez votre accès",
        en: "Secure your access",
        ar: "أمّن وصولك",
      })}
    >
      <div className="w-full space-y-4">
        {serverError && (
          <Alert variant="danger" role="alert">
            {serverError}
          </Alert>
        )}

        {!success && !hasValidRecoveryContext && !serverError && (
          <Alert
            variant="warning"
            action={
              <Button to="/forgot-password" variant="outline" size="sm">
                {tr("auth_request_reset_link", {
                  fr: "Demander un lien",
                  en: "Request reset link",
                  ar: "طلب رابط جديد",
                })}
              </Button>
            }
          >
            {missingTokenGuidance}
          </Alert>
        )}

        {success ? (
          <div className="space-y-4">
            <Alert
              variant="success"
              role="status"
              title={tr("auth_reset_done_title", {
                fr: "Mot de passe mis à jour",
                en: "Password updated",
                ar: "تم تحديث كلمة المرور",
              })}
            >
              {tr("auth_reset_success", {
                fr: "Votre mot de passe a été mis à jour. Redirection vers la connexion…",
                en: "Your password has been updated. Redirecting to sign in…",
                ar: "تم تحديث كلمة المرور الخاصة بك. جارٍ التوجيه إلى تسجيل الدخول…",
              })}
            </Alert>

            <Button to="/login" variant="primary" size="md" block>
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
              {tr("auth_back_to_login", {
                fr: "Retour à la connexion",
                en: "Back to sign in",
                ar: "العودة إلى تسجيل الدخول",
              })}
            </Button>
          </div>
        ) : (
          <form noValidate onSubmit={submit} className="space-y-3.5">
            <TextField
              label={t("new_password")}
              icon={Lock}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              enterKeyHint="next"
              placeholder="••••••••"
              disabled={loading}
              {...field("password")}
              error={translateValidation(tr, errors.password?.message)}
              hint={tr("auth_password_min8", {
                fr: "8 caractères minimum.",
                en: "At least 8 characters.",
                ar: "8 أحرف على الأقل.",
              })}
              inputClassName="text-base sm:text-sm"
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={toggleVisibilityLabel(showPassword)}
                  className="grid h-8 w-8 max-md:h-10 max-md:w-10 max-md:-me-2 shrink-0 place-items-center rounded-lg text-[var(--muted)] transition hover:bg-[var(--surface-3)] hover:text-[var(--text)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </button>
              }
            />

            <TextField
              label={t("confirm_password")}
              icon={Lock}
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              enterKeyHint="go"
              placeholder="••••••••"
              disabled={loading}
              {...field("confirmPassword")}
              error={translateValidation(tr, errors.confirmPassword?.message)}
              inputClassName="text-base sm:text-sm"
              trailing={
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((s) => !s)}
                  aria-label={toggleVisibilityLabel(showConfirmPassword)}
                  className="grid h-8 w-8 max-md:h-10 max-md:w-10 max-md:-me-2 shrink-0 place-items-center rounded-lg text-[var(--muted)] transition hover:bg-[var(--surface-3)] hover:text-[var(--text)] cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden />
                  )}
                </button>
              }
            />

            <div className="flex flex-col gap-2.5 pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={loading}
                block
                className="min-h-[46px] rounded-xl text-sm font-bold tracking-wide shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition-all"
              >
                {loading
                  ? t("processing")
                  : tr("auth_reset_submit", {
                      fr: "Mettre à jour le mot de passe",
                      en: "Update password",
                      ar: "تحديث كلمة المرور",
                    })}
              </Button>

              <Button to="/login" variant="ghost" size="sm" block>
                <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
                {tr("auth_back_to_login", {
                  fr: "Retour à la connexion",
                  en: "Back to sign in",
                  ar: "العودة إلى تسجيل الدخول",
                })}
              </Button>
            </div>
          </form>
        )}
      </div>
    </UnifiedAuthLayout>
  );
}
