import { useState, useRef, type CSSProperties, type MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import {
  Sparkles,
  ArrowRight,
  ArrowUpRight,
  ArrowDownLeft,
  Bell,
  Plus,
  ShieldCheck,
  Zap,
  CalendarClock,
  Menu,
  X,
  Signal,
  Wifi,
  BatteryFull,
  Nfc,
  Home,
  BarChart3,
  CreditCard,
  User,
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

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger, useGSAP)
}

/* ------------------------------------------------------------------ */
/*  Emerald Luxury Theme Tokens                                       */
/* ------------------------------------------------------------------ */
const THEME_VARS: Record<string, string> = {
  '--accent': '#10B981',
  '--accent-light': '#6EE7B7',
  '--accent-ink': '#022C22',
  '--accent-soft': '#ECFDF5',
  '--accent-text': '#047857',
  '--accent-15': 'rgba(16,185,129,0.15)',
  '--accent-20': 'rgba(16,185,129,0.20)',
  '--accent-25': 'rgba(16,185,129,0.25)',
  '--accent-30': 'rgba(16,185,129,0.30)',
  '--accent-40': 'rgba(16,185,129,0.40)',
  '--aura-1': 'rgba(16,185,129,0.20)',
  '--aura-2': 'rgba(110,231,183,0.08)',
}

const FOG_STOPS = [
  '#062A22 0%',
  '#06302A 40%',
  '#073328 60%',
  '#0A3B30 66%',
  '#16473C 71%',
  '#386559 76%',
  '#7FA299 81%',
  '#C9DCD5 86%',
  'rgba(255,255,255,0.85) 89%',
  '#F6FAF8 92%',
  '#FFFFFF 95%',
]

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */
const LANGUAGES: Language[] = ['fr', 'en', 'ar']

