import { useState, type FormEvent, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff, Lock, Mail, User, UserCheck, AlertCircle } from "lucide-react";
import api, { getApiErrorMessage } from "../api/axiosConfig";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { LOCAL_MODE_MESSAGE, isBackendUnavailable, registerLocalAccount } from "../lib/localAuth";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useTr } from "./useTr";
import Button from "./ui/Button";
import TextField from "./ui/TextField";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,30}$/;

// Autofocus only from md up: on phones it opens the keyboard over the screen on load
function isDesktopViewport(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(min-width: 768px)").matches;
}

export default function Register() {
  const navigate = useNavigate();
  const { loginLocal, loginSuccess } = useAuth();
  const { t } = useLanguage();
  const tr = useTr();

  const [form, setForm] = useState({
    username: "",
    fullName: "",
    email: "",
    password: "",
    acceptTerms: true,
  });

  const [errors, setErrors] = useState<{
    username?: string;
    fullName?: string;
    email?: string;
    password?: string;
    acceptTerms?: string;
  }>({});

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const update = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) {
      setErrors((er) => ({ ...er, [key]: undefined }));
    }
    if (serverError) setServerError(null);
  };

  const validate = () => {
    const next: typeof errors = {};

    const u = form.username.trim();
    if (!u) {
      next.username = tr("auth_username_required", {
        fr: "Nom d'utilisateur requis.",
        en: "Username is required.",
        ar: "اسم المستخدم مطلوب.",
      });
    } else if (!USERNAME_RE.test(u)) {
      next.username = tr("auth_username_invalid", {
        fr: "3 à 30 caractères (lettres, chiffres, tirets ou underscores).",
        en: "3 to 30 characters (letters, numbers, hyphens, or underscores).",
        ar: "3 إلى 30 حرفًا (أحرف أو أرقام أو شرطات).",
      });
    }

    const em = form.email.trim();
    if (!em) {
      next.email = tr("auth_email_required", {
        fr: "Adresse e-mail requise.",
        en: "Email address is required.",
        ar: "البريد الإلكتروني مطلوب.",
      });
    } else if (!EMAIL_RE.test(em)) {
      next.email = tr("auth_email_invalid", {
        fr: "Format d’e-mail invalide (ex. contact@exemple.com).",
        en: "Invalid email format (e.g. contact@example.com).",
        ar: "صيغة البريد الإلكتروني غير صالحة.",
      });
    }

    if (form.fullName && form.fullName.trim().length < 2) {
      next.fullName = tr("auth_fullname_min2", {
        fr: "Le nom complet doit comporter au moins 2 caractères.",
        en: "Full name must be at least 2 characters.",
        ar: "يجب أن يحتوي الاسم الكامل على حرفين على الأقل.",
      });
    }

    if (!form.password) {
      next.password = tr("auth_password_required", {
        fr: "Mot de passe requis.",
        en: "Password is required.",
        ar: "كلمة المرور مطلوبة.",
      });
    } else if (form.password.length < 8) {
      next.password = tr("auth_password_min8", {
        fr: "8 caractères minimum.",
        en: "At least 8 characters.",
        ar: "8 أحرف على الأقل.",
      });
    }

    if (!form.acceptTerms) {
      next.acceptTerms = tr("auth_terms_required", {
        fr: "Veuillez accepter les conditions générales.",
        en: "Please accept the terms and conditions.",
        ar: "يرجى قبول الشروط والأحكام.",
      });
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setSuccessMessage(null);

    if (!validate()) return;

    setLoading(true);

    try {
      if (isSupabaseConfigured && supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: form.email.trim(),
          password: form.password,
          options: {
            emailRedirectTo: `${window.location.origin}/login`,
            data: {
              username: form.username.trim(),
              full_name: form.fullName.trim() || form.username.trim(),
            },
          },
        });
        if (error) {
          throw new Error(error.message);
        }
        if (data.session) {
          localStorage.setItem("sw_supabase_uid", data.session.user.id);
          await loginSuccess(data.session.access_token);
          setSuccessMessage(
            tr("auth_register_auto_login", {
              fr: "Compte créé et connecté ! Redirection vers votre espace…",
              en: "Account created and signed in! Opening your dashboard…",
              ar: "تم إنشاء الحساب وتسجيل الدخول! جارٍ فتح لوحة التحكم…",
            })
          );
          setTimeout(() => navigate("/dashboard", { replace: true }), 800);
          return;
        }
        setSuccessMessage(
          tr("auth_register_confirm_email", {
            fr: "Compte créé ! Vérifiez votre boîte e-mail pour confirmer votre adresse avant de vous connecter.",
            en: "Account created! Check your email inbox to confirm your address before signing in.",
            ar: "تم إنشاء الحساب! تحقق من بريدك الإلكتروني لتأكيد عنوانك قبل تسجيل الدخول.",
          })
        );
        return;
      } else {
        const payload = {
          username: form.username.trim(),
          email: form.email.trim(),
          password: form.password,
          ...(form.fullName.trim() ? { fullName: form.fullName.trim() } : {}),
        };
        try {
          await api.post("/v1/auth/register", payload);
        } catch (err: unknown) {
          if (!isBackendUnavailable(err)) throw err;
          // Ni Supabase ni Spring Boot : mode local autonome
          const account = await registerLocalAccount(payload);
          await loginLocal(account);
          setSuccessMessage(LOCAL_MODE_MESSAGE);
          setTimeout(() => navigate("/dashboard", { replace: true }), 1500);
          return;
        }
      }

      setSuccessMessage(
        tr("auth_register_success", {
          fr: "Compte créé avec succès ! Redirection vers la connexion…",
          en: "Account created successfully! Redirecting to login…",
          ar: "تم إنشاء الحساب بنجاح! جارٍ التوجيه لتسجيل الدخول…",
        })
      );

      setTimeout(() => {
        navigate("/login");
      }, 1200);
    } catch (err: unknown) {
      console.error("Erreur inscription", err);
      setServerError(
        getApiErrorMessage(
          err,
          tr("auth_register_failed", {
            fr: "Une erreur est survenue lors de l'inscription. Vérifiez les informations saisies.",
            en: "An error occurred during registration. Please check your details.",
            ar: "حدث خطأ أثناء التسجيل. يرجى التحقق من البيانات المدخلة.",
          })
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full">
      {serverError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-[var(--negative-15)] px-3.5 py-2.5 text-xs text-[var(--negative)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[var(--negative)]" aria-hidden />
          <span className="leading-relaxed">{serverError}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2.5 rounded-xl border border-[var(--accent-30)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-text)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden />
          <span className="font-medium">{successMessage}</span>
        </div>
      )}

      <form noValidate onSubmit={handleSubmit} className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <TextField
            label={t("username")}
            icon={User}
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            placeholder="adem_dev"
            value={form.username}
            onChange={update("username")}
            error={errors.username}
            inputClassName="text-base sm:text-sm"
            autoFocus={isDesktopViewport()}
          />

          <TextField
            label={t("full_name")}
            icon={UserCheck}
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            placeholder="Adem Larbi"
            value={form.fullName}
            onChange={update("fullName")}
            error={errors.fullName}
            inputClassName="text-base sm:text-sm"
          />
        </div>

        <TextField
          label={t("email")}
          icon={Mail}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="adem@exemple.com"
          value={form.email}
          onChange={update("email")}
          error={errors.email}
          inputClassName="text-base sm:text-sm"
        />

        <TextField
          label={t("password")}
          icon={Lock}
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          enterKeyHint="go"
          placeholder="••••••••"
          value={form.password}
          onChange={update("password")}
          error={errors.password}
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
              aria-label={
                showPassword
                  ? tr("auth_hide_password", {
                      fr: "Masquer le mot de passe",
                      en: "Hide password",
                      ar: "إخفاء كلمة المرور",
                    })
                  : tr("auth_show_password", {
                      fr: "Afficher le mot de passe",
                      en: "Show password",
                      ar: "إظهار كلمة المرور",
                    })
              }
              className="grid h-8 w-8 max-md:h-10 max-md:w-10 max-md:-me-2 shrink-0 place-items-center rounded-lg text-[var(--muted)] transition hover:bg-[var(--surface-3)] hover:text-[var(--text)] cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            </button>
          }
        />

        <div className="pt-0.5">
          <label className="flex cursor-pointer select-none items-start gap-2 max-md:py-1.5 max-md:text-xs text-[11px] text-[var(--muted)]">
            <input
              type="checkbox"
              checked={form.acceptTerms}
              onChange={update("acceptTerms")}
              className="mt-0.5 h-3.5 w-3.5 rounded border-[var(--line-strong)] accent-[var(--accent)] cursor-pointer"
            />
            <span>
              {tr("auth_accept_terms_prefix", {
                fr: "J'accepte les ",
                en: "I accept the ",
                ar: "أوافق على ",
              })}
              <span className="text-[var(--accent-text)] font-medium">
                {tr("auth_terms_link", {
                  fr: "conditions générales",
                  en: "terms of service",
                  ar: "الشروط والأحكام",
                })}
              </span>
              {tr("auth_terms_and", { fr: " et la ", en: " and ", ar: " و" })}
              <span className="text-[var(--accent-text)] font-medium">
                {tr("auth_privacy_link", {
                  fr: "politique de confidentialité",
                  en: "privacy policy",
                  ar: "سياسة الخصوصية",
                })}
              </span>
              .
            </span>
          </label>
          {errors.acceptTerms && <p className="mt-1 text-[11px] text-[var(--negative)]">{errors.acceptTerms}</p>}
        </div>

        <div className="flex justify-center pt-2">
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={loading}
            className="min-h-[46px] w-full sm:w-auto px-10 rounded-xl bg-[#10b981] hover:bg-[#059669] text-white text-sm font-bold tracking-wide shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition-all"
          >
            {loading ? t("processing") : t("register_button")}
          </Button>
        </div>
      </form>
    </div>
  );
}

export { Register };
