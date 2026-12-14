import { useState, useRef, type CSSProperties, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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

// ScrollTrigger is registered later, inside the desktop media query only:
// registering it attaches scroll listeners, which phones and tablets must not pay for.
if (typeof window !== 'undefined') {
  gsap.registerPlugin(useGSAP)
}

/* ------------------------------------------------------------------ */
/*  Emerald Theme Tokens                                              */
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
}

/**
 * Forest-obsidian that eases into the neutral light canvas.
 * Stops are anchored to the bottom so the transition stays behind the phone at any height.
 */
const HERO_BACKGROUND = `linear-gradient(180deg, ${[
  '#071410 0',
  '#0c1f18 calc(100% - 380px)',
  '#1b3128 calc(100% - 300px)',
  '#455a51 calc(100% - 220px)',
  '#8d9c95 calc(100% - 150px)',
  '#cdd4d0 calc(100% - 80px)',
  '#eceeec calc(100% - 36px)',
  '#f6f7f5 100%',
].join(', ')})`

/** Vaultis Platinum Elite: emerald-obsidian metal with a diagonal sheen. */
const PLATINUM_CARD_BACKGROUND = [
  'linear-gradient(115deg, transparent 32%, rgba(255,255,255,0.09) 46%, transparent 60%)',
  'linear-gradient(135deg, #0b241b 0%, #0f3d2e 45%, #071913 100%)',
].join(', ')

