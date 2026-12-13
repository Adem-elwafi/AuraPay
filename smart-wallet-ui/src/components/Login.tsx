import { useState, type FormEvent, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, AlertCircle, Sparkles } from "lucide-react";
import { getApiErrorMessage } from "../api/axiosConfig";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useLanguage } from "../context/LanguageContext";
import { useTr } from "./useTr";
import Button from "./ui/Button";
import TextField from "./ui/TextField";

const REMEMBER_KEY = "vaultis_remembered_user";
const LEGACY_REMEMBER_KEY = "smartwallet_remembered_user";

function readRememberedUser(): string {
  try {
    return localStorage.getItem(REMEMBER_KEY) || localStorage.getItem(LEGACY_REMEMBER_KEY) || "";
  } catch {
    return "";
  }
}

// Autofocus only from md up: on phones it opens the keyboard over the screen on load
function isDesktopViewport(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(min-width: 768px)").matches;
}

export default function Login() {
  const navigate = useNavigate();
  const { login, enterDemoMode } = useAuth();
  const { showToast } = useToast();
  const { t } = useLanguage();
  const tr = useTr();

  const [form, setForm] = useState(() => ({
    identifier: readRememberedUser(),
    password: "",
    remember: true,
  }));
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const update = (key: "identifier" | "password" | "remember") => (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key as "identifier" | "password"]) {
      setErrors((er) => ({ ...er, [key]: undefined }));
    }
    if (serverError) setServerError(null);
  };

  const validate = () => {
    const next: { identifier?: string; password?: string } = {};
    const id = form.identifier.trim();
    if (!id) {
      next.identifier = tr("auth_identifier_required", {
        fr: "Saisissez votre nom d'utilisateur ou e-mail.",
        en: "Enter your username or email.",
        ar: "أدخل اسم المستخدم أو البريد الإلكتروني.",
      });
    }
    if (!form.password) {
      next.password = tr("auth_password_required", {
        fr: "Saisissez votre mot de passe.",
        en: "Enter your password.",
        ar: "أدخل كلمة المرور.",
      });
    } else if (form.password.length < 4) {
      next.password = tr("auth_password_min4", {
        fr: "Le mot de passe doit comporter au moins 4 caractères.",
        en: "Password must be at least 4 characters.",
        ar: "يجب أن تتكون كلمة المرور من 4 أحرف على الأقل.",
      });
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (!validate()) return;

    setLoading(true);

    try {
      if (form.remember) {
        localStorage.setItem(REMEMBER_KEY, form.identifier.trim());
      } else {
        localStorage.removeItem(REMEMBER_KEY);
        localStorage.removeItem(LEGACY_REMEMBER_KEY);
      }

      await login({
        username: form.identifier.trim(),
        password: form.password,
      });

      navigate("/dashboard");
    } catch (err: unknown) {
      console.error("Erreur de connexion", err);
      setServerError(
        getApiErrorMessage(
          err,
          tr("auth_login_failed", {
            fr: "Identifiants incorrects ou session impossible à démarrer. Veuillez réessayer.",
            en: "Invalid credentials or unable to start session. Please try again.",
            ar: "بيانات الدخول غير صحيحة أو تعذر بدء الجلسة.",
          })
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setServerError(null);
    setLoading(true);
    try {
      await enterDemoMode();
      navigate("/dashboard");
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

      <form noValidate onSubmit={handleSubmit} className="space-y-3.5">
        <TextField
          label={tr("auth_identifier_label", {
            fr: "Nom d'utilisateur ou e-mail",
            en: "Username or email",
            ar: "اسم المستخدم أو البريد الإلكتروني",
          })}
          icon={Mail}
          type="text"
          inputMode="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="ex: adem_dev ou adem@smartwallet.com"
          value={form.identifier}
          onChange={update("identifier")}
          error={errors.identifier}
          inputClassName="text-base sm:text-sm"
          autoFocus={isDesktopViewport()}
        />

        <TextField
          label={t("password")}
          icon={Lock}
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          enterKeyHint="go"
          placeholder="••••••••"
          value={form.password}
          onChange={update("password")}
          error={errors.password}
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

        <div className="flex items-center justify-between pt-0.5">
          <label className="flex cursor-pointer select-none items-center gap-2 max-md:py-2 text-xs text-[var(--muted)] transition hover:text-[var(--text)]">
            <input
              type="checkbox"
              checked={form.remember}
              onChange={update("remember")}
              className="h-3.5 w-3.5 rounded border-[var(--line-strong)] accent-[var(--accent)] cursor-pointer"
            />
            {tr("auth_remember_me", {
              fr: "Se souvenir de moi",
              en: "Remember me",
              ar: "تذكرني",
            })}
          </label>
          <button
            type="button"
            onClick={() =>
              showToast({
                type: "info",
                message: tr("auth_forgot_support", {
                  fr: "Veuillez contacter le support Vaultis pour réinitialiser vos accès.",
                  en: "Please contact Vaultis support to reset your access credentials.",
                  ar: "يرجى الاتصال بدعم فولتيس لإعادة تعيين بيانات الوصول الخاصة بك.",
                }),
              })
            }
            className="max-md:py-2 text-xs font-medium text-[var(--muted)] hover:text-[var(--accent-text)] transition cursor-pointer"
          >
            {tr("auth_forgot_password", {
              fr: "Mot de passe oublié ?",
              en: "Forgot password?",
              ar: "نسيت كلمة المرور؟",
            })}
          </button>
        </div>

        <div className="flex justify-center pt-3">
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={loading}
            className="min-h-[46px] w-full sm:w-auto px-10 rounded-xl bg-[#10b981] hover:bg-[#059669] text-white text-sm font-bold tracking-wide shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition-all"
          >
            {loading ? t("processing") : t("login_button")}
          </Button>
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={handleDemo}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] w-full sm:w-auto rounded-xl border border-[var(--accent-30)] bg-[var(--accent-soft)] px-5 py-2 text-xs font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-20)] cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {t("home_cta_demo")}
          </button>
        </div>
      </form>
    </div>
  );
}

export { Login };
