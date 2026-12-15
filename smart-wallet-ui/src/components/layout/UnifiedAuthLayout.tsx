import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Moon, ShieldCheck, Sun } from "lucide-react";
import Logo from "../brand/Logo";
import VaultisMascot from "../brand/VaultisMascot";
import {
  FintechStatsCorner,
  FintechCashFlowCorner,
  FintechBankPattern,
} from "../brand/FintechBackgroundDecor";
import { useTheme } from "../../theme/ThemeProvider";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { useTr } from "../useTr";
import type { Language } from "../../lib/i18n";
import { cn } from "../../lib/cn";

interface UnifiedAuthLayoutProps {
  title: string;
  subtitle?: string;
  type: "login" | "register";
  mascotGreeting?: string;
  children: ReactNode;
}

const LANGUAGES: { value: Language; label: string }[] = [
  { value: "fr", label: "FR" },
  { value: "en", label: "EN" },
  { value: "ar", label: "عربي" },
];

export default function UnifiedAuthLayout({
  title,
  subtitle,
  type,
  mascotGreeting,
  children,
}: UnifiedAuthLayoutProps) {
  const isLogin = type === "login";
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { showToast } = useToast();
  const tr = useTr();

  const handleSocialClick = (provider: string) => {
    showToast({
      type: "info",
      message: tr("auth_social_soon", {
        fr: `La connexion OAuth ${provider} arrive bientôt. Utilisez vos identifiants ou la Démo interactive.`,
        en: `${provider} OAuth sign-in is coming soon. Use your credentials or the interactive Demo.`,
        ar: `تسجيل الدخول عبر ${provider} قريباً. استخدم بياناتك أو العرض التجريبي المباشر.`,
      }),
    });
  };

  const renderControls = (variant: "mobile" | "desktop") => (
    <div className="flex items-center gap-2">
      <div
        className="inline-flex items-center rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-0.5"
        role="group"
        aria-label={t("nav_language")}
      >
        {LANGUAGES.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setLanguage(item.value)}
            className={cn(
              "rounded-md px-2.5 text-[11px] font-semibold transition cursor-pointer",
              variant === "mobile" ? "py-1.5" : "py-1",
              language === item.value
                ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={toggleTheme}
        aria-label={t("nav_theme_toggle")}
        title={t("nav_theme_toggle")}
        className={cn(
          "grid shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer",
          variant === "mobile" ? "h-9 w-9" : "h-8 w-8"
        )}
      >
        {theme === "dark" ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
      </button>
    </div>
  );

  return (
    <div className="relative min-h-dvh w-full bg-[var(--bg)] md:bg-[var(--bg-2)] text-[var(--text)] flex flex-col md:items-center md:justify-center p-0 md:p-6 lg:p-8 overflow-x-hidden selection:bg-[var(--accent-25)] selection:text-[var(--text)] transition-[background-color,color] duration-300">
      {/* Artistic background accents (desktop only) */}
      <div className="hidden md:block">
        <FintechCashFlowCorner className="fixed bottom-0 start-0 w-[480px] lg:w-[540px] z-0 text-[var(--accent)] opacity-70 dark:opacity-40" />
        <FintechStatsCorner className="fixed top-0 end-0 w-[480px] lg:w-[540px] z-0 text-[var(--accent)] opacity-70 dark:opacity-40" />
      </div>

      {/* Full-bleed screen on mobile, Precision Fintech split card from md up */}
      <div className="relative z-10 w-full flex-1 md:flex-initial md:max-w-[980px] min-h-dvh md:min-h-[min(600px,calc(100dvh-2rem))] bg-[var(--bg)] md:bg-[var(--surface)] rounded-none md:rounded-2xl border-0 md:border md:border-[var(--line-strong)] shadow-none md:shadow-[var(--shadow-elevated)] overflow-hidden flex flex-col md:flex-row">
        {/* Left Section: flat Wefha frame brand panel (desktop only) */}
        <section className="relative hidden md:flex md:w-[44%] lg:w-[42%] bg-[var(--frame-bg)] text-[var(--frame-text)] p-9 [@media(max-height:760px)]:p-6 flex-col justify-between items-center text-center overflow-hidden">
          <FintechBankPattern className="z-0" />

          <div className="relative z-10 w-full flex items-center justify-between gap-2">
            <Logo to="/" theme="dark" />
            <span className="hidden sm:inline-block text-[10px] font-semibold tracking-wider text-[var(--frame-muted)] uppercase px-2.5 py-1 rounded-md bg-[var(--frame-surface)] border border-[var(--frame-border)]">
              {tr("auth_private_banking", {
                fr: "Banque Privée",
                en: "Private Banking",
                ar: "خدمات بنكية خاصة",
              })}
            </span>
          </div>

          <div className="relative z-10 my-auto py-5 sm:py-6 flex flex-col items-center max-w-xs">
            {isLogin ? (
              <>
                <h2 className="text-2xl sm:text-[30px] font-bold text-[var(--frame-text)] tracking-tight leading-tight">
                  {tr("auth_panel_login_title", {
                    fr: "Bonjour !",
                    en: "Hello!",
                    ar: "مرحباً!",
                  })}
                </h2>
                <p className="mt-2 text-xs sm:text-sm text-[var(--frame-muted)] leading-relaxed font-normal">
                  {tr("auth_panel_login_sub", {
                    fr: "Entrez vos coordonnées et découvrez nos services financiers nouvelle génération.",
                    en: "Enter your credentials to access next-generation personal wealth management.",
                    ar: "أدخل بياناتك واكتشف خدماتنا المالية من الجيل الجديد.",
                  })}
                </p>
              </>
            ) : (
              <>
                <h2 className="text-2xl sm:text-[30px] font-bold text-[var(--frame-text)] tracking-tight leading-tight">
                  {tr("auth_panel_register_title", {
                    fr: "Ravi de vous revoir !",
                    en: "Welcome Back!",
                    ar: "أهلاً بعودتك!",
                  })}
                </h2>
                <p className="mt-2 text-xs sm:text-sm text-[var(--frame-muted)] leading-relaxed font-normal">
                  {tr("auth_panel_register_sub", {
                    fr: "Pour rester connecté avec nous, connectez-vous avec vos identifiants personnels.",
                    en: "Already have an account? Sign in with your personal credentials.",
                    ar: "هل لديك حساب بالفعل؟ سجّل الدخول ببياناتك الشخصية.",
                  })}
                </p>
              </>
            )}

            <div className="my-4 sm:my-5 [@media(max-height:760px)]:my-2 flex items-center justify-center">
              <VaultisMascot
                greeting={
                  mascotGreeting ||
                  (isLogin
                    ? tr("auth_mascot_welcome", { fr: "Bienvenue !", en: "Welcome!", ar: "أهلاً بك!" })
                    : tr("auth_mascot_back", { fr: "Ravi de vous revoir !", en: "Good to see you!", ar: "سعداء بعودتك!" }))
                }
                className="w-full max-w-[210px] sm:max-w-[235px] [@media(max-height:760px)]:max-w-[150px] h-auto"
              />
            </div>

            {isLogin ? (
              <Link
                to="/register"
                className="inline-flex items-center justify-center px-10 py-3 rounded-lg border border-[var(--frame-border)] text-[var(--frame-text)] text-xs sm:text-sm font-semibold uppercase tracking-wider hover:bg-[var(--frame-active-bg)] hover:text-[var(--frame-active-ink)] transition-colors duration-200 active:scale-95"
              >
                {t("register_button")}
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-10 py-3 rounded-lg border border-[var(--frame-border)] text-[var(--frame-text)] text-xs sm:text-sm font-semibold uppercase tracking-wider hover:bg-[var(--frame-active-bg)] hover:text-[var(--frame-active-ink)] transition-colors duration-200 active:scale-95"
              >
                {t("login_button")}
              </Link>
            )}
          </div>

          <div className="relative z-10 text-[11px] text-[var(--frame-muted)] flex items-center gap-1.5 pt-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>JWT · Row Level Security · Offline-First</span>
          </div>
        </section>

        {/* Right Section: Full-Bleed Mobile / Desktop Surface Panel */}
        <section className="relative w-full flex-1 md:flex-initial md:w-[56%] lg:w-[58%] bg-[var(--bg)] md:bg-[var(--surface)] flex flex-col text-[var(--text)]">
          {/* Compact Mobile Header Bar */}
          <header className="md:hidden flex items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+0.875rem)] pb-3 border-b border-[var(--line)] bg-[var(--bg)]">
            <div className="flex items-center gap-2">
              <Link
                to="/"
                aria-label={tr("auth_back_home", {
                  fr: "Retour à l'accueil",
                  en: "Back to home",
                  ar: "العودة إلى الصفحة الرئيسية",
                })}
                className="grid h-9 w-9 -ms-1.5 shrink-0 place-items-center rounded-lg text-[var(--muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              >
                <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </Link>
              <Logo to="/" theme={theme === "dark" ? "dark" : "light"} compact />
            </div>

            {renderControls("mobile")}
          </header>

          <div className="flex-1 flex flex-col px-5 pt-6 pb-[calc(env(safe-area-inset-bottom)+2rem)] md:p-10 lg:p-12 [@media(max-height:760px)]:md:p-6">
            {/* Desktop Top-End Language & Theme Controls */}
            <div className="hidden md:flex w-full items-center justify-end mb-4">
              {renderControls("desktop")}
            </div>

            <div className="w-full max-w-md md:max-w-[390px] mx-auto my-auto flex flex-col items-stretch md:items-center">
              <h1 className="text-2xl sm:text-[28px] lg:text-[32px] font-bold md:font-extrabold text-[var(--text)] md:text-[var(--text)] tracking-tight text-start md:text-center">
                {title}
              </h1>

              <p className="mt-1.5 mb-6 md:mb-5 text-sm text-[var(--muted)] text-start md:text-center leading-snug">
                {subtitle ||
                  (isLogin
                    ? tr("auth_mobile_login_sub", {
                        fr: "Accédez à votre espace Vaultis en toute sécurité.",
                        en: "Sign in to your Vaultis workspace securely.",
                        ar: "سجّل الدخول إلى مساحة فولتيس الخاصة بك بأمان.",
                      })
                    : tr("auth_mobile_register_sub", {
                        fr: "Créez votre compte Vaultis en quelques secondes.",
                        en: "Create your Vaultis account in seconds.",
                        ar: "أنشئ حساب فولتيس الخاص بك في ثوانٍ.",
                      }))}
              </p>

              {/* Form Slot — immediately above the fold */}
              <div className="w-full">{children}</div>

              {/* Subtle Divider */}
              <div className="my-5 flex w-full items-center gap-3">
                <span className="h-px flex-1 bg-[var(--line)]" aria-hidden="true" />
                <span className="text-xs font-medium text-[var(--muted)]">
                  {tr("auth_or_divider", {
                    fr: "ou",
                    en: "or",
                    ar: "أو",
                  })}
                </span>
                <span className="h-px flex-1 bg-[var(--line)]" aria-hidden="true" />
              </div>

              {/* Flat OAuth Buttons Row */}
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSocialClick("Google")}
                  title={tr("auth_google", { fr: "Continuer avec Google", en: "Continue with Google", ar: "المتابعة باستخدام Google" })}
                  aria-label={tr("auth_google", { fr: "Continuer avec Google", en: "Continue with Google", ar: "المتابعة باستخدام Google" })}
                  className="w-11 h-11 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] hover:border-[var(--accent)] transition-[color,background-color,border-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] flex items-center justify-center cursor-pointer active:scale-95"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden>
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => handleSocialClick("Microsoft")}
                  title={tr("auth_microsoft", { fr: "Continuer avec Microsoft", en: "Continue with Microsoft", ar: "المتابعة باستخدام Microsoft" })}
                  aria-label={tr("auth_microsoft", { fr: "Continuer avec Microsoft", en: "Continue with Microsoft", ar: "المتابعة باستخدام Microsoft" })}
                  className="w-11 h-11 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] hover:border-[var(--accent)] transition-[color,background-color,border-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] flex items-center justify-center cursor-pointer active:scale-95"
                >
                  <svg className="h-4 w-4" viewBox="0 0 23 23" aria-hidden>
                    <path fill="#f35325" d="M1 1h10v10H1z" />
                    <path fill="#81bc06" d="M12 1h10v10H12z" />
                    <path fill="#05a6f0" d="M1 12h10v10H1z" />
                    <path fill="#ffba08" d="M12 12h10v10H12z" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => handleSocialClick("GitHub")}
                  title={tr("auth_github", { fr: "Continuer avec GitHub", en: "Continue with GitHub", ar: "المتابعة باستخدام GitHub" })}
                  aria-label={tr("auth_github", { fr: "Continuer avec GitHub", en: "Continue with GitHub", ar: "المتابعة باستخدام GitHub" })}
                  className="w-11 h-11 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] hover:border-[var(--accent)] text-[var(--text)] transition-[color,background-color,border-color,transform] flex items-center justify-center cursor-pointer active:scale-95"
                >
                  <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                    />
                  </svg>
                </button>
              </div>

              {/* Mobile Switch Link */}
              <div className="mt-5 text-center text-sm text-[var(--muted)] md:hidden">
                {isLogin ? (
                  <span>
                    {tr("auth_no_account", {
                      fr: "Pas encore de compte ?",
                      en: "Don't have an account?",
                      ar: "ليس لديك حساب؟",
                    })}{" "}
                    <Link
                      to="/register"
                      className="inline-block py-1.5 font-bold text-[var(--accent-text)] transition hover:underline"
                    >
                      {tr("auth_create_account", {
                        fr: "Créer un compte",
                        en: "Create account",
                        ar: "إنشاء حساب",
                      })}
                    </Link>
                  </span>
                ) : (
                  <span>
                    {tr("auth_already_member", {
                      fr: "Déjà membre Vaultis ?",
                      en: "Already a Vaultis member?",
                      ar: "هل لديك حساب بالفعل؟",
                    })}{" "}
                    <Link
                      to="/login"
                      className="inline-block py-1.5 font-bold text-[var(--accent-text)] transition hover:underline"
                    >
                      {t("login_button")}
                    </Link>
                  </span>
                )}
              </div>

              <p className="mt-4 text-center text-[11px] text-[var(--subtle)]">
                {tr("auth_legal_note", {
                  fr: "En continuant, vous acceptez les Conditions et la Confidentialité.",
                  en: "By continuing, you agree to the Terms and Privacy Policy.",
                  ar: "بالمتابعة، فإنك توافق على الشروط وسياسة الخصوصية.",
                })}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