/** Showcase amount in Tunisian dinars (3 decimals). */
const showcaseAmount = (language: Language, units: string, millimes: string) => {
  if (language === 'en') return `${units.replace(' ', ',')}.${millimes} DT`
  return `${units},${millimes} ${language === 'ar' ? 'د.ت' : 'DT'}`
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

function LanguageSelector() {
  const { language, setLanguage, t } = useLanguage()

  return (
    <div role="group" aria-label={t('nav_language')} dir="ltr" className="flex items-center rounded-full border border-white/10 p-0.5">
      {LANGUAGES.map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={language === code}
          onClick={() => setLanguage(code)}
          className={`rounded-full px-2 py-1 text-[11px] font-semibold uppercase transition cursor-pointer ${
            language === code ? 'bg-white text-zinc-950' : 'text-[#D4D4D8] hover:text-white'
          }`}
        >
          {code}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  1 · Floating Glass Navigation                                     */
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
    <header className="fixed inset-x-0 top-4 z-50 px-4">
      <nav className="mx-auto flex max-w-6xl items-center justify-between rounded-full border border-white/15 bg-[#05211b]/70 py-2.5 ps-5 pe-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-2xl">
        <Logo theme="dark" compact className="sm:hidden" />
        <Logo theme="dark" className="hidden sm:flex" />

        <ul className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <li key={link.id}>
              <a
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className="rounded-full px-4 py-2 text-sm text-[#D4D4D8] transition duration-300 hover:bg-white/[0.06] hover:text-white hover:[text-shadow:0_0_14px_rgba(255,255,255,0.55)] cursor-pointer"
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
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--accent-40)] px-3 py-2 text-xs font-semibold text-[var(--accent-light)] transition hover:bg-[var(--accent-15)] disabled:opacity-60 cursor-pointer"
            >
              <Play className="hidden h-3.5 w-3.5 sm:block rtl:rotate-180" aria-hidden /> {demo.loading ? t('loading') : t('home_cta_demo')}
            </button>
          )}
          {hasToken ? (
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-ink)] shadow-[0_0_24px_var(--aura-1)] transition hover:brightness-110 cursor-pointer"
            >
              {t('nav_dashboard')}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="hidden rounded-full px-4 py-2 text-sm text-[#D4D4D8] transition hover:text-white md:inline-flex cursor-pointer"
              >
                {t('home_cta_login')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="hidden rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-ink)] shadow-[0_0_24px_var(--aura-1)] transition hover:brightness-110 md:inline-flex cursor-pointer"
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
            className="grid h-10 w-10 place-items-center rounded-full text-white hover:bg-white/10 lg:hidden cursor-pointer"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="mx-auto mt-2 max-w-6xl rounded-3xl border border-white/[0.12] bg-black/85 p-4 backdrop-blur-2xl lg:hidden shadow-2xl">
          {links.map((link) => (
            <a
              key={link.id}
              href={link.href}
              onClick={(e) => handleNavClick(e, link.href)}
              className="block rounded-2xl px-4 py-3 text-[#D4D4D8] hover:bg-white/5 hover:text-white"
            >
              {link.label}
            </a>
          ))}
          <div className="mt-3 pt-3 border-t border-white/10 flex flex-col gap-2">
            {hasToken ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  navigate('/dashboard')
                }}
                className="block w-full rounded-2xl bg-[var(--accent)] px-4 py-3 text-center font-semibold text-[var(--accent-ink)]"
              >
                {t('nav_dashboard')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    navigate('/login')
                  }}
                  className="block w-full rounded-2xl border border-white/10 px-4 py-3 text-center text-sm font-medium text-white hover:bg-white/5"
                >
                  {t('home_cta_login')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    navigate('/register')
                  }}
                  className="block w-full rounded-2xl bg-[var(--accent)] px-4 py-3 text-center font-semibold text-[var(--accent-ink)]"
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
/*  2 · Concentric Orbital Network                                    */
/* ------------------------------------------------------------------ */
function Orbits() {
  const rings = [
    { size: 460, dashed: false, dots: [35, 215], cls: 'sw-orbit' },
    { size: 700, dashed: true, dots: [120, 300], cls: 'sw-orbit-r' },
    { size: 960, dashed: false, dots: [70, 250], cls: 'sw-orbit' },
    { size: 1240, dashed: true, dots: [160], cls: 'sw-orbit-r' },
  ]

  return (
    <div
      aria-hidden="true"
      data-parallax="radar"
      className="orbit-network pointer-events-none absolute left-1/2 top-[40%] h-[1240px] w-[1240px] -translate-x-1/2 -translate-y-1/2 opacity-25 [mask-image:radial-gradient(circle,black_40%,transparent_70%)]"
    >
      {rings.map(({ size, dashed, dots, cls }) => (
        <div
          key={size}
          className={`orbit-ring absolute left-1/2 top-1/2 rounded-full border border-white ${
            dashed ? 'border-dashed' : ''
          } ${cls}`}
          style={{ width: size, height: size, transform: 'translate(-50%,-50%)' }}
        >
          {dots.map((deg) => (
            <span
              key={deg}
              className="orbit-node absolute left-1/2 top-1/2 h-0 w-0"
              style={{ transform: `rotate(${deg}deg) translateX(${size / 2}px)` }}
            >
              <span className="sw-glow absolute -left-1 -top-1 h-2 w-2 rounded-full bg-[var(--accent-light)] shadow-[0_0_12px_4px_var(--accent)]" />
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  3 · Phone Screen Inside Mockup                                    */
/* ------------------------------------------------------------------ */
function PhoneScreen() {
  const navigate = useNavigate()
  const { t, language } = useLanguage()
  const tr = useTr()
  const transfers = [
    { id: 'p2p', name: 'Yasmine Ben Ali', meta: tr('home_tx_sent', { fr: "Virement · 2 min", ar: "تحويل · منذ دقيقتين", en: "Transfer · 2 min ago" }), amount: `-${showcaseAmount(language, '125', '000')}`, in: false },
    { id: 'in', name: 'Mehdi Trabelsi', meta: tr('home_tx_received', { fr: "Reçu · 18 min", ar: "مستلم · منذ 18 دقيقة", en: "Received · 18 min ago" }), amount: `+${showcaseAmount(language, '340', '500')}`, in: true },
    { id: 'steg', name: 'STEG', meta: tr('home_tx_bill', { fr: "Facture · aujourd'hui", ar: "فاتورة · اليوم", en: "Bill · today" }), amount: `-${showcaseAmount(language, '86', '200')}`, in: false },
  ]

  return (
    <div className="font-ui relative h-full w-full overflow-hidden rounded-[2.6rem] bg-[#0B0B0E] text-white">
      {/* Screen glow */}
      <div className="absolute -top-24 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-[var(--aura-1)] blur-3xl pointer-events-none" />

      {/* Status bar */}
      <div className="relative flex items-center justify-between px-7 pt-4 text-[11px] font-semibold text-zinc-300">
        <span>9:41</span>
        <span className="flex items-center gap-1.5">
          <Signal className="h-3 w-3" />
          <Wifi className="h-3 w-3" />
          <BatteryFull className="h-4 w-4" />
        </span>
      </div>

      {/* Dynamic island */}
      <div className="absolute left-1/2 top-2.5 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-black shadow-inner" />

      <div className="relative px-5 pt-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[var(--accent-light)] to-[var(--accent)] text-[11px] font-bold text-[var(--accent-ink)] ring-2 ring-white/10">
              AE
            </div>
            <div className="leading-tight">
              <p className="text-[10px] text-zinc-400">{t('greeting_evening')}</p>
              <p className="text-[13px] font-semibold">Adem Elwafi</p>
            </div>
          </div>
          <button
            type="button"
            className="relative grid h-9 w-9 place-items-center rounded-full bg-white/[0.06] ring-1 ring-white/10"
            aria-label={t('nav_notifications')}
          >
            <Bell className="h-4 w-4 text-zinc-300" />
            <span className="absolute end-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          </button>
        </div>

        {/* Balance */}
        <p className="mt-6 text-[11px] uppercase tracking-[0.16em] text-zinc-400">{t('balance_label')}</p>
        <div className="mt-1 flex items-end gap-2">
          <p className="text-[28px] font-semibold tracking-tight text-white" dir="ltr">{showcaseAmount(language, '2 450', '750')}</p>
        </div>

        {/* Quick Actions */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] py-2.5 text-[12px] font-semibold text-[var(--accent-ink)] shadow-[0_4px_16px_var(--aura-1)] transition hover:brightness-110 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.6} /> {t('deposit')}
          </button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="flex items-center justify-center gap-1.5 rounded-full bg-zinc-800/90 py-2.5 text-[12px] font-semibold ring-1 ring-white/10 transition hover:bg-zinc-800 cursor-pointer"
          >
            <ArrowUpRight className="h-3.5 w-3.5" /> {t('withdraw')}
          </button>
        </div>

        {/* Card */}
        <div className="relative mt-5 h-[148px] overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#FDE68A_0%,#F59E0B_38%,#B45309_72%,#78350F_100%)] p-4 text-[#1C1203] shadow-[0_16px_40px_-12px_rgba(245,158,11,0.6)]">
          <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/25 blur-2xl pointer-events-none" />
          <div className="absolute inset-0 bg-[repeating-linear-gradient(115deg,transparent_0_14px,rgba(255,255,255,0.06)_14px_15px)] pointer-events-none" />
          <div className="relative flex items-start justify-between">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.24em] opacity-70">Vaultis</p>
              <p className="font-display text-[19px] italic leading-tight">Elite Gold</p>
            </div>
            <Nfc className="h-5 w-5 opacity-70" />
          </div>
          {/* Card Chip */}
          <div className="relative mt-3 h-7 w-9 rounded-md bg-[linear-gradient(135deg,#FEF3C7,#D4A017_60%,#A16207)] ring-1 ring-black/10">
            <div className="absolute inset-x-1.5 top-1/2 h-px bg-black/20" />
            <div className="absolute inset-y-1 left-1/2 w-px bg-black/20" />
          </div>
          <div className="relative mt-3 flex items-end justify-between">
            <p className="font-mono text-[12px] tracking-[0.18em]">•••• •••• •••• 4821</p>
            <div className="flex -space-x-2">
              <span className="h-5 w-5 rounded-full bg-black/60" />
              <span className="h-5 w-5 rounded-full bg-black/30" />
            </div>
          </div>
        </div>

        {/* Recent Transfers */}
        <div className="mt-5 flex items-center justify-between">
          <p className="text-[13px] font-semibold text-white">{t('recent_activity')}</p>
          <p className="text-[11px] text-[var(--accent-light)] font-medium">{t('view_all')}</p>
        </div>
        <ul className="mt-2.5 space-y-2">
          {transfers.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 rounded-2xl bg-white/[0.04] p-2.5 ring-1 ring-white/[0.06]"
            >
              <div
                className={`grid h-8 w-8 place-items-center rounded-full ${
                  item.in ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.07] text-zinc-300'
                }`}
              >
                {item.in ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-white">{item.name}</p>
                <p className="text-[10px] text-zinc-500">{item.meta}</p>
              </div>
              <p dir="ltr" className={`text-[12px] font-semibold ${item.in ? 'text-emerald-400' : 'text-zinc-200'}`}>
                {item.amount}
              </p>
            </li>
          ))}
        </ul>
      </div>

      {/* Tab bar */}
      <div className="absolute inset-x-4 bottom-4 flex items-center justify-around rounded-full bg-white/[0.06] py-3 ring-1 ring-white/10 backdrop-blur">
        <Home className="h-4 w-4 text-[var(--accent-light)]" />
        <BarChart3 className="h-4 w-4 text-zinc-500" />
        <CreditCard className="h-4 w-4 text-zinc-500" />
        <User className="h-4 w-4 text-zinc-500" />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  4 · Central iPhone 16 Pro 3D Mockup                               */
/* ------------------------------------------------------------------ */
function PhoneMockup() {
  return (
    <div
      className="hero-phone-wrap relative mx-auto w-[300px] sm:w-[330px] lg:[perspective:2200px]"
      data-parallax="phone-wrap"
    >
      <div className="lg:sw-float">
        <div
          className="hero-phone relative h-[640px] sm:h-[690px] [transform:none] lg:[transform:rotateX(8deg)_rotateY(-10deg)_rotateZ(1deg)] lg:[transform-style:preserve-3d] [mask-image:linear-gradient(to_bottom,black_64%,transparent_96%)] [-webkit-mask-image:linear-gradient(to_bottom,black_64%,transparent_96%)]"
          data-parallax="phone"
        >
          {/* Titanium Frame */}
          <div className="absolute inset-0 rounded-[3.1rem] bg-[linear-gradient(145deg,#5B5B63_0%,#2A2A30_30%,#1A1A1F_60%,#4A4A52_100%)] p-[10px] shadow-[0_50px_120px_-20px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.08),inset_0_1px_1px_rgba(255,255,255,0.25)]">
            <div className="h-full w-full rounded-[2.65rem] bg-black p-[3px]">
              <PhoneScreen />
            </div>
          </div>
          {/* Side Buttons */}
          <span className="absolute -left-[3px] top-32 h-16 w-[3px] rounded-l bg-zinc-600" />
          <span className="absolute -left-[3px] top-52 h-16 w-[3px] rounded-l bg-zinc-600" />
          <span className="absolute -right-[3px] top-40 h-24 w-[3px] rounded-r bg-zinc-600" />
          {/* Glass Reflection */}
          <div className="pointer-events-none absolute inset-0 rounded-[3.1rem] bg-[linear-gradient(115deg,rgba(255,255,255,0.14)_0%,transparent_28%,transparent_70%,rgba(255,255,255,0.05)_100%)]" />
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  5 · Floating Micro-Cards                                          */
/* ------------------------------------------------------------------ */
function FloatingCards() {
  const tr = useTr()

  return (
    <>
      {/* Top-left — Frosted dark glass */}
      <div
        data-parallax="card-1"
        className="floating-card-1 absolute left-[4%] top-[8%] hidden w-[230px] lg:block xl:left-[10%]"
      >
        <div className="sw-float-2 rounded-2xl border border-white/[0.12] bg-white/[0.06] p-4 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.7)] backdrop-blur-xl">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--accent-15)] ring-1 ring-[var(--accent-30)]">
            <Sparkles className="h-4 w-4 text-[var(--accent-light)]" />
          </span>
          <p className="font-display mt-3 text-[22px] leading-[1.1] text-white">{tr('home_card_vision', { fr: "Vos dinars, sous contrôle", ar: "دنانيرك تحت السيطرة", en: "Your dinars, under control" })}</p>
          <p className="mt-1.5 text-[11px] text-zinc-400">TND · EUR · USD</p>
        </div>
      </div>

      {/* Right — Metric card */}
      <div
        data-parallax="card-2"
        className="floating-card-2 absolute right-[4%] top-[24%] hidden w-[240px] lg:block xl:right-[10%]"
      >
        <div className="sw-float-3 rounded-2xl border border-white/[0.12] bg-black/40 p-4 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.7)] backdrop-blur-xl">
          <span className="flex items-center gap-2 text-[12px] text-zinc-300">
            <Zap className="h-3.5 w-3.5 text-[var(--accent-light)]" /> {tr('home_card_precision', { fr: "Précision millimes", ar: "دقة المليم", en: "Millime precision" })}
          </span>
          <p className="mt-2 text-[28px] font-semibold tracking-tight text-white" dir="ltr">
            0,001 <span className="text-[14px] font-medium text-zinc-400">DT</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-light)]" />
          </div>
        </div>
      </div>

      {/* Bottom-left — Sits in the fog, transitions to light frosted glass */}
      <div
        data-parallax="card-3"
        className="floating-card-3 absolute bottom-[30%] left-[6%] hidden lg:flex xl:left-[13%]"
      >
        <div className="sw-float flex items-center gap-3 rounded-full border border-white/70 bg-white/75 py-2 ps-2 pe-5 shadow-[0_18px_40px_-12px_rgba(15,23,42,0.25)] backdrop-blur-xl">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#062A22] text-white">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <p className="flex items-center gap-1 text-[12px] font-semibold text-slate-900">
              {tr('home_card_offline_title', { fr: "Données sur votre appareil", ar: "بياناتك على جهازك", en: "Data on your device" })}
            </p>
            <p className="text-[11px] text-zinc-500" dir="ltr">Offline-First · 0s Cold Start</p>
          </div>
        </div>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ */
/*  6 · Hero Section with Multi-Stop Fog Transition                   */
/* ------------------------------------------------------------------ */
function Hero({ hasToken, demo }: { hasToken: boolean; demo: DemoEntry }) {
  const navigate = useNavigate()
  const { t } = useLanguage()

  const heroBackground = [
    'radial-gradient(55% 38% at 50% 14%, var(--aura-1), transparent 70%)',
    'radial-gradient(30% 28% at 82% 38%, var(--aura-2), transparent 70%)',
    'radial-gradient(28% 26% at 16% 30%, var(--aura-2), transparent 70%)',
    `linear-gradient(180deg, ${FOG_STOPS.join(', ')})`,
  ].join(', ')

  return (
    <section
      id="hero"
      className="hero-section relative isolate overflow-hidden pt-36 sm:pt-40"
      style={{ background: heroBackground }}
    >
      {/* Subtle photographic grain for depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.04] mix-blend-overlay"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      {/* Copy */}
      <div className="relative z-10 mx-auto max-w-4xl px-4 text-center">
        <a
          href="#features"
          onClick={(e) => scrollToSection(e, '#features')}
          className="hero-badge group inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] py-1.5 ps-2 pe-3.5 text-[13px] text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_30px_var(--aura-2)] backdrop-blur-md transition hover:border-[var(--accent-40)]"
          data-motion="badge"
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-light)]" />
          <span>{t('home_hero_eyebrow')}</span>
          <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 text-[var(--accent-light)] rtl:rotate-180" />
        </a>

        <h1
          className="hero-headline font-display mt-7 text-4xl leading-[1.12] text-white sm:text-5xl md:text-6xl"
          data-motion="headline"
        >
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[var(--accent-light)] to-white">
            {t('home_hero_title')}
          </span>
        </h1>

        <p
          className="hero-subhead mx-auto mt-6 max-w-xl text-base leading-relaxed text-[#A1A1AA] sm:text-lg"
          data-motion="subhead"
        >
          {t('home_hero_subtitle')}
        </p>

        <div className="hero-cta mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row" data-motion="cta">
          {!hasToken && (
            <button
              type="button"
              onClick={demo.start}
              disabled={demo.loading}
              aria-busy={demo.loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-zinc-950 shadow-[0_10px_30px_-10px_rgba(255,255,255,0.5)] transition hover:bg-zinc-100 disabled:opacity-60 sm:w-auto cursor-pointer"
            >
              <Play className="h-4 w-4 rtl:rotate-180" aria-hidden /> {demo.loading ? t('loading') : t('home_cta_demo')}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(hasToken ? '/dashboard' : '/register')}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-7 py-3.5 text-sm font-semibold text-[var(--accent-ink)] shadow-[0_10px_40px_-8px_var(--accent)] transition hover:brightness-110 sm:w-auto cursor-pointer"
          >
            {hasToken ? t('nav_dashboard') : t('home_cta_start')} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        </div>
      </div>

      {/* Centerpiece Visual */}
      <div className="relative mx-auto mt-16 max-w-7xl px-4 pb-0 sm:mt-20">
        <Orbits />
        <FloatingCards />
        <PhoneMockup />
      </div>

      {/* Fog Layers: Multi-stop diffuse mist that seamlessly dissolves the phone base into Section 2 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%]"
        style={{ background: 'radial-gradient(ellipse at 50% 100%, rgba(255,255,255,0.9), transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[-10%] bottom-[-6%] h-[22%] rounded-[50%] bg-white blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-white"
      />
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
    <div className="transfer-mockup relative mx-auto w-full max-w-[520px]" data-motion="mockup">
      <div className="absolute inset-6 -z-10 rounded-[2.5rem] bg-[var(--accent-20)] blur-3xl pointer-events-none" />
      <div className="relative overflow-hidden rounded-[2rem] border border-zinc-200/80 bg-gradient-to-b from-zinc-50 to-white p-6 shadow-[0_30px_80px_-30px_rgba(15,23,42,0.35)] sm:p-8">
        {/* Floating Platinum Card */}
        <div className="relative mx-auto h-[190px] w-[88%] -rotate-[4deg] overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#27272A_0%,#09090B_60%,#18181B_100%)] p-5 text-white shadow-[0_24px_50px_-18px_rgba(9,9,11,0.7)] transition-transform duration-500 hover:rotate-0">
          <div className="absolute -right-12 -top-16 h-48 w-48 rounded-full bg-[var(--accent-30)] blur-3xl pointer-events-none" />
          <div className="relative flex items-start justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-400">Vaultis</p>
              <p className="font-display text-2xl italic text-white">Platinum</p>
            </div>
            <Nfc className="h-5 w-5 text-zinc-400" />
          </div>
          <div className="relative mt-4 h-8 w-11 rounded-md bg-[linear-gradient(135deg,#FEF3C7,#D4A017_60%,#A16207)]" />
          <p className="relative mt-4 font-mono text-sm tracking-[0.2em] text-zinc-300">•••• •••• •••• 9032</p>
        </div>

        {/* Send Money Widget */}
        <div className="relative -mt-10 rounded-2xl border border-zinc-200 bg-white/90 p-5 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.3)] backdrop-blur">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-900">{t('mode_p2p')}</p>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              {tr('home_mockup_preview', { fr: "Aperçu", ar: "معاينة", en: "Preview" })}
            </span>
          </div>

          <div className="mt-4 flex items-center gap-2">
            {[
              ['YB', '#10B981'],
              ['MT', '#0F172A'],
              ['SL', '#64748B'],
            ].map(([initials, color], i) => (
              <span
                key={initials}
                className={`grid h-10 w-10 place-items-center rounded-full text-xs font-semibold text-white shadow-sm ${
                  i === 0 ? 'ring-2 ring-[var(--accent)] ring-offset-2' : ''
                }`}
                style={{ background: color }}
              >
                {initials}
              </span>
            ))}
            <span className="grid h-10 w-10 place-items-center rounded-full border border-dashed border-zinc-300 text-zinc-400 hover:border-zinc-400 transition-colors cursor-pointer">
              <Plus className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-4 flex items-end justify-between rounded-xl bg-zinc-50 px-4 py-3">
            <div>
              <p className="text-[11px] text-zinc-500">{tr('home_mockup_to', { fr: "Vers", ar: "إلى", en: "To" })} Yasmine Ben Ali</p>
              <p className="text-2xl font-semibold tracking-tight text-slate-900" dir="ltr">{showcaseAmount(language, '250', '000')}</p>
            </div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-emerald-600">
              <Check className="h-3.5 w-3.5" /> {tr('home_mockup_online', { fr: "Virement en ligne", ar: "تحويل عبر الإنترنت", en: "Online transfer" })}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate(hasToken ? '/dashboard' : '/login')}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 cursor-pointer shadow-md"
          >
            <Send className="h-4 w-4 rtl:-scale-x-100" /> {t('confirm_transfer')}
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
    <section id="features" className="distribution-section relative bg-white px-4 pb-28 pt-8 sm:pt-12">
      <div className="mx-auto max-w-3xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-25)] bg-[var(--accent-soft)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--accent-text)]">
          <Send className="h-3.5 w-3.5 rtl:-scale-x-100" /> {tr('home_features_badge', { fr: "Fonctionnalités", ar: "المزايا", en: "Features" })}
        </span>
        <h2
          className="distribution-heading font-display mt-6 text-4xl leading-[1.08] text-slate-900 sm:text-5xl md:text-6xl"
          data-motion="distribution-header"
        >
          {t('home_features_title')}
        </h2>
        <p className="mx-auto mt-5 max-w-lg text-base text-zinc-500 sm:text-lg">
          {tr('home_features_subtitle', { fr: "Dépenses, dépôts et virements réunis au même endroit.", ar: "المصاريف والإيداعات والتحويلات في مكان واحد.", en: "Expenses, deposits and transfers in one place." })}
        </p>
      </div>

      <div className="mx-auto mt-16 grid max-w-6xl items-center gap-14 lg:mt-20 lg:grid-cols-2 lg:gap-20">
        <div>
          <ul className="space-y-4">
            {features.map(({ id, icon: Icon, title, body }) => (
              <li
                key={id}
                className="feature-item group flex gap-4 rounded-2xl border border-transparent p-4 transition-colors hover:border-zinc-200 hover:bg-zinc-50/70"
                data-motion="feature-item"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-20)] transition-transform group-hover:scale-105">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-[17px] font-semibold text-slate-900">{title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-zinc-500">{body}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap items-center gap-3 ps-4">
            <button
              type="button"
              onClick={() => navigate(hasToken ? '/dashboard' : '/register')}
              className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 cursor-pointer shadow-md"
            >
              {hasToken ? t('nav_dashboard') : t('home_cta_start')} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </button>
            <a
              href="#security"
              onClick={(e) => scrollToSection(e, '#security')}
              className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-semibold text-slate-900 hover:text-[var(--accent-text)] cursor-pointer"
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

  return (
    <section id="security" className="relative border-t border-zinc-100 bg-zinc-50/50 px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-12 lg:grid-cols-3">
          <div data-motion="security-card" className="rounded-3xl border border-zinc-200/80 bg-white p-8 shadow-sm">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-25)]">
              <Lock className="h-6 w-6" />
            </div>
            <h3 className="font-display mt-6 text-2xl text-slate-900">{tr('home_sec_auth_title', { fr: "Sessions authentifiées", ar: "جلسات موثقة", en: "Authenticated sessions" })}</h3>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">
              {tr('home_sec_auth_body', { fr: "Connexion par Supabase ou par jetons JWT avec le serveur, et règles d’accès par utilisateur dans le cloud.", ar: "تسجيل الدخول عبر Supabase أو رموز JWT مع الخادم، وقواعد وصول لكل مستخدم في السحابة.", en: "Sign-in through Supabase or server-issued JWTs, with per-user access rules in the cloud." })}
            </p>
          </div>

          <div data-motion="security-card" className="rounded-3xl border border-zinc-200/80 bg-white p-8 shadow-sm">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-25)]">
              <Zap className="h-6 w-6" />
            </div>
            <h3 className="font-display mt-6 text-2xl text-slate-900">{tr('home_sec_offline_title', { fr: "Fonctionne hors-ligne", ar: "يعمل دون اتصال", en: "Works offline" })}</h3>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">
              {tr('home_sec_offline_body', { fr: "Dépenses et dépôts sont conservés sur votre appareil puis synchronisés. Les virements P2P exigent une connexion.", ar: "تُحفظ المصاريف والإيداعات على جهازك ثم تُزامن. التحويلات بين الحسابات تتطلب اتصالاً.", en: "Expenses and deposits are kept on your device and synced later. P2P transfers require a connection." })}
            </p>
          </div>

          <div data-motion="security-card" className="rounded-3xl border border-zinc-200/80 bg-white p-8 shadow-sm">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-25)]">
              <BarChart3 className="h-6 w-6" />
            </div>
            <h3 className="font-display mt-6 text-2xl text-slate-900">{tr('home_sec_analytics_title', { fr: "Analytique précise", ar: "تحليلات دقيقة", en: "Precise analytics" })}</h3>
            <p className="mt-3 text-sm leading-relaxed text-zinc-500">
              {tr('home_sec_analytics_body', { fr: "Suivi du solde, dépenses par catégorie et évolution sur 30 jours.", ar: "متابعة الرصيد والمصاريف حسب التصنيف وتطورها خلال 30 يوماً.", en: "Balance tracking, spending by category and a 30-day trend." })}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  10 · Luxury Footer                                                */
/* ------------------------------------------------------------------ */
function Footer({ hasToken }: { hasToken: boolean }) {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const tr = useTr()

  return (
    <footer className="border-t border-zinc-200 bg-white px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div>
            <Logo theme="light" />
            <p className="mt-3 max-w-md text-sm text-zinc-500">
              {tr('home_footer_tagline', { fr: "Le portefeuille intelligent pensé pour le dinar tunisien, en ligne comme hors-ligne.", ar: "المحفظة الذكية المصممة للدينار التونسي، متصلاً أو دون اتصال.", en: "The smart wallet built around the Tunisian dinar, online and offline." })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm text-zinc-600">
            <a
              href="#features"
              onClick={(e) => scrollToSection(e, '#features')}
              className="hover:text-slate-900 transition-colors"
            >
              {tr('home_nav_features', { fr: "Fonctionnalités", ar: "المزايا", en: "Features" })}
            </a>
            <a
              href="#security"
              onClick={(e) => scrollToSection(e, '#security')}
              className="hover:text-slate-900 transition-colors"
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
                  className="hover:text-slate-900 transition-colors cursor-pointer"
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

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-zinc-100 pt-8 text-xs text-zinc-400 sm:flex-row">
          <p>© {new Date().getFullYear()} Vaultis SmartWallet</p>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)] animate-pulse" />
            <span className="text-zinc-600 font-medium" dir="ltr">Offline-First</span>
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
  const containerRef = useRef<HTMLDivElement | null>(null)

  useGSAP(
    () => {
      // gsap.matchMedia reverts these automatically when the queries stop matching.
      // Nothing animates for visitors who prefer reduced motion.
      const mm = gsap.matchMedia()

      // Desktop only: full interactive scrollytelling parallax & 3D tilt
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        // 1 · Concentric Radar Rings Parallax Scrub
        gsap.to('[data-parallax="radar"]', {
          scale: 1.15,
          opacity: 0.08,
          ease: 'none',
          scrollTrigger: {
            trigger: '#hero',
            start: 'top top',
            end: 'bottom top',
            scrub: 1,
          },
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
          scrollTrigger: {
            trigger: '#hero',
            start: 'top top',
            end: 'bottom top',
            scrub: 1,
          },
        })

        gsap.to('[data-parallax="phone-wrap"]', {
          y: 40,
          ease: 'none',
          scrollTrigger: {
            trigger: '#hero',
            start: 'top top',
            end: 'bottom top',
            scrub: 1,
          },
        })

        // 3 · Floating Micro-Cards Differential Parallax Speed
        gsap.to('[data-parallax="card-1"]', {
          y: -60,
          ease: 'none',
          scrollTrigger: {
            trigger: '#hero',
            start: 'top top',
            end: 'bottom top',
            scrub: 1.2,
          },
        })

        gsap.to('[data-parallax="card-2"]', {
          y: -90,
          ease: 'none',
          scrollTrigger: {
            trigger: '#hero',
            start: 'top top',
            end: 'bottom top',
            scrub: 1.2,
          },
        })

        gsap.to('[data-parallax="card-3"]', {
          y: -35,
          ease: 'none',
          scrollTrigger: {
            trigger: '#hero',
            start: 'top top',
            end: 'bottom top',
            scrub: 1.2,
          },
        })
      })

      // Standard section entrance animations across viewports
      mm.add('(prefers-reduced-motion: no-preference)', () => {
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
          stagger: 0.1,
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
      className="font-ui min-h-screen bg-white antialiased selection:bg-[var(--accent)] selection:text-[var(--accent-ink)]"
      style={THEME_VARS as CSSProperties}
    >
      <Navbar hasToken={hasToken} demo={demo} />
      <main>
        <Hero hasToken={hasToken} demo={demo} />
        <DistributionSection hasToken={hasToken} />
        <SecuritySection />
      </main>
      <Footer hasToken={hasToken} />
    </div>
  )
}