const CHIP_CLASS =
  'rounded-md bg-[linear-gradient(135deg,#f8fafc,#cbd5e1_45%,#94a3b8)] ring-1 ring-black/10'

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
          className={`rounded-full px-2 py-1 text-[11px] font-semibold uppercase transition-colors cursor-pointer ${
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
/*  1 · Floating Navigation                                           */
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
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-full border border-white/10 bg-[#071410]/90 py-2 ps-3 pe-2 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.5)] backdrop-blur-md sm:py-2.5 sm:ps-5 sm:pe-2.5">
        <Logo theme="dark" compact className="sm:hidden" />
        <Logo theme="dark" className="hidden sm:flex" />

        <ul className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <li key={link.id}>
              <a
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className="rounded-full px-4 py-2 text-sm text-[#D4D4D8] transition-colors hover:bg-white/[0.06] hover:text-white cursor-pointer"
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
              className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--accent-40)] px-3 py-2 text-xs font-semibold text-[var(--accent-light)] transition-colors hover:bg-[var(--accent-15)] disabled:opacity-60 sm:inline-flex cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden /> {demo.loading ? t('loading') : t('home_cta_demo')}
            </button>
          )}
          {hasToken ? (
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="whitespace-nowrap rounded-full bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] transition hover:brightness-110 sm:px-5 sm:py-2.5 sm:text-sm cursor-pointer"
            >
              {t('nav_dashboard')}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="hidden whitespace-nowrap rounded-full px-4 py-2 text-sm text-[#D4D4D8] transition-colors hover:text-white md:inline-flex cursor-pointer"
              >
                {t('home_cta_login')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="hidden whitespace-nowrap rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-ink)] transition hover:brightness-110 md:inline-flex cursor-pointer"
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
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white hover:bg-white/10 lg:hidden cursor-pointer"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="mx-auto mt-2 max-w-6xl rounded-3xl border border-white/10 bg-[#071410] p-3 shadow-xl lg:hidden">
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
          <div className="mt-2 flex flex-col gap-2 border-t border-white/10 pt-3">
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
                  onClick={demo.start}
                  disabled={demo.loading}
                  aria-busy={demo.loading}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--accent-40)] px-4 py-3 text-sm font-semibold text-[var(--accent-light)] disabled:opacity-60 sm:hidden"
                >
                  <Play className="h-4 w-4 rtl:rotate-180" aria-hidden /> {demo.loading ? t('loading') : t('home_cta_demo')}
                </button>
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
/*  2 · Concentric Orbital Network (desktop only)                     */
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
      className="orbit-network pointer-events-none absolute left-1/2 top-[40%] hidden h-[1240px] w-[1240px] -translate-x-1/2 -translate-y-1/2 opacity-20 [mask-image:radial-gradient(circle,black_40%,transparent_70%)] lg:block"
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
              <span className="sw-glow absolute -left-1 -top-1 h-2 w-2 rounded-full bg-[var(--accent-light)]" />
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
    <div className="font-ui relative h-full w-full overflow-hidden rounded-[2.6rem] bg-[#090b0a] text-white">
      {/* Status bar */}
      <div className="relative flex items-center justify-between px-7 pt-4 text-[11px] font-semibold text-zinc-300">
        <span className="tabular-nums">9:41</span>
        <span className="flex items-center gap-1.5">
          <Signal className="h-3 w-3" />
          <Wifi className="h-3 w-3" />
          <BatteryFull className="h-4 w-4" />
        </span>
      </div>

      {/* Dynamic island */}
      <div className="absolute left-1/2 top-2.5 h-[26px] w-[92px] -translate-x-1/2 rounded-full bg-black" />

      <div className="relative px-5 pt-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-[#047857] text-[11px] font-bold text-white ring-1 ring-white/10">
              AE
            </div>
            <div className="leading-tight">
              <p className="text-[10px] text-zinc-400">{t('greeting_evening')}</p>
              <p className="text-[13px] font-semibold">Adem Elwafi</p>
            </div>
          </div>
          <button
            type="button"
            className="relative grid h-9 w-9 place-items-center rounded-full border border-white/[0.08] bg-white/[0.04]"
            aria-label={t('nav_notifications')}
          >
            <Bell className="h-4 w-4 text-zinc-300" />
            <span className="absolute end-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          </button>
        </div>

        {/* Balance */}
        <p className="mt-6 text-[11px] uppercase tracking-[0.16em] text-zinc-400">{t('balance_label')}</p>
        <p className="mt-1 text-[28px] font-semibold tabular-nums tracking-tight text-white" dir="ltr">{showcaseAmount(language, '2 450', '750')}</p>

        {/* Quick Actions */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] py-2.5 text-[12px] font-semibold text-[var(--accent-ink)] transition hover:brightness-110 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.6} /> {t('deposit')}
          </button>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="flex items-center justify-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.05] py-2.5 text-[12px] font-semibold transition-colors hover:bg-white/[0.09] cursor-pointer"
          >
            <ArrowUpRight className="h-3.5 w-3.5" /> {t('withdraw')}
          </button>
        </div>

        {/* Vaultis Platinum Elite card */}
        <div
          className="relative mt-5 flex h-[148px] flex-col justify-between overflow-hidden rounded-2xl border border-emerald-400/20 p-4 text-white"
          style={{ background: PLATINUM_CARD_BACKGROUND }}
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="font-display text-[19px] italic leading-none">Vaultis</p>
              <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.22em] text-emerald-200/70">Platinum Elite</p>
            </div>
            <Nfc className="h-5 w-5 text-white/60" />
          </div>
          <div className={`relative h-7 w-9 ${CHIP_CLASS}`}>
            <div className="absolute inset-x-1.5 top-1/2 h-px bg-black/20" />
            <div className="absolute inset-y-1 left-1/2 w-px bg-black/20" />
          </div>
          <div className="flex items-end justify-between" dir="ltr">
            <p className="whitespace-nowrap font-mono text-[12px] tabular-nums tracking-[0.1em] text-white/85">•••• •••• •••• 4821</p>
            <p className="text-[10px] font-semibold tabular-nums text-white/60">09/29</p>
          </div>
        </div>

        {/* Recent Transfers */}
        <div className="mt-5 flex items-center justify-between">
          <p className="text-[13px] font-semibold text-white">{t('recent_activity')}</p>
          <p className="text-[11px] font-medium text-[var(--accent-light)]">{t('view_all')}</p>
        </div>
        <ul className="mt-2.5 border-t border-white/[0.08]">
          {transfers.map((item) => (
            <li key={item.id} className="flex items-center gap-3 border-b border-white/[0.08] py-2.5">
              <div
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                  item.in ? 'bg-emerald-500/10 text-emerald-400' : 'bg-white/[0.05] text-zinc-300'
                }`}
              >
                {item.in ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-white">{item.name}</p>
                <p className="text-[10px] text-zinc-400">{item.meta}</p>
              </div>
              <p dir="ltr" className={`text-[12px] font-semibold tabular-nums ${item.in ? 'text-emerald-400' : 'text-zinc-200'}`}>
                {item.amount}
              </p>
            </li>
          ))}
        </ul>
      </div>

      {/* Tab bar */}
      <div className="absolute inset-x-4 bottom-4 flex items-center justify-around rounded-full border border-white/[0.08] bg-[#141916] py-3">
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
      className="hero-phone-wrap relative mx-auto w-[300px] max-w-full sm:w-[330px] lg:[perspective:2200px]"
      data-parallax="phone-wrap"
    >
      <div className="lg:motion-safe:animate-[sw-float_7s_ease-in-out_infinite]">
        <div
          className="hero-phone relative h-[640px] sm:h-[690px] [transform:none] lg:[transform:rotateX(8deg)_rotateY(-10deg)_rotateZ(1deg)] lg:[transform-style:preserve-3d] [mask-image:linear-gradient(to_bottom,black_64%,transparent_96%)] [-webkit-mask-image:linear-gradient(to_bottom,black_64%,transparent_96%)]"
          data-parallax="phone"
        >
          {/* Titanium Frame */}
          <div className="absolute inset-0 rounded-[3.1rem] bg-[linear-gradient(145deg,#5B5B63_0%,#2A2A30_30%,#1A1A1F_60%,#4A4A52_100%)] p-[10px] shadow-[0_24px_48px_-24px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.25)] lg:shadow-[0_50px_100px_-30px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.25)]">
            <div className="h-full w-full rounded-[2.65rem] bg-black p-[3px]">
              <PhoneScreen />
            </div>
          </div>
          {/* Side Buttons */}
          <span className="absolute -left-[3px] top-32 h-16 w-[3px] rounded-l bg-zinc-600" />
          <span className="absolute -left-[3px] top-52 h-16 w-[3px] rounded-l bg-zinc-600" />
          <span className="absolute -right-[3px] top-40 h-24 w-[3px] rounded-r bg-zinc-600" />
          {/* Glass Reflection */}
          <div className="pointer-events-none absolute inset-0 rounded-[3.1rem] bg-[linear-gradient(115deg,rgba(255,255,255,0.10)_0%,transparent_28%,transparent_70%,rgba(255,255,255,0.04)_100%)]" />
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  5 · Floating Micro-Cards (desktop only)                           */
/* ------------------------------------------------------------------ */
function FloatingCards() {
  const tr = useTr()

  return (
    <>
      {/* Top-left — Vision */}
      <div
        data-parallax="card-1"
        className="floating-card-1 absolute left-[4%] top-[8%] hidden w-[230px] lg:block xl:left-[10%]"
      >
        <div className="sw-float-2 rounded-2xl border border-white/10 bg-[#10261d] p-4 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.7)]">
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
        <div className="sw-float-3 rounded-2xl border border-white/10 bg-[#0a1a14] p-4 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.7)]">
          <span className="flex items-center gap-2 text-[12px] text-zinc-300">
            <Zap className="h-3.5 w-3.5 text-[var(--accent-light)]" /> {tr('home_card_precision', { fr: "Précision millimes", ar: "دقة المليم", en: "Millime precision" })}
          </span>
          <p className="mt-2 text-[28px] font-semibold tabular-nums tracking-tight text-white" dir="ltr">
            0,001 <span className="text-[14px] font-medium text-zinc-400">DT</span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-full rounded-full bg-[var(--accent)]" />
          </div>
        </div>
      </div>

      {/* Bottom-left — Light card sitting in the transition to the canvas */}
      <div
        data-parallax="card-3"
        className="floating-card-3 absolute bottom-[30%] left-[6%] hidden lg:flex xl:left-[13%]"
      >
        <div className="sw-float flex items-center gap-3 rounded-full border border-[#e4e7e4] bg-white py-2 ps-2 pe-5 shadow-[0_14px_30px_-16px_rgba(15,23,42,0.35)]">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#0c1f18] text-white">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <p className="flex items-center gap-1 text-[12px] font-semibold text-slate-900">
              {tr('home_card_offline_title', { fr: "Données sur votre appareil", ar: "بياناتك على جهازك", en: "Data on your device" })}
            </p>
            <p className="text-[11px] text-zinc-600" dir="ltr">Offline-First · 0s Cold Start</p>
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

  return (
    <section
      id="hero"
      className="hero-section relative isolate overflow-hidden pt-28 sm:pt-36"
      style={{ background: HERO_BACKGROUND }}
    >
      {/* Copy */}
      <div className="relative z-10 mx-auto max-w-4xl px-5 text-center sm:px-4">
        <a
          href="#features"
          onClick={(e) => scrollToSection(e, '#features')}
          className="hero-badge group inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1.5 ps-2 pe-3.5 text-[12px] text-zinc-300 transition-colors hover:border-[var(--accent-40)] sm:text-[13px]"
          data-motion="badge"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent-light)]" />
          <span>{t('home_hero_eyebrow')}</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--accent-light)] transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
        </a>

        <h1
          className="hero-headline font-display mt-5 text-4xl leading-[1.12] text-white sm:mt-7 sm:text-5xl md:text-6xl"
          data-motion="headline"
        >
          {t('home_hero_title')}
        </h1>

        <p
          className="hero-subhead mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#a9b8b1] sm:mt-6 sm:text-lg"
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
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-100 disabled:opacity-60 sm:w-auto cursor-pointer"
            >
              <Play className="h-4 w-4 rtl:rotate-180" aria-hidden /> {demo.loading ? t('loading') : t('home_cta_demo')}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(hasToken ? '/dashboard' : '/register')}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-7 py-3.5 text-sm font-semibold text-[var(--accent-ink)] transition hover:brightness-110 sm:w-auto cursor-pointer"
          >
            {hasToken ? t('nav_dashboard') : t('home_cta_start')} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        </div>
      </div>

      {/* Centerpiece Visual */}
      <div className="relative mx-auto mt-12 max-w-7xl px-4 sm:mt-20">
        <Orbits />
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
      <div className="relative overflow-hidden rounded-[2rem] border border-[#e4e7e4] bg-white p-4 shadow-sm sm:p-8">
        {/* Floating Platinum Card */}
        <div
          className="relative mx-auto h-[190px] w-[88%] -rotate-[4deg] overflow-hidden rounded-2xl border border-emerald-400/20 p-5 text-white shadow-[0_18px_32px_-20px_rgba(7,25,19,0.7)] transition-transform duration-500 hover:rotate-0"
          style={{ background: PLATINUM_CARD_BACKGROUND }}
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="font-display text-2xl italic leading-none">Vaultis</p>
              <p className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.24em] text-emerald-200/70">Platinum Elite</p>
            </div>
            <Nfc className="h-5 w-5 text-white/60" />
          </div>
          <div className={`relative mt-3 h-8 w-11 ${CHIP_CLASS}`} />
          <p className="relative mt-3 font-mono text-sm tabular-nums tracking-[0.2em] text-white/85" dir="ltr">•••• •••• •••• 9032</p>
        </div>

        {/* Send Money Widget */}
        <div className="relative -mt-10 rounded-2xl border border-[#e4e7e4] bg-white p-4 shadow-[0_14px_30px_-22px_rgba(15,23,42,0.35)] sm:p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-900">{t('mode_p2p')}</p>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]">
              {tr('home_mockup_preview', { fr: "Aperçu", ar: "معاينة", en: "Preview" })}
            </span>
          </div>

          <div className="mt-4 flex items-center gap-2">
            {[
              ['YB', '#047857'],
              ['MT', '#0F172A'],
              ['SL', '#64748B'],
            ].map(([initials, color], i) => (
              <span
                key={initials}
                className={`grid h-10 w-10 place-items-center rounded-full text-xs font-semibold text-white ${
                  i === 0 ? 'ring-2 ring-[var(--accent)] ring-offset-2' : ''
                }`}
                style={{ background: color }}
              >
                {initials}
              </span>
            ))}
            <span className="grid h-10 w-10 place-items-center rounded-full border border-dashed border-zinc-300 text-zinc-500 hover:border-zinc-400 transition-colors cursor-pointer">
              <Plus className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-2 rounded-xl border border-[#e4e7e4] bg-[#f6f7f5] px-4 py-3">
            <div>
              <p className="text-[11px] text-zinc-600">{tr('home_mockup_to', { fr: "Vers", ar: "إلى", en: "To" })} Yasmine Ben Ali</p>
              <p className="text-2xl font-semibold tabular-nums tracking-tight text-slate-900" dir="ltr">{showcaseAmount(language, '250', '000')}</p>
            </div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-[var(--accent-text)]">
              <Check className="h-3.5 w-3.5" /> {tr('home_mockup_online', { fr: "Virement en ligne", ar: "تحويل عبر الإنترنت", en: "Online transfer" })}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate(hasToken ? '/dashboard' : '/login')}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#047857] py-3 text-sm font-semibold text-white transition hover:brightness-110 cursor-pointer"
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
    <section id="features" className="distribution-section relative bg-[#f6f7f5] px-4 pb-20 pt-10 sm:pb-28 sm:pt-12">
      <div className="mx-auto max-w-3xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-25)] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[var(--accent-text)]">
          <Send className="h-3.5 w-3.5 rtl:-scale-x-100" /> {tr('home_features_badge', { fr: "Fonctionnalités", ar: "المزايا", en: "Features" })}
        </span>
        <h2
          className="distribution-heading font-display mt-5 text-4xl leading-[1.08] text-slate-900 sm:mt-6 sm:text-5xl md:text-6xl"
          data-motion="distribution-header"
        >
          {t('home_features_title')}
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-base text-zinc-600 sm:mt-5 sm:text-lg">
          {tr('home_features_subtitle', { fr: "Dépenses, dépôts et virements réunis au même endroit.", ar: "المصاريف والإيداعات والتحويلات في مكان واحد.", en: "Expenses, deposits and transfers in one place." })}
        </p>
      </div>

      <div className="mx-auto mt-10 grid max-w-6xl items-center gap-10 sm:mt-16 lg:mt-20 lg:grid-cols-2 lg:gap-20">
        <div className="min-w-0">
          <ul className="space-y-3">
            {features.map(({ id, icon: Icon, title, body }) => (
              <li
                key={id}
                className="feature-item flex gap-4 rounded-2xl border border-[#e4e7e4] bg-white p-4"
                data-motion="feature-item"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-20)]">
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[17px] font-semibold text-slate-900">{title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-zinc-600">{body}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8 sm:ps-4">
            <button
              type="button"
              onClick={() => navigate(hasToken ? '/dashboard' : '/register')}
              className="inline-flex items-center gap-2 rounded-full bg-[#047857] px-6 py-3 text-sm font-semibold text-white transition hover:brightness-110 cursor-pointer"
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
    <section id="security" className="relative border-t border-[#e4e7e4] bg-[#f6f7f5] px-4 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-3 lg:gap-8">
          {cards.map(({ id, icon: Icon, title, body }) => (
            <div key={id} data-motion="security-card" className="rounded-3xl border border-[#e4e7e4] bg-white p-6 sm:p-8">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-25)]">
                <Icon className="h-6 w-6" />
              </div>
              <h3 className="font-display mt-5 text-2xl text-slate-900 sm:mt-6">{title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-600">{body}</p>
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
    <footer className="border-t border-[#e4e7e4] bg-[#f6f7f5] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-6xl rounded-3xl border border-[#e4e7e4] bg-white p-6 sm:p-10">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div>
            <Logo theme="light" />
            <p className="mt-3 max-w-md text-sm text-zinc-600">
              {tr('home_footer_tagline', { fr: "Le portefeuille intelligent pensé pour le dinar tunisien, en ligne comme hors-ligne.", ar: "المحفظة الذكية المصممة للدينار التونسي، متصلاً أو دون اتصال.", en: "The smart wallet built around the Tunisian dinar, online and offline." })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-zinc-600">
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

        <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-[#e4e7e4] pt-6 text-xs text-zinc-700 sm:mt-12 sm:flex-row sm:pt-8">
          <p>© {new Date().getFullYear()} Vaultis SmartWallet</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link to="/privacy" className="text-zinc-700 hover:underline">
              {tr('home_footer_privacy', { fr: 'Confidentialité', en: 'Privacy', ar: 'الخصوصية' })}
            </Link>
            <Link to="/terms" className="text-zinc-700 hover:underline">
              {tr('home_footer_terms', { fr: 'Conditions', en: 'Terms', ar: 'الشروط' })}
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
            <span className="text-zinc-700 font-medium" dir="ltr">Offline-First</span>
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

        // 1 · Concentric Radar Rings Parallax Scrub
        gsap.to('[data-parallax="radar"]', {
          scale: 1.15,
          opacity: 0.08,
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

        // 3 · Floating Micro-Cards Differential Parallax Speed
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
      className="font-ui min-h-screen overflow-x-clip bg-[#f6f7f5] antialiased selection:bg-[var(--accent)] selection:text-[var(--accent-ink)]"
      style={THEME_VARS as CSSProperties}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-900 focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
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
