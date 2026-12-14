import { Link } from "react-router-dom";
import { ArrowLeft, Database, FileText, Lock, Moon, ShieldCheck, Sun, Trash2, UserCheck } from "lucide-react";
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

export default function PrivacyPolicyPage() {
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const tr = useTr();

  const sections = [
    {
      id: "collection",
      icon: Database,
      title: tr("legal_privacy_s1_title", {
        fr: "1. Données collectées & finalités",
        en: "1. Data Collected & Purpose",
        ar: "1. البيانات المجمعة والغرض منها",
      }),
      body: tr("legal_privacy_s1_body", {
        fr: "Vaultis SmartWallet collecte uniquement les données nécessaires à la gestion de votre portefeuille personnel : identifiant, nom complet, adresse e-mail, photo de profil optionnelle, soldes, transactions, budgets, objectifs et cartes virtuelles. Conformément au RGPD (UE) et à la loi organique tunisienne n° 2004-63 (INPDP), aucune donnée financière n'est revendue ni utilisée à des fins publicitaires.",
        en: "Vaultis SmartWallet collects only the data required to manage your personal wallet: username, full name, email address, optional profile photo, balances, transactions, budgets, goals, and virtual cards. In accordance with GDPR (EU) and Tunisian Organic Law No. 2004-63 (INPDP), no financial data is sold or used for advertising.",
        ar: "يجمع تطبيق فولتيس البيانات الضرورية فقط لإدارة محفظتك الشخصية: اسم المستخدم، الاسم الكامل، البريد الإلكتروني، صورة الملف الشخصي الاختيارية، الأرصدة، المعاملات، الميزانيات، الأهداف والبطاقات الافتراضية. وفقاً للائحة الأوروبية GDPR والقانون الأساسي التونسي عدد 63 لسنة 2004 (INPDP)، لا يتم بيع أي بيانات مالية أو استخدامها لأغراض إعلانية.",
      }),
    },
    {
      id: "storage",
      icon: Lock,
      title: tr("legal_privacy_s2_title", {
        fr: "2. Stockage local IndexedDB & synchronisation Cloud optionnelle",
        en: "2. Local IndexedDB Storage & Optional Cloud Sync",
        ar: "2. التخزين المحلي IndexedDB والمزامنة السحابية الاختيارية",
      }),
      body: tr("legal_privacy_s2_body", {
        fr: "Par défaut, Vaultis fonctionne en architecture Offline-First : vos écritures sont enregistrées localement dans le navigateur via IndexedDB (Dexie), isolées par identifiant propriétaire, et les mots de passe locaux sont dérivés via PBKDF2-SHA256. La synchronisation Cloud via Supabase ou votre propre instance n'est activée que si vous configurez ou connectez explicitement un projet Cloud (protégé par Row Level Security par utilisateur).",
        en: "By default, Vaultis operates with an Offline-First architecture: your records are stored locally in your browser via IndexedDB (Dexie), isolated per owner ID, and local passwords use PBKDF2-SHA256 derivation. Cloud synchronization via Supabase or your own self-hosted backend is only active when you explicitly sign in to or configure a cloud backend (enforced by per-user Row Level Security).",
        ar: "يعمل فولتيس افتراضياً ببنية العمل دون اتصال (Offline-First): تُحفظ بياناتك محلياً في المتصفح عبر IndexedDB (Dexie) مع عزل لكل مالك، وتُشتق كلمات المرور المحلية عبر PBKDF2-SHA256. لا تُفعّل المزامنة السحابية عبر Supabase أو الخادم الخاص بك إلا عند تسجيل الدخول أو إعداد الاتصال السحابي صراحةً مع عزل البيانات عبر RLS.",
      }),
    },
    {
      id: "retention",
      icon: ShieldCheck,
      title: tr("legal_privacy_s3_title", {
        fr: "3. Conservation, sécurité & télémétrie",
        en: "3. Retention, Security & Telemetry",
        ar: "3. الاحتفاظ بالبيانات والأمان والقياس",
      }),
      body: tr("legal_privacy_s3_body", {
        fr: "Vos données restent conservées tant que votre compte est actif. En mode local ou démo, elles résident exclusivement sur votre appareil jusqu'à la déconnexion, la suppression ou l'effacement du navigateur. Une télémétrie technique minimale (journal d'erreurs et Web Vitals en mémoire bornée) permet d'assurer la stabilité sans traceurs publicitaires ni cookies tiers.",
        en: "Your data is retained only as long as your account remains active. In local or demo mode, it resides exclusively on your device until you delete it or clear browser storage. Minimal technical telemetry (bounded in-memory error and Web Vitals diagnostics) is used strictly for reliability, with zero ad trackers or third-party marketing cookies.",
        ar: "يتم الاحتفاظ ببياناتك طالما بقي حسابك نشطاً. في الوضع المحلي أو التجريبي، تبقى البيانات على جهازك فقط حتى حذفها أو مسح بيانات المتصفح. تُستخدم قياسات تقنية محدودة (أخطاء التطبيق ومؤشرات الأداء في الذاكرة) لضمان الاستقرار فقط دون أي أدوات تتبع إعلانية.",
      }),
    },
    {
      id: "rights",
      icon: Trash2,
      title: tr("legal_privacy_s4_title", {
        fr: "4. Vos droits (accès, portabilité & suppression autonome)",
        en: "4. Your Rights (Access, Portability & Self-Service Deletion)",
        ar: "4. حقوقك (الوصول، النقل والحذف الذاتي)",
      }),
      body: tr("legal_privacy_s4_body", {
        fr: "Conformément aux articles 15 à 20 du RGPD et à la loi tunisienne 2004-63 (INPDP), vous disposez d'un droit d'accès, de rectification, d'exportation (CSV / PDF depuis Analytique) et d'effacement complet. Vous pouvez supprimer définitivement votre compte et purger vos données locales et Cloud à tout moment depuis Profil → Zone de danger → Supprimer mon compte.",
        en: "Under GDPR Articles 15–20 and Tunisian Law 2004-63 (INPDP), you have the right to access, rectify, export (CSV / PDF from Analytics), and erase your personal data. You can permanently delete your account and purge both local and cloud records at any time via Profile → Danger Zone → Delete account.",
        ar: "بموجب المواد 15 إلى 20 من GDPR والقانون التونسي عدد 63 لسنة 2004 (INPDP)، يحق لك الوصول إلى بياناتك وتعديلها وتصديرها (CSV / PDF من التحليلات) ومحو جميع بياناتك. يمكنك حذف حسابك نهائياً وتطهير بياناتك المحلية والسحابية في أي وقت عبر الملف الشخصي ← منطقة الخطر ← حذف الحساب.",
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
              to="/terms"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--text)]"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden />
              {tr("legal_terms_title", {
                fr: "Conditions d'utilisation",
                en: "Terms of Service",
                ar: "شروط الاستخدام",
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
            {tr("legal_privacy_badge", {
              fr: "RGPD · Loi Tunisienne INPDP 2004-63",
              en: "GDPR · Tunisian INPDP Law 2004-63",
              ar: "GDPR · القانون التونسي 2004-63",
            })}
          </p>
          <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">
            {tr("legal_privacy_title", {
              fr: "Politique de confidentialité",
              en: "Privacy Policy",
              ar: "سياسة الخصوصية",
            })}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
            {tr("legal_privacy_intro", {
              fr: "Chez Vaultis SmartWallet, la protection de vos données financières personnelles repose sur la souveraineté locale, la minimisation des données et un contrôle transparent de votre stockage.",
              en: "At Vaultis SmartWallet, protecting your personal financial data is built on local-first ownership, strict data minimization, and transparent storage control.",
              ar: "في محفظة فولتيس الذكية، ترتكز حماية بياناتك المالية الشخصية على الملكية المحلية للبيانات، وتقليل الجمع، والتحكم الشفاف في التخزين.",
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
