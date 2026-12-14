import { Link } from "react-router-dom";
import { ArrowLeft, FileText, Globe, Moon, ShieldAlert, ShieldCheck, Sun, Trash2, UserCheck } from "lucide-react";
import Logo from "../components/brand/Logo";
import { Card } from "../components/ui/Card";
import { useTr } from "../components/useTr";
import { useLanguage } from "../context/LanguageContext";
import { cn } from "../lib/cn";
import type { Language } from "../lib/i18n";
import { useTheme } from "../theme/ThemeProvider";

const LANGUAGES: { value: Language; label: string }[] = [
  { value: "fr", label: "FR" },
  { value: "en", label: "EN" },
  { value: "ar", label: "عربي" },
];

export default function TermsPage() {
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const tr = useTr();

  const sections = [
    {
      id: "scope",
      icon: FileText,
      title: tr("legal_terms_s1_title", {
        fr: "1. Objet du service",
        en: "1. Scope of Service",
        ar: "1. نطاق الخدمة",
      }),
      body: tr("legal_terms_s1_body", {
        fr: "Vaultis SmartWallet est une application de gestion budgétaire et de suivi financier personnel (TND, EUR, USD) fonctionnant en mode local hors-ligne, en mode démo ou avec un backend Cloud / API configuré par l'utilisateur. L'application ne constitue ni un établissement bancaire agréé ni un service de conseil financier réglementé.",
        en: "Vaultis SmartWallet is a personal budgeting and financial tracking application (TND, EUR, USD) operating in offline-first local mode, demo sandbox mode, or with a user-configured Cloud / API backend. The application is not a licensed bank or regulated financial advisory service.",
        ar: "تطبيق فولتيس هو أداة لإدارة الميزانية وتتبع الشؤون المالية الشخصية (بالدينار التونسي واليورو والدولار) يعمل محلياً دون اتصال أو في الوضع التجريبي أو عبر خادم سحابي مُعد من طرف المستخدم. التطبيق لا يمثل مؤسسة بنكية مرخصة ولا يقدم استشارات مالية منظمة.",
      }),
    },
    {
      id: "accounts",
      icon: ShieldCheck,
      title: tr("legal_terms_s2_title", {
        fr: "2. Responsabilité du compte & sécurité",
        en: "2. Account Responsibility & Security",
        ar: "2. مسؤولية الحساب والأمان",
      }),
      body: tr("legal_terms_s2_body", {
        fr: "Vous êtes responsable de la confidentialité de vos identifiants et de l'exactitude des montants saisis. En mode auto-hébergé ou Cloud personnalisé, l'administrateur du projet Supabase ou Spring Boot demeure responsable de sa configuration réseau et de ses politiques d'accès.",
        en: "You are responsible for safeguarding your credentials and ensuring the accuracy of entered amounts. When using a custom Cloud or self-hosted backend, the operator of that Supabase or Spring Boot instance remains responsible for network configuration and access policies.",
        ar: "أنت مسؤول عن سرية بيانات دخولك ودقة المبالغ المسجلة. عند استخدام الاستضافة الذاتية أو خادم سحابي مخصص، يظل مشغّل خادم Supabase أو Spring Boot مسؤولاً عن إعدادات الشبكة وسياسات الوصول.",
      }),
    },
    {
      id: "modes",
      icon: Globe,
      title: tr("legal_terms_s3_title", {
        fr: "3. Mode Démo, stockage local & disponibilité",
        en: "3. Demo Mode, Local Storage & Availability",
        ar: "3. الوضع التجريبي، التخزين المحلي والتوفر",
      }),
      body: tr("legal_terms_s3_body", {
        fr: "Le mode Démo propose des données fictives en lecture seule à des fins de découverte. En mode local autonome, la persistance dépend du stockage IndexedDB de votre navigateur ; pensez à exporter vos relevés régulièrement avant de réinitialiser votre appareil.",
        en: "Demo mode provides fictional read-only sandbox data for evaluation purposes. In standalone local mode, persistence relies on your browser's IndexedDB storage; please export your statements regularly before resetting your device.",
        ar: "يوفر الوضع التجريبي بيانات افتراضية للقراءة فقط لغرض التجربة. في الوضع المحلي المستقل، يعتمد حفظ البيانات على مساحة IndexedDB في متصفحك؛ يُنصح بتصدير كشوفاتك بانتظام قبل إعادة ضبط جهازك.",
      }),
    },
    {
      id: "termination",
      icon: Trash2,
      title: tr("legal_terms_s4_title", {
        fr: "4. Résiliation & suppression des données",
        en: "4. Termination & Data Deletion",
        ar: "4. إنهاء الخدمة وحذف البيانات",
      }),
      body: tr("legal_terms_s4_body", {
        fr: "Vous pouvez cesser d'utiliser le service et supprimer définitivement votre compte à tout moment depuis la section Profil → Zone de danger, ce qui entraîne l'effacement immédiat de vos données associées conformément à notre Politique de confidentialité.",
        en: "You may stop using the service and permanently delete your account at any time from Profile → Danger Zone, immediately purging associated records in accordance with our Privacy Policy.",
        ar: "يمكنك التوقف عن استخدام الخدمة وحذف حسابك نهائياً في أي وقت من خلال الملف الشخصي ← منطقة الخطر، مما يؤدي إلى مسح البيانات المرتبطة به فوراً وفقاً لسياسة الخصوصية.",
      }),
    },
    {
      id: "liability",
      icon: ShieldAlert,
      title: tr("legal_terms_s5_title", {
        fr: "5. Limitation de garantie",
        en: "5. Warranty Disclaimer",
        ar: "5. إخلاء المسؤولية عن الضمان",
      }),
      body: tr("legal_terms_s5_body", {
        fr: "Le service est fourni « en l'état », sans garantie de disponibilité continue ni d'adéquation à une obligation comptable ou fiscale officielle.",
        en: "The service is provided on an 'as is' basis without warranties of uninterrupted availability or fitness for official accounting or tax filings.",
        ar: "تُقدَّم الخدمة كما هي دون ضمان التوفر المستمر أو الملاءمة لأغراض المحاسبة الرسمية أو التصاريح الضريبية.",
      }),
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] transition-colors duration-300">
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Logo to="/" theme={theme === "dark" ? "dark" : "light"} />

          <div className="flex items-center gap-2">
            <div
              className="inline-flex items-center rounded-full border border-[var(--line)] bg-[var(--surface-2)] p-0.5"
              role="group"
              aria-label={t("nav_language")}
            >
              {LANGUAGES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={language === item.value}
                  onClick={() => setLanguage(item.value)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer",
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
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
            {tr("legal_back_home", {
              fr: "Retour à l'accueil",
              en: "Back to home",
              ar: "العودة إلى الرئيسية",
            })}
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/privacy"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--text)]"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              {tr("legal_privacy_title", {
                fr: "Politique de confidentialité",
                en: "Privacy Policy",
                ar: "سياسة الخصوصية",
              })}
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-ink)] transition hover:brightness-110"
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden />
              {tr("legal_create_account", {
                fr: "Créer un compte",
                en: "Create account",
                ar: "إنشاء حساب",
              })}
            </Link>
          </div>
        </div>

        <div className="mb-8 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent-text)]">
            {tr("legal_terms_badge", {
              fr: "Vaultis SmartWallet · Conditions Générales",
              en: "Vaultis SmartWallet · Terms",
              ar: "محفظة فولتيس · الشروط والأحكام",
            })}
          </p>
          <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">
            {tr("legal_terms_title", {
              fr: "Conditions générales d'utilisation",
              en: "Terms of Service",
              ar: "شروط الاستخدام",
            })}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
            {tr("legal_terms_intro", {
              fr: "Les présentes conditions définissent les modalités d'accès et d'utilisation de l'application Vaultis SmartWallet en mode local, démo ou connecté.",
              en: "These terms govern access to and use of the Vaultis SmartWallet application across local, demo, and cloud-connected modes.",
              ar: "تحدد هذه الشروط قواعد الوصول إلى تطبيق فولتيس واستخدامه في الوضع المحلي أو التجريبي أو المتصل بالسحابة.",
            })}
          </p>
        </div>

        <div className="space-y-4">
          {sections.map(({ id, icon: Icon, title, body }) => (
            <Card key={id}>
              <div className="flex items-start gap-3.5">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
                  <Icon className="h-5 w-5" aria-hidden />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[var(--text)]">{title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{body}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
