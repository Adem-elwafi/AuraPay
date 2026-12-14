import { useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import axios from "axios";
import { ArrowLeft, Mail } from "lucide-react";
import api from "../api/axiosConfig";
import { isDemoSession } from "../components/appEvents";
import UnifiedAuthLayout from "../components/layout/UnifiedAuthLayout";
import { Alert, Button, TextField } from "../components/ui";
import { useTr } from "../components/useTr";
import { useLanguage } from "../context/LanguageContext";
import { forgotPasswordSchema, translateValidation, type ForgotPasswordValues } from "../core/validation";
import { isLocalSession } from "../lib/localAuth";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export default function ForgotPasswordPage() {
  const { t } = useLanguage();
  const tr = useTr();

  const {
    register,
    handleSubmit,
    clearErrors,
    formState: { errors },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
    reValidateMode: "onSubmit",
    shouldFocusError: false,
  });

  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const onValid = async ({ email }: ForgotPasswordValues) => {
    const normalizedEmail = email.trim();
    const isDemoOrLocal = isDemoSession() || isLocalSession();

    setLoading(true);
    setServerError(null);

    try {
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) {
          throw error;
        }
        setSubmitted(true);
        return;
      }

      if (!isDemoOrLocal) {
        try {
          await api.post("/v1/auth/forgot-password", { email: normalizedEmail });
          setSubmitted(true);
          return;
        } catch (err: unknown) {
          if (axios.isAxiosError(err) && err.response?.status === 404) {
            // Non-enumerating: never expose whether the account exists or if the endpoint is absent
            setSubmitted(true);
            return;
          }
          throw err;
        }
      }

      // Demo / local mode: confirm cleanly without network calls
      setSubmitted(true);
    } catch {
      // Generic non-enumerating message so account existence is never leaked
      setServerError(
        tr("auth_forgot_error", {
          fr: "Impossible de traiter votre demande pour le moment. Veuillez réessayer plus tard.",
          en: "Unable to process your request right now. Please try again later.",
          ar: "تعذر معالجة طلبك حالياً. يرجى المحاولة مرة أخرى لاحقاً.",
        })
      );
    } finally {
      setLoading(false);
    }
  };

  const submit = (e: FormEvent) => {
    setServerError(null);
    void handleSubmit(onValid)(e);
  };

  return (
    <UnifiedAuthLayout
      title={tr("auth_forgot_title", {
        fr: "Mot de passe oublié",
        en: "Forgot password",
        ar: "نسيت كلمة المرور",
      })}
      subtitle={tr("auth_forgot_subtitle", {
        fr: "Saisissez votre adresse e-mail pour recevoir les instructions de réinitialisation.",
        en: "Enter your email address to receive password reset instructions.",
        ar: "أدخل بريدك الإلكتروني لتلقي تعليمات إعادة تعيين كلمة المرور.",
      })}
      type="login"
      mascotGreeting={tr("auth_forgot_mascot", {
        fr: "Récupération sécurisée",
        en: "Secure recovery",
        ar: "استعادة آمنة",
      })}
    >
      <div className="w-full space-y-4">
        {serverError && (
          <Alert variant="danger" role="alert">
            {serverError}
          </Alert>
        )}

        {submitted ? (
          <div className="space-y-4">
            <Alert
              variant="success"
              role="status"
              title={tr("auth_forgot_sent_title", {
                fr: "Instructions envoyées",
                en: "Instructions sent",
                ar: "تم إرسال التعليمات",
              })}
            >
              {tr("auth_forgot_sent_body", {
                fr: "Si un compte correspond à cette adresse e-mail, vous recevrez sous peu un lien pour réinitialiser votre mot de passe.",
                en: "If an account matches this email address, you will receive a password reset link shortly.",
                ar: "إذا كان هناك حساب مطابق لهذا البريد الإلكتروني، فستتلقى رابط إعادة تعيين كلمة المرور قريباً.",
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
          <form noValidate onSubmit={submit} className="space-y-4">
            <TextField
              label={t("email")}
              icon={Mail}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="send"
              placeholder="adem@exemple.com"
              disabled={loading}
              {...register("email", {
                onChange: () => {
                  clearErrors("email");
                  setServerError(null);
                },
              })}
              error={translateValidation(tr, errors.email?.message)}
              inputClassName="text-base sm:text-sm"
            />

            <div className="flex flex-col gap-2.5 pt-1">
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
                  : tr("auth_forgot_submit", {
                      fr: "Envoyer le lien de réinitialisation",
                      en: "Send reset link",
                      ar: "إرسال رابط إعادة التعيين",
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
