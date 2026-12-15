import { useState, useRef, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Plus,
  Minus,
  Search,
  ShieldCheck,
  Zap,
  CalendarClock,
  Menu,
  X,
  Signal,
  Wifi,
  BatteryFull,
  History,
  LayoutDashboard,
  LayoutGrid,
  Target,
  BarChart3,
  Check,
  Send,
  Lock,
  Play,
} from 'lucide-react'
import Logo from '../components/brand/Logo'
import { useTr } from '../components/useTr'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import type { Language } from '../lib/i18n'

// ScrollTrigger is registered later, inside the desktop media query only:
// registering it attaches scroll listeners, which phones and tablets must not pay for.
if (typeof window !== 'undefined') {
  gsap.registerPlugin(useGSAP)
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */
const LANGUAGES: Language[] = ['fr', 'en', 'ar']

/** Showcase amount in Tunisian dinars (3 decimals). */
const showcaseAmount = (language: Language, units: string, millimes: string) => {
  if (language === 'en') return `${units.replace(' ', ',')}.${millimes} DT`
  return `${units},${millimes} ${language === 'ar' ? 'د.ت' : 'DT'}`
}

/** "1–31 December 2026" in the active language, Latin digits everywhere. */
const periodLine = (language: Language) => {
  const now = new Date()
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const locale = language === 'ar' ? 'ar-TN-u-nu-latn' : language === 'fr' ? 'fr-FR' : 'en-GB'
  const monthYear = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(now)
  return `1–${last} ${monthYear}`
}

const scrollToSection = (e: MouseEvent, selector: string) => {
  e.preventDefault()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.querySelector(selector)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
}

interface DemoEntry {
  start: () => void
  loading: boolean
}

function useDemoEntry(): DemoEntry {
  const { enterDemoMode } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const tr = useTr()
  const [loading, setLoading] = useState(false)

  const start = async () => {
    if (loading) return
    setLoading(true)
    try {
      await enterDemoMode()
      navigate('/dashboard')
    } catch (err) {
      console.error('Demo mode failed:', err)
      showToast({ type: 'error', message: tr('home_demo_failed', { fr: "Impossible d'ouvrir la démo.", ar: "تعذر فتح الوضع التجريبي.", en: "Could not open the demo." }) })
      setLoading(false)
    }
  }

  return { start: () => void start(), loading }
}

/** Flat rounded-square "V" monogram, the same mark as the Logo badge. */
function VMark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-md bg-[var(--accent)] text-[var(--accent-ink)] ${className}`} aria-hidden>
      <svg viewBox="0 0 32 32" className="h-[62%] w-[62%]" fill="none">
        <path d="M7.5 8.5L16 24.5L24.5 8.5" stroke="currentColor" strokeWidth="3.6" strokeLinecap="square" strokeLinejoin="miter" />
      </svg>
    </span>
  )
}

function LanguageSelector() {
  const { language, setLanguage, t } = useLanguage()

  return (
    <div role="group" aria-label={t('nav_language')} dir="ltr" className="flex items-center rounded-lg border border-[var(--frame-border)] p-0.5">
      {LANGUAGES.map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={language === code}
          onClick={() => setLanguage(code)}
          className={`rounded-md px-2 py-1 text-[11px] font-semibold uppercase transition-colors cursor-pointer ${
            language === code
              ? 'bg-[var(--frame-active-bg)] text-[var(--frame-active-ink)]'
              : 'text-[var(--frame-muted)] hover:text-[var(--frame-text)]'
          }`}
        >
          {code}
        </button>
      ))}
    </div>
  )
}

/* Shared hero button looks (sit on the framed hero) */
const FRAME_PRIMARY =
  'bg-[var(--frame-active-bg)] text-[var(--frame-active-ink)] hover:opacity-90'
const FRAME_SECONDARY =
  'border border-[var(--frame-border)] bg-[var(--frame-surface)] text-[var(--frame-text)] hover:bg-[var(--frame-surface-hover)]'

/* ------------------------------------------------------------------ */
/*  1 · Flat Navigation                                               */
/* ------------------------------------------------------------------ */
function Navbar({ hasToken, demo }: { hasToken: boolean; demo: DemoEntry }) {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const tr = useTr()
  const [open, setOpen] = useState(false)
  const links = [
    { id: 'features', label: tr('home_nav_features', { fr: "Fonctionnalités", ar: "المزايا", en: "Features" }), href: '#features' },
    { id: 'security', label: tr('home_nav_security', { fr: "Sécurité", ar: "الأمان", en: "Security" }), href: '#security' },
  ]

  const handleNavClick = (e: MouseEvent, href: string) => {
    setOpen(false)
    scrollToSection(e, href)
  }

  return (
    <header className="fixed inset-x-0 top-3 z-50 px-3 sm:top-4 sm:px-4">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-xl border border-[var(--frame-border)] bg-[var(--frame-bg)] py-2 ps-3 pe-2 text-[var(--frame-text)] sm:py-2.5 sm:ps-4 sm:pe-2.5">
        <Logo theme="dark" compact className="sm:hidden" />
        <Logo theme="dark" className="hidden sm:flex" />

        <ul className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <li key={link.id}>
              <a
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className="rounded-lg px-4 py-2 text-sm text-[var(--frame-muted)] transition-colors hover:bg-[var(--frame-surface)] hover:text-[var(--frame-text)] cursor-pointer"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <LanguageSelector />
          {!hasToken && (
            <button
              type="button"
              onClick={demo.start}
              disabled={demo.loading}
              aria-busy={demo.loading}
              className="hidden items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--frame-border)] px-3 py-2 text-xs font-semibold text-[var(--frame-text)] transition-colors hover:bg-[var(--frame-surface)] disabled:opacity-60 sm:inline-flex cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden /> {demo.loading ? t('loading') : t('home_cta_demo')}
            </button>
          )}
          {hasToken ? (
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:px-5 sm:py-2.5 sm:text-sm cursor-pointer ${FRAME_PRIMARY}`}
            >
              {t('nav_dashboard')}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="hidden whitespace-nowrap rounded-lg px-4 py-2 text-sm text-[var(--frame-muted)] transition-colors hover:text-[var(--frame-text)] md:inline-flex cursor-pointer"
              >
                {t('home_cta_login')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className={`hidden whitespace-nowrap rounded-lg px-5 py-2.5 text-sm font-semibold transition md:inline-flex cursor-pointer ${FRAME_PRIMARY}`}
              >
                {t('home_cta_start')}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={t('nav_open_menu')}
            aria-expanded={open}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[var(--frame-text)] hover:bg-[var(--frame-surface)] lg:hidden cursor-pointer"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="mx-auto mt-2 max-w-6xl max-h-[calc(100dvh-5.5rem)] overflow-y-auto rounded-xl border border-[var(--frame-border)] bg-[var(--frame-bg)] p-3 text-[var(--frame-text)] shadow-[var(--shadow-elevated)] lg:hidden">
          {links.map((link) => (
            <a
              key={link.id}
              href={link.href}
              onClick={(e) => handleNavClick(e, link.href)}
              className="block rounded-lg px-4 py-3 text-[var(--frame-muted)] hover:bg-[var(--frame-surface)] hover:text-[var(--frame-text)]"
            >
              {link.label}
            </a>
          ))}
          <div className="mt-2 flex flex-col gap-2 border-t border-[var(--frame-border)] pt-3">
            {hasToken ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  navigate('/dashboard')
                }}
                className={`block w-full rounded-lg px-4 py-3 text-center font-semibold ${FRAME_PRIMARY}`}
              >
                {t('nav_dashboard')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={demo.start}
                  disabled={demo.loading}
                  aria-busy={demo.loading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--frame-border)] px-4 py-3 text-sm font-semibold disabled:opacity-60 sm:hidden"
                >
                  <Play className="h-4 w-4 rtl:rotate-180" aria-hidden /> {demo.loading ? t('loading') : t('home_cta_demo')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    navigate('/login')
                  }}
                  className="block w-full rounded-lg border border-[var(--frame-border)] px-4 py-3 text-center text-sm font-medium hover:bg-[var(--frame-surface)]"
                >
                  {t('home_cta_login')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    navigate('/register')
                  }}
                  className={`block w-full rounded-lg px-4 py-3 text-center font-semibold ${FRAME_PRIMARY}`}
                >
                  {t('home_cta_start')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

/* ------------------------------------------------------------------ */
/*  2 · Blueprint Grid (straight orthogonal architecture, all sizes)  */
/* ------------------------------------------------------------------ */
function BlueprintGrid() {
  return (
    <svg
      aria-hidden="true"
      data-parallax="blueprint"
      className="pointer-events-none absolute inset-0 h-full w-full text-[var(--frame-text)] opacity-35"
      viewBox="0 0 1200 720"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <pattern id="hero-ortho-grid" width="60" height="60" patternUnits="userSpaceOnUse">
          <path d="M 60 0 L 0 0 0 60" stroke="currentColor" strokeOpacity="0.1" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="1200" height="720" fill="url(#hero-ortho-grid)" />
      {/* Vertical rails + stepped horizontal ledger divider */}
      <line x1="120" y1="0" x2="120" y2="720" stroke="currentColor" strokeOpacity="0.16" />
      <line x1="1080" y1="0" x2="1080" y2="720" stroke="currentColor" strokeOpacity="0.16" />
      <line x1="0" y1="180" x2="1200" y2="180" stroke="currentColor" strokeOpacity="0.12" />
      {/* Crosshair ticks */}
      <path
        d="M 104 180 H 136 M 120 164 V 196 M 1064 180 H 1096 M 1080 164 V 196"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.25"
      />
      {/* Stepped hairline rules */}
      <path d="M 140 120 H 170 V 150 M 1060 120 H 1030 V 150" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.25" />
      <path d="M 120 540 H 200 V 580 H 280 M 1080 540 H 1000 V 580 H 920" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.25" />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/*  3 · Phone Screen Inside Mockup — mirrors the real mobile home     */
/* ------------------------------------------------------------------ */
function PhoneScreen() {
  const navigate = useNavigate()
  const { t, language } = useLanguage()
  const tr = useTr()

  const tabs = [
    { id: 'dash', label: t('nav_dashboard'), icon: LayoutDashboard, active: true },
    { id: 'tx', label: t('nav_transactions'), icon: History, active: false },
  ]
  const tabsEnd = [
    { id: 'budgets', label: tr('nav_budgets', { fr: 'Budgets', en: 'Budgets', ar: 'الميزانيات' }), icon: Target },
    { id: 'more', label: tr('nav_more', { fr: 'Explorer', en: 'More', ar: 'المزيد' }), icon: LayoutGrid },
  ]
  const tabClass = 'flex min-w-0 flex-1 flex-col items-center gap-0.5'

  return (
    <div className="font-ui relative flex h-full w-full flex-col overflow-hidden rounded-t-[2.2rem] bg-[var(--bg)] text-[var(--text)]">
      {/* Status bar + dynamic island */}
      <div className="relative flex items-center justify-between px-6 pt-3 text-[10px] font-semibold text-[var(--muted)]" dir="ltr">
        <span className="tabular-nums">9:41</span>
        <span className="flex items-center gap-1">
          <Signal className="h-3 w-3" aria-hidden />
          <Wifi className="h-3 w-3" aria-hidden />
          <BatteryFull className="h-3.5 w-3.5" aria-hidden />
        </span>
      </div>
      <div className="absolute left-1/2 top-2 h-[22px] w-[78px] -translate-x-1/2 rounded-full bg-black" aria-hidden />

      {/* Compact mobile Navbar strip */}
      <div className="mx-3 mt-2 flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <VMark className="h-6 w-6" />
          <span className="truncate text-xs font-semibold">{t('nav_dashboard')}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="grid h-6 w-6 place-items-center rounded-md border border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)]" aria-hidden>
            <Search className="h-3 w-3" />
          </span>
          <span className="relative grid h-6 w-6 place-items-center rounded-md border border-[var(--line)] bg-[var(--surface-2)] text-[var(--muted)]" role="img" aria-label={t('nav_notifications')}>
            <Bell className="h-3 w-3" />
          </span>
          <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--accent)] text-[9px] font-bold text-[var(--accent-ink)]" aria-hidden>
            AE
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-hidden px-3 pb-16 pt-3">
        <div>
          <p className="text-sm font-bold leading-tight">{t('nav_dashboard')}</p>
          <p className="text-[10px] tabular-nums text-[var(--muted)]">{periodLine(language)} · TND</p>
        </div>

        {/* 2 quick action pills */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="flex min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--negative)]/20 bg-[var(--negative-soft)] py-2 text-[11px] font-semibold text-[var(--negative)] cursor-pointer"
          >
            <Minus className="h-3 w-3 shrink-0" aria-hidden />
            <span className="truncate">{tr('pill_expense', { fr: 'Saisir Dépense', ar: 'إضافة مصروف', en: 'Add Expense' })}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="flex min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--positive)]/20 bg-[var(--positive-soft)] py-2 text-[11px] font-semibold text-[var(--positive)] cursor-pointer"
          >
            <Plus className="h-3 w-3 shrink-0" aria-hidden />
            <span className="truncate">{tr('pill_income', { fr: 'Saisir Entrée', ar: 'إضافة دخل', en: 'Add Income' })}</span>
          </button>
        </div>

        {/* BalancePanel mirror */}
        <div className="space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5">
          <div className="relative pe-2 pt-1.5">
            <div className="absolute end-0 top-0 h-[104px] w-[92%] rounded-xl bg-[var(--card-back)] opacity-45" aria-hidden />
            <div className="relative flex min-h-[112px] flex-col justify-between overflow-hidden rounded-xl bg-[var(--card-bg)] p-3 text-[var(--card-ink)]">
              <svg className="pointer-events-none absolute -bottom-6 -end-6 h-28 w-28 opacity-[0.12]" viewBox="0 0 120 120" fill="none" aria-hidden>
                <circle cx="60" cy="60" r="32" stroke="currentColor" strokeWidth="18" />
                <circle cx="60" cy="60" r="54" stroke="currentColor" strokeWidth="8" />
              </svg>
              <div className="relative flex items-center justify-between text-[9px] font-semibold uppercase tracking-widest opacity-80">
                <span>Vaultis</span>
                <span>Platinum</span>
              </div>
              <div className="relative">
                <p className="text-[9px] opacity-75">{t('balance_label')}</p>
                <p className="text-base font-bold tabular-nums" dir="ltr">{showcaseAmount(language, '1 950', '750')}</p>
              </div>
              <div className="relative flex items-center justify-between font-mono text-[9px] tabular-nums opacity-85" dir="ltr">
                <span>SW-3 6395 •••• 7</span>
                <span>05/28</span>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[var(--muted)]">{t('monthly_limit')}</span>
              <span className="font-semibold tabular-nums" dir="ltr">42%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]">
              <div className="h-full w-[42%] rounded-full bg-[var(--accent)]" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-1.5 text-center text-[10px] font-semibold">
            {[t('deposit'), t('withdraw'), t('freeze_card')].map((label) => (
              <span key={label} className="truncate rounded-md border border-[var(--line)] bg-[var(--surface)] px-1 py-1">
                {label}
              </span>
            ))}
          </div>
        </div>

        {/* Hero KPI row peeking under the card */}
        <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5">
          <div className="min-w-0">
            <p className="truncate text-[10px] text-[var(--muted)]">{t('revenues_month')}</p>
            <p className="text-sm font-bold tabular-nums" dir="ltr">{showcaseAmount(language, '4 330', '500')}</p>
          </div>
          <span className="shrink-0 text-[10px] font-semibold tabular-nums text-[var(--positive)]" dir="ltr">↗ +12.5%</span>
        </div>
      </div>

      {/* Real 5-tab BottomNav with raised center "+" */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-around border-t border-[var(--line)] bg-[var(--surface)] px-1.5 pb-2.5 pt-2 text-[9px] text-[var(--muted)]">
        {tabs.map(({ id, label, icon: Icon, active }) => (
          <span key={id} className={`${tabClass} ${active ? 'font-semibold text-[var(--accent-text)]' : ''}`}>
            <Icon className="h-4 w-4" aria-hidden />
            <span className="max-w-full truncate">{label}</span>
          </span>
        ))}
        <span className="-mt-5 flex min-w-0 flex-1 flex-col items-center">
          <span className="grid h-9 w-9 place-items-center rounded-xl border-[3px] border-[var(--surface)] bg-[var(--accent)] text-[var(--accent-ink)]">
            <Plus className="h-4 w-4" aria-hidden />
          </span>
          <span className="mt-0.5 max-w-full truncate font-semibold text-[var(--text)]">{tr('nav_new', { fr: 'Nouveau', en: 'New', ar: 'جديد' })}</span>
        </span>
        {tabsEnd.map(({ id, label, icon: Icon }) => (
          <span key={id} className={tabClass}>
            <Icon className="h-4 w-4" aria-hidden />
            <span className="max-w-full truncate">{label}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  4 · Central iPhone Mockup (flat bezel, cropped at the hero edge)  */
/* ------------------------------------------------------------------ */
function PhoneMockup() {
  return (
    <div
      className="hero-phone-wrap relative mx-auto w-[300px] max-w-full sm:w-[330px] lg:[perspective:2200px]"
      data-parallax="phone-wrap"
    >
      <div className="lg:motion-safe:animate-[sw-float_7s_ease-in-out_infinite]">
        <div
          className="hero-phone relative h-[min(640px,78dvh)] sm:h-[min(690px,80dvh)] min-h-[480px] [transform:none] lg:[transform:rotateX(8deg)_rotateY(-10deg)_rotateZ(1deg)] lg:[transform-style:preserve-3d]"
          data-parallax="phone"
        >
          <div className="absolute inset-0 rounded-t-[2.9rem] border border-b-0 border-[var(--frame-border)] bg-[#1c242b] p-[9px] pb-0">
            <PhoneScreen />
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  5 · Flat Metric Badges (desktop only)                             */
/* ------------------------------------------------------------------ */
function FloatingCards() {
  const tr = useTr()
  const badge =
    'rounded-lg border border-[var(--frame-border)] bg-[var(--frame-surface)] px-3.5 py-3 text-[var(--frame-text)]'

  return (
    <>
      <div
        data-parallax="card-1"
        className="floating-card-1 absolute left-[4%] top-[8%] hidden w-[230px] lg:block xl:left-[10%]"
      >
        <div className={`sw-float-2 ${badge}`}>
          <p className="text-[18px] font-semibold leading-tight">{tr('home_card_vision', { fr: "Vos dinars, sous contrôle", ar: "دنانيرك تحت السيطرة", en: "Your dinars, under control" })}</p>
          <p className="mt-1.5 font-mono text-[11px] text-[var(--frame-muted)]" dir="ltr">TND · EUR · USD</p>
        </div>
      </div>

      <div
        data-parallax="card-2"
        className="floating-card-2 absolute right-[4%] top-[24%] hidden w-[220px] lg:block xl:right-[10%]"
      >
        <div className={`sw-float-3 ${badge}`}>
          <p className="text-[11px] text-[var(--frame-muted)]">{tr('home_card_precision', { fr: "Précision millimes", ar: "دقة المليم", en: "Millime precision" })}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight" dir="ltr">
            0,001 <span className="text-sm font-medium text-[var(--frame-muted)]">DT</span>
          </p>
        </div>
      </div>

      <div
        data-parallax="card-3"
        className="floating-card-3 absolute bottom-[26%] left-[6%] hidden lg:block xl:left-[13%]"
      >
        <div className={`sw-float flex items-center gap-2.5 ${badge}`}>
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--frame-muted)]" aria-hidden />
          <div className="leading-tight">
            <p className="text-[12px] font-semibold">{tr('home_card_offline_title', { fr: "Données sur votre appareil", ar: "بياناتك على جهازك", en: "Data on your device" })}</p>
            <p className="font-mono text-[11px] text-[var(--frame-muted)]" dir="ltr">Offline-First · 0 ms</p>
          </div>
        </div>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */
/*  6 · Hero Section                                                  */
/* ------------------------------------------------------------------ */
function Hero({ hasToken, demo }: { hasToken: boolean; demo: DemoEntry }) {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const tr = useTr()
  const metrics = [
    { id: 'm', value: '0,001 DT', label: tr('home_card_precision', { fr: "Précision millimes", ar: "دقة المليم", en: "Millime precision" }) },
    { id: 'c', value: '0 ms', label: tr('home_metric_cold', { fr: "Démarrage local", ar: "بدء محلي", en: "Local cold start" }) },
    { id: 'l', value: 'FR·EN·AR', label: tr('home_metric_rtl', { fr: "RTL / LTR natif", ar: "اتجاهان أصليان", en: "Native RTL/LTR" }) },
  ]

  return (
    <section
      id="hero"
      className="hero-section relative isolate overflow-hidden bg-[var(--frame-bg)] pt-24 text-[var(--frame-text)] sm:pt-32 [@media(max-height:760px)]:sm:pt-24"
    >
      <BlueprintGrid />

      {/* Copy */}
      <div className="relative z-10 mx-auto max-w-4xl px-5 text-center sm:px-4">
        <a
          href="#features"
          onClick={(e) => scrollToSection(e, '#features')}
          className="hero-badge group inline-flex max-w-full items-center gap-2 rounded-md border border-[var(--frame-border)] bg-[var(--frame-surface)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--frame-text)] transition-colors hover:bg-[var(--frame-surface-hover)] sm:text-[12px]"
          data-motion="badge"
        >
          <span>{t('home_hero_eyebrow')}</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
        </a>

        <h1
          className="hero-headline font-display mt-5 text-4xl leading-[1.12] text-[var(--frame-text)] sm:mt-7 sm:text-5xl md:text-6xl"
          data-motion="headline"
        >
          {t('home_hero_title')}
        </h1>

        <p
          className="hero-subhead mx-auto mt-4 max-w-xl text-base leading-relaxed text-[var(--frame-muted)] sm:mt-6 sm:text-lg"
          data-motion="subhead"
        >
          {t('home_hero_subtitle')}
        </p>

        <div className="hero-cta mx-auto mt-7 flex max-w-xs flex-col items-center justify-center gap-2.5 sm:mt-9 sm:max-w-none sm:flex-row sm:gap-3" data-motion="cta">
          {!hasToken && (
            <button
              type="button"
              onClick={demo.start}
              disabled={demo.loading}
              aria-busy={demo.loading}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-7 py-3.5 text-sm font-semibold transition-colors disabled:opacity-60 sm:w-auto cursor-pointer ${FRAME_PRIMARY}`}
            >
              <Play className="h-4 w-4 rtl:rotate-180" aria-hidden /> {demo.loading ? t('loading') : t('home_cta_demo')}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(hasToken ? '/dashboard' : '/register')}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-7 py-3.5 text-sm font-semibold transition-colors sm:w-auto cursor-pointer ${FRAME_SECONDARY}`}
          >
            {hasToken ? t('nav_dashboard') : t('home_cta_start')} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        </div>

        {/* Compact architectural metric strip (below desktop; desktop uses the badges) */}
        <dl className="mx-auto mt-8 grid max-w-md grid-cols-3 gap-3 border-t border-[var(--frame-border)] pt-4 text-start lg:hidden">
          {metrics.map((m) => (
            <div key={m.id} className="min-w-0">
              <dt className="truncate text-[11px] text-[var(--frame-muted)]">{m.label}</dt>
              <dd className="text-sm font-bold tabular-nums" dir="ltr">{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Centerpiece Visual */}
      <div className="hero-visual relative mx-auto mt-10 max-w-7xl px-4 sm:mt-14">
        <FloatingCards />
        <PhoneMockup />
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  7 · Transfer Mockup Inside Section 2                              */
/* ------------------------------------------------------------------ */
function TransferMockup({ hasToken }: { hasToken: boolean }) {
  const navigate = useNavigate()
  const { t, language } = useLanguage()
  const tr = useTr()

  return (
    <div className="transfer-mockup relative mx-auto w-full min-w-0 max-w-[520px]" data-motion="mockup">
      <div className="relative overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4 shadow-none sm:p-6">
        {/* Overlapping flat FinBank card */}
        <div className="relative mx-auto w-[92%] max-w-[380px] pe-3 pt-3">
          <div className="absolute end-0 top-0 h-[172px] w-[94%] rounded-xl bg-[var(--card-back)] opacity-45 sm:h-[186px]" aria-hidden />
          <div className="relative flex h-[176px] flex-col justify-between overflow-hidden rounded-xl bg-[var(--card-bg)] p-5 text-[var(--card-ink)] sm:h-[190px]">
            <svg className="pointer-events-none absolute -bottom-10 -end-10 h-40 w-40 opacity-[0.12]" viewBox="0 0 120 120" fill="none" aria-hidden>
              <circle cx="60" cy="60" r="32" stroke="currentColor" strokeWidth="18" />
              <circle cx="60" cy="60" r="54" stroke="currentColor" strokeWidth="8" />
            </svg>
            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-lg font-bold leading-none tracking-tight">Vaultis</p>
                <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] opacity-70">Platinum</p>
              </div>
              <span className="h-7 w-9 rounded-md bg-[var(--card-back)] ring-1 ring-black/10" aria-hidden />
            </div>
            <div className="relative flex items-end justify-between font-mono text-sm tabular-nums opacity-90" dir="ltr">
              <span className="tracking-[0.14em]">SW-3 6395 •••• 7</span>
              <span className="text-xs">05/28</span>
            </div>
          </div>
        </div>

        {/* Send Money Widget */}
        <div className="relative -mt-8 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-[var(--text)]">{t('mode_p2p')}</p>
            <span className="text-[11px] font-semibold text-[var(--muted)]">
              {tr('home_mockup_preview', { fr: "Aperçu", ar: "معاينة", en: "Preview" })}
            </span>
          </div>

          <div className="mt-4 flex items-center gap-2">
            {['YB', 'MT', 'SL'].map((initials, i) => (
              <span
                key={initials}
                className={`grid h-10 w-10 place-items-center rounded-lg text-xs font-semibold ${
                  i === 0
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border border-[var(--line)] bg-[var(--surface-2)] text-[var(--text-secondary)]'
                }`}
              >
                {initials}
              </span>
            ))}
            <span className="grid h-10 w-10 place-items-center rounded-lg border border-dashed border-[var(--line-strong)] text-[var(--muted)]">
              <Plus className="h-4 w-4" aria-hidden />
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--control-bg)] px-4 py-3">
            <div>
              <p className="text-[11px] text-[var(--muted)]">{tr('home_mockup_to', { fr: "Vers", ar: "إلى", en: "To" })} Yasmine Ben Ali</p>
              <p className="text-2xl font-bold tabular-nums tracking-tight text-[var(--text)]" dir="ltr">{showcaseAmount(language, '250', '000')}</p>
            </div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-[var(--positive)]">
              <Check className="h-3.5 w-3.5" aria-hidden /> {tr('home_mockup_online', { fr: "Virement en ligne", ar: "تحويل عبر الإنترنت", en: "Online transfer" })}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate(hasToken ? '/dashboard' : '/login')}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] py-3 text-sm font-semibold text-[var(--accent-ink)] transition hover:bg-[var(--accent-strong)] cursor-pointer"
          >
            <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden /> {t('confirm_transfer')}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  8 · Section 2 — Streamlined Wealth Distribution                   */
/* ------------------------------------------------------------------ */
function DistributionSection({ hasToken }: { hasToken: boolean }) {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const tr = useTr()
  const features = [
    { id: 'offline', icon: Zap, title: t('home_feature_offline_title'), body: t('home_feature_offline_desc') },
    { id: 'millimes', icon: ShieldCheck, title: t('home_feature_millimes_title'), body: t('home_feature_millimes_desc') },
    { id: 'analytics', icon: CalendarClock, title: t('home_feature_realtime_title'), body: t('home_feature_realtime_desc') },
  ]

  return (
    <section id="features" className="distribution-section relative bg-[var(--bg)] px-4 pb-20 pt-14 sm:pb-28 sm:pt-20">
      <div className="mx-auto max-w-3xl text-center">
        <span className="inline-flex items-center rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
          {tr('home_features_badge', { fr: "Fonctionnalités", ar: "المزايا", en: "Features" })}
        </span>
        <h2
          className="distribution-heading font-display mt-5 text-4xl leading-[1.08] text-[var(--text)] sm:mt-6 sm:text-5xl md:text-6xl"
          data-motion="distribution-header"
        >
          {t('home_features_title')}
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-base text-[var(--muted)] sm:mt-5 sm:text-lg">
          {tr('home_features_subtitle', { fr: "Dépenses, dépôts et virements réunis au même endroit.", ar: "المصاريف والإيداعات والتحويلات في مكان واحد.", en: "Expenses, deposits and transfers in one place." })}
        </p>
      </div>

      <div className="mx-auto mt-10 grid max-w-6xl items-center gap-10 sm:mt-16 lg:mt-20 lg:grid-cols-2 lg:gap-20">
        <div className="min-w-0">
          <ul className="space-y-3">
            {features.map(({ id, icon: Icon, title, body }) => (
              <li
                key={id}
                className="feature-item flex gap-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-none"
                data-motion="feature-item"
              >
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--muted)]" aria-hidden />
                <div className="min-w-0">
                  <h3 className="text-[17px] font-semibold text-[var(--text)]">{title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-[var(--muted)]">{body}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8 sm:ps-4">
            <button
              type="button"
              onClick={() => navigate(hasToken ? '/dashboard' : '/register')}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-[var(--accent-ink)] transition hover:bg-[var(--accent-strong)] cursor-pointer"
            >
              {hasToken ? t('nav_dashboard') : t('home_cta_start')} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </button>
            <a
              href="#security"
              onClick={(e) => scrollToSection(e, '#security')}
              className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-semibold text-[var(--text)] hover:text-[var(--accent-text)] cursor-pointer"
            >
              {tr('home_see_security', { fr: "Voir la sécurité", ar: "اطلع على الأمان", en: "See security" })} <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" />
            </a>
          </div>
        </div>

        <TransferMockup hasToken={hasToken} />
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  9 · Security & Value Proposition Section                          */
/* ------------------------------------------------------------------ */
function SecuritySection() {
  const tr = useTr()
  const cards = [
    {
      id: 'auth',
      icon: Lock,
      title: tr('home_sec_auth_title', { fr: "Sessions authentifiées", ar: "جلسات موثقة", en: "Authenticated sessions" }),
      body: tr('home_sec_auth_body', { fr: "Connexion par Supabase ou par jetons JWT avec le serveur, et règles d’accès par utilisateur dans le cloud.", ar: "تسجيل الدخول عبر Supabase أو رموز JWT مع الخادم، وقواعد وصول لكل مستخدم في السحابة.", en: "Sign-in through Supabase or server-issued JWTs, with per-user access rules in the cloud." }),
    },
    {
      id: 'offline',
      icon: Zap,
      title: tr('home_sec_offline_title', { fr: "Fonctionne hors-ligne", ar: "يعمل دون اتصال", en: "Works offline" }),
      body: tr('home_sec_offline_body', { fr: "Dépenses et dépôts sont conservés sur votre appareil puis synchronisés. Les virements P2P exigent une connexion.", ar: "تُحفظ المصاريف والإيداعات على جهازك ثم تُزامن. التحويلات بين الحسابات تتطلب اتصالاً.", en: "Expenses and deposits are kept on your device and synced later. P2P transfers require a connection." }),
    },
    {
      id: 'analytics',
      icon: BarChart3,
      title: tr('home_sec_analytics_title', { fr: "Analytique précise", ar: "تحليلات دقيقة", en: "Precise analytics" }),
      body: tr('home_sec_analytics_body', { fr: "Suivi du solde, dépenses par catégorie et évolution sur 30 jours.", ar: "متابعة الرصيد والمصاريف حسب التصنيف وتطورها خلال 30 يوماً.", en: "Balance tracking, spending by category and a 30-day trend." }),
    },
  ]

  return (
    <section id="security" className="relative border-t border-[var(--line)] bg-[var(--bg)] px-4 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-3 lg:gap-8">
          {cards.map(({ id, icon: Icon, title, body }) => (
            <div key={id} data-motion="security-card" className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-none sm:p-8">
              <Icon className="h-5 w-5 text-[var(--muted)]" aria-hidden />
              <h3 className="font-display mt-4 text-2xl text-[var(--text)]">{title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  10 · Footer                                                       */
/* ------------------------------------------------------------------ */
function Footer({ hasToken }: { hasToken: boolean }) {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const tr = useTr()

  return (
    <footer className="border-t border-[var(--line)] bg-[var(--bg)] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-6xl rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-none sm:p-10">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div>
            <Logo theme="light" />
            <p className="mt-3 max-w-md text-sm text-[var(--muted)]">
              {tr('home_footer_tagline', { fr: "Le portefeuille intelligent pensé pour le dinar tunisien, en ligne comme hors-ligne.", ar: "المحفظة الذكية المصممة للدينار التونسي، متصلاً أو دون اتصال.", en: "The smart wallet built around the Tunisian dinar, online and offline." })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-[var(--muted)]">
            <a
              href="#features"
              onClick={(e) => scrollToSection(e, '#features')}
              className="hover:text-[var(--text)] transition-colors"
            >
              {tr('home_nav_features', { fr: "Fonctionnalités", ar: "المزايا", en: "Features" })}
            </a>
            <a
              href="#security"
              onClick={(e) => scrollToSection(e, '#security')}
              className="hover:text-[var(--text)] transition-colors"
            >
              {tr('home_nav_security', { fr: "Sécurité", ar: "الأمان", en: "Security" })}
            </a>
            {hasToken ? (
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                {t('nav_dashboard')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="hover:text-[var(--text)] transition-colors cursor-pointer"
                >
                  {t('home_cta_login')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  {t('register_button')}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-[var(--line)] pt-6 text-xs text-[var(--muted)] sm:mt-12 sm:flex-row sm:pt-8">
          <p>© {new Date().getFullYear()} Vaultis SmartWallet</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link to="/privacy" className="hover:text-[var(--text)] hover:underline">
              {tr('home_footer_privacy', { fr: 'Confidentialité', en: 'Privacy', ar: 'الخصوصية' })}
            </Link>
            <Link to="/terms" className="hover:text-[var(--text)] hover:underline">
              {tr('home_footer_terms', { fr: 'Conditions', en: 'Terms', ar: 'الشروط' })}
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-[2px] bg-[var(--accent)]" aria-hidden />
            <span className="font-medium" dir="ltr">Offline-First</span>
          </div>
        </div>
      </div>
    </footer>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Page Component                                               */
/* ------------------------------------------------------------------ */
export default function HomePage() {
  const { isAuthenticated } = useAuth()
  // A real session must not be replaced by the demo, so the demo CTA is for signed-out visitors
  const hasToken = Boolean(localStorage.getItem('token')) || isAuthenticated
  const demo = useDemoEntry()
  const tr = useTr()
  const containerRef = useRef<HTMLDivElement | null>(null)

  useGSAP(
    () => {
      // gsap.matchMedia reverts these automatically when the query stops matching.
      // Below 1024px, or with reduced motion, nothing is animated or hidden.
      const mm = gsap.matchMedia()

      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        gsap.registerPlugin(ScrollTrigger)

        const heroScrub = (scrub: number) => ({
          trigger: '#hero',
          start: 'top top',
          end: 'bottom top',
          scrub,
        })

        // 1 · Blueprint grid parallax scrub
        gsap.to('[data-parallax="blueprint"]', {
          scale: 1.08,
          opacity: 0.12,
          ease: 'none',
          scrollTrigger: heroScrub(1),
        })

        // 2 · Hero iPhone 3D Mockup Parallax Tilt & Translation Scrub
        gsap.set('[data-parallax="phone"]', {
          rotateX: 8,
          rotateY: -10,
          rotateZ: 1,
          transformPerspective: 2200,
        })

        gsap.to('[data-parallax="phone"]', {
          rotateX: 14,
          rotateY: -6,
          rotateZ: 0,
          scale: 0.98,
          ease: 'none',
          scrollTrigger: heroScrub(1),
        })

        gsap.to('[data-parallax="phone-wrap"]', {
          y: 40,
          ease: 'none',
          scrollTrigger: heroScrub(1),
        })

        // 3 · Flat metric badges differential parallax speed
        gsap.to('[data-parallax="card-1"]', { y: -60, ease: 'none', scrollTrigger: heroScrub(1.2) })
        gsap.to('[data-parallax="card-2"]', { y: -90, ease: 'none', scrollTrigger: heroScrub(1.2) })
        gsap.to('[data-parallax="card-3"]', { y: -35, ease: 'none', scrollTrigger: heroScrub(1.2) })

        // 4 · Section 2: Distribution Reveal Orchestration
        const sec2Tl = gsap.timeline({
          scrollTrigger: {
            trigger: '#features',
            start: 'top 85%',
            toggleActions: 'play none none none',
          },
        })

        sec2Tl
          .from('[data-motion="distribution-header"]', {
            opacity: 0,
            y: 24,
            duration: 0.6,
            ease: 'power2.out',
          })
          .from(
            '[data-motion="feature-item"]',
            {
              opacity: 0,
              y: 20,
              duration: 0.5,
              stagger: 0.1,
              ease: 'power2.out',
            },
            '-=0.3'
          )
          .from(
            '[data-motion="mockup"]',
            {
              opacity: 0,
              y: 25,
              scale: 0.98,
              duration: 0.6,
              ease: 'power2.out',
            },
            '-=0.3'
          )

        // 5 · Section 3: Security Cards Staggered Reveal
        gsap.from('[data-motion="security-card"]', {
          opacity: 0,
          y: 24,
          duration: 0.6,
          stagger: 0.12,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: '#security',
            start: 'top 85%',
            toggleActions: 'play none none none',
          },
        })
      })

      return () => mm.revert()
    },
    { scope: containerRef }
  )

  return (
    <div
      ref={containerRef}
      className="font-ui min-h-dvh overflow-x-clip bg-[var(--bg)] text-[var(--text)] antialiased selection:bg-[var(--accent)] selection:text-[var(--accent-ink)]"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-[var(--surface)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--text)] focus:shadow-[var(--shadow-elevated)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
      >
        {tr('skip_to_content', { fr: "Aller au contenu", ar: "تخطَّ إلى المحتوى", en: "Skip to content" })}
      </a>
      <Navbar hasToken={hasToken} demo={demo} />
      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <Hero hasToken={hasToken} demo={demo} />
        <DistributionSection hasToken={hasToken} />
        <SecuritySection />
      </main>
      <Footer hasToken={hasToken} />
    </div>
  )
}
