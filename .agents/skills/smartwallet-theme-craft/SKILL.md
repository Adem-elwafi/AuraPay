---
name: smartwallet-theme-craft
description: >-
  Craft-first visual theme, framed hub shell, flat single-accent surface system,
  shared primitives, straightened architectural SVGs, V-monogram branding/PWA icons,
  and FinBank/Wefha refactor skill for Vaultis SmartWallet (React 19 + TypeScript 6
  + Vite 8 + Tailwind CSS v4 + RTL Arabic / LTR French & English). Enforces the
  5 Anti-AI-Slop Rules, Wefha outer hub frame, FinBank card + ArcGauge, and full
  elimination of hardcoded colors/gradients/shadows outside overlays.
---

# Vaultis SmartWallet Theme & Component Architecture Skill (v4 — FinBank + Wefha + 5 Anti-Slop Rules)

Target Workspace: `C:\Users\Adem\Desktop\smart-wallet\smart-wallet-ui`
Mandatory Layout Invariants: `.agents/skills/smartwallet-responsive-ui/SKILL.md`

---

## 0. Non-Negotiable Visual Rules (Video 5-Rules + FinBank + Wefha)

1. **One Flat Solid Purposeful Color (`لون واحد ثابت`)**:
   - **Zero** decorative linear/radial gradients on buttons, progress bars, `Card` variants, `EliteCard`, `BottomNav` `+` CTA, hero backgrounds, or stat panels.
2. **Zero Colored Icon Boxes (`الرقم هو البطل`)**:
   - Numbers lead directly. Remove colored squircle/circle icon backdrops in `StatCards`, `BalancePanel`, `HomePage` floating cards, and summary tiles. Keep thin neutral or quiet inline icons where functional (nav, inputs, buttons).
3. **Clear Typographic Hierarchy**:
   - One bold primary hero figure (`text-2xl`/`3xl`), compact secondary figures (`text-base`/`lg`), strictly `tabular-nums` (`tabular`) across all monetary amounts and percentages.
4. **Crisp `1px` Hairlines, Tighter Radii, Shadows ONLY on Overlays**:
   - Cards: `rounded-xl` (`12px`), `border border-[var(--line)]`, `shadow-none` (`--shadow-card: none`).
   - Buttons / Inputs / Nav items: `rounded-lg` (`8px`). Inputs use `--control-bg` inset wells.
   - Chips / Tags / Badges: `rounded-md` (`6px`).
   - `shadow-[var(--shadow-elevated)]` ONLY on true floating overlays (`BottomSheet`, `CommandPalette`, `SyncCenterDrawer`, `DayDetailsModal`, `ToastContext`, `TransactionUndoToast`, `PwaInstallPrompt`, popover dropdowns).
5. **Quiet Inline Deltas & Date Period (`No Pill-Badge Clutter`)**:
   - Render `Delta` and status indicators (`StatusDot`) as quiet inline text/dots (`↗ +12.5%` / `● On Track`), not bordered rounded-full neon stickers.

---

## 1. Exact Design Tokens (`src/index.css`)

Keep `THEMES = ["emerald", "dark"]` in `ThemeProvider.tsx` (`?theme=emerald|dark|light|gold` backwards compatible).

### Light Mode (`:root`, `[data-theme="emerald"]`, `[data-theme="light"]`)
- **Outer Hub Frame (`Wefha`)**:
  - `--frame-bg: #155263;`
  - `--frame-surface: rgba(255, 255, 255, 0.10);`
  - `--frame-surface-hover: rgba(255, 255, 255, 0.16);`
  - `--frame-border: rgba(255, 255, 255, 0.14);`
  - `--frame-text: #f3f8f9;`
  - `--frame-muted: rgba(243, 248, 249, 0.72);`
  - `--frame-active-bg: #ffffff;`
  - `--frame-active-ink: #155263;`
- **Inner Canvas & Surfaces**:
  - `--bg: #eef2f5;`, `--bg-2: #e5ebf0;`
  - `--surface: #ffffff;`, `--surface-1: #ffffff;`, `--surface-2: #f4f7f9;`, `--surface-3: #e8eef2;`, `--surface-overlay: #ffffff;`
  - `--control-bg: #f1f5f7;`, `--control-border: rgba(15, 23, 42, 0.11);`
- **Borders & Overlays**:
  - `--line: rgba(15, 23, 42, 0.09);`, `--line-strong: rgba(15, 23, 42, 0.16);`, `--border: rgba(15, 23, 42, 0.09);`
  - `--shadow-card: none;`, `--shadow-glow: none;`
  - `--shadow-elevated: 0 20px 44px -16px rgba(15, 31, 38, 0.24), 0 0 0 1px rgba(15, 31, 38, 0.08);`
- **Text Hierarchy**:
  - `--text: #0f1f26;`, `--fg: #0f1f26;`, `--text-secondary: #334852;`, `--muted: #5d727c;`, `--subtle: #83969f;`
- **Single Wise Accent (`FinBank` Teal-Slate)**:
  - `--accent: #155263;`, `--accent-light: #1e6b80;`, `--accent-strong: #114351;`, `--accent-ink: #ffffff;`, `--accent-text: #155263;`
  - `--accent-soft: rgba(21, 82, 99, 0.09);`
  - `--accent-10`..`--accent-40`: `rgba(21, 82, 99, 0.10..0.40);`
- **Card & Semantic Status**:
  - `--card-bg: #155263;`, `--card-back: #8ca8b0;`, `--card-ink: #ffffff;`, `--card-grad: #155263;`
  - `--positive: #0f766e;`, `--positive-soft: rgba(15, 118, 110, 0.10);`
  - `--negative: #be123c;`, `--negative-soft: rgba(190, 18, 60, 0.10);`, `--negative-15: rgba(190, 18, 60, 0.10);`, `--danger: #be123c;`
  - `--warning: #b45309;`, `--warning-soft: rgba(180, 83, 9, 0.10);`
  - `--info: #1d4ed8;`, `--info-soft: rgba(29, 78, 216, 0.10);`
  - `--glass-bg: rgba(255, 255, 255, 0.96);`, `--aura-1: transparent;`, `--aura-2: transparent;`
- **Sidebar Aliases**: Map `--sidebar-bg` → `var(--frame-bg)`, `--sidebar-surface` → `var(--frame-surface)`, `--sidebar-surface-hover` → `var(--frame-surface-hover)`, `--sidebar-border` → `var(--frame-border)`, `--sidebar-text` → `var(--frame-text)`, `--sidebar-muted` → `var(--frame-muted)`, `--sidebar-accent` → `var(--frame-active-ink)`, `--sidebar-accent-soft` → `var(--frame-active-bg)`.

### Dark Mode (`[data-theme="dark"]`, `[data-theme="gold"]`)
- **Outer Hub Frame**:
  - `--frame-bg: #0f1620;`
  - `--frame-surface: rgba(255, 255, 255, 0.06);`
  - `--frame-surface-hover: rgba(255, 255, 255, 0.11);`
  - `--frame-border: rgba(255, 255, 255, 0.08);`
  - `--frame-text: #eef3f6;`
  - `--frame-muted: rgba(238, 243, 246, 0.62);`
  - `--frame-active-bg: #266b7e;`
  - `--frame-active-ink: #ffffff;`
- **Canvas & Surfaces**:
  - `--bg: #0a0d12;`, `--bg-2: #0f141c;`
  - `--surface: #12171f;`, `--surface-1: #151b24;`, `--surface-2: #171e28;`, `--surface-overlay: #18202b;`, `--surface-3: #1f2835;`
  - `--control-bg: #0c1016;`, `--control-border: rgba(255, 255, 255, 0.10);`
- **Borders & Overlays**:
  - `--line: rgba(255, 255, 255, 0.08);`, `--line-strong: rgba(255, 255, 255, 0.15);`, `--border: rgba(255, 255, 255, 0.08);`
  - `--shadow-card: none;`, `--shadow-glow: none;`
  - `--shadow-elevated: 0 24px 54px -16px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.08);`
- **Text Hierarchy**:
  - `--text: #f1f5f7;`, `--fg: #f1f5f7;`, `--text-secondary: #cbd5dc;`, `--muted: #8b9aa4;`, `--subtle: #64737e;`
- **Single Accent (Muted Steel-Teal)**:
  - `--accent: #3b8ea5;`, `--accent-light: #6ec2d8;`, `--accent-strong: #2d7387;`, `--accent-ink: #071317;`, `--accent-text: #6ec2d8;`
  - `--accent-soft: rgba(59, 142, 165, 0.14);`
  - `--accent-10`..`--accent-40`: `rgba(59, 142, 165, 0.10..0.40);`
- **Card & Semantic Status**:
  - `--card-bg: #173b47;`, `--card-back: #244b57;`, `--card-ink: #f4f8fa;`, `--card-grad: #173b47;`
  - `--positive: #34d399;`, `--positive-soft: rgba(52, 211, 153, 0.12);`
  - `--negative: #fb7185;`, `--negative-soft: rgba(251, 113, 133, 0.12);`, `--negative-15: rgba(251, 113, 133, 0.12);`, `--danger: #fb7185;`
  - `--warning: #fbbf24;`, `--warning-soft: rgba(251, 191, 36, 0.12);`
  - `--info: #60a5fa;`, `--info-soft: rgba(96, 165, 250, 0.14);`
  - `--glass-bg: rgba(18, 23, 31, 0.96);`, `--aura-1: transparent;`, `--aura-2: transparent;`

---

## 2. Structural Shell (`Wefha`) & Core Components

- **`Layout.tsx` + `Sidebar.tsx` + `Navbar.tsx` + `BottomNav.tsx`**:
  - On `md+`: render an outer `bg-[var(--frame-bg)]` bezel frame enclosing the start-edge `Sidebar` rail/drawer flush inside the colored frame and a rounded inner workspace canvas (`md:rounded-[18px] bg-[var(--bg)] min-h-[calc(100dvh-1.5rem)]`) containing the clean top header (`Navbar` integrated into the workspace, not detached floating glass) and `<main>`. Preserve collapsible expanded rail behavior (`collapsed` / `onToggle` / `onCollapse`), RTL (`ps-` / `ms-` / logical start edge), and mobile slide-out drawer (`mobileOpen`).
  - `BottomNav.tsx`: Flat surface top border `1px`, solid `bg-[var(--accent)] text-[var(--accent-ink)] rounded-xl` raised center `+` button (zero gradient/glow!).
- **`EliteCard.tsx` (`FinBank`)**:
  - Preserve `@container/card`, `cqi` balance scaling, `max-w-[430px] min-h-[192px] min-[380px]:aspect-[1.586] max-h-[268px]`, `MoneyValue`, copy & discreet toggle.
  - Render an overlapping matte rear silhouette card (`bg-[var(--card-back)] opacity-45 rounded-xl`) behind the main flat matte card (`bg-[var(--card-bg)] text-[var(--card-ink)] rounded-xl`), subtle concentric corner arc watermark (`opacity-[0.12]`), metallic flat chip, and bottom PAN + expiry row. Zero neon glow, zero gradients, zero frosted glass strip clutter.
- **`primitives.tsx` (`ArcGauge`, `StatusDot`, flat `Delta`, flat `ProgressBar`, `Card.tsx`, `Button.tsx`)**:
  - Add **`ArcGauge`**: shared semi-circular SVG gauge (`value`, `max`, `label`, `statusLabel`, `tone`) with flat track (`var(--surface-3)`) and solid stroke (`var(--accent)` / semantic tone).
  - Add **`StatusDot`**: quiet inline status dot + text (`positive | warning | negative | info | neutral`).
  - Flatten `Delta` (quiet inline directional indicator, zero pill border), `ProgressBar` (solid flat `h-1.5` rounded-full fill, zero gradient), `Card` (`rounded-xl border border-[var(--line)] shadow-none`, no gradients in `hero`/`tinted`), and `Button` (`rounded-lg`, solid flat `bg-[var(--accent)]`, zero gradients).
- **`Logo.tsx` & PWA App Icons (`public/*`, `index.html`, `vite.config.ts`, `scripts/generate-pwa-icons.mjs`)**:
  - Replace the complex multi-gradient shield SVG & glowing dot in `Logo.tsx` with a flat rounded square (`rounded-lg`) containing a crisp geometric **`V` monogram** `<svg viewBox="0 0 32 32">` (`stroke-width="3.6"`) matching the preview (`VAULTIS` / `Smart Wallet` beside it when `!compact`).
  - Update `scripts/generate-pwa-icons.mjs`, `public/favicon.svg`, `public/vaultis-icon.svg`, `public/vaultis-logo-full.svg`, `index.html`, and `vite.config.ts` (`theme_color: '#155263'`, `background_color: '#155263'`), then run `npm run icons` so `pwa-192x192.png`, `pwa-512x512.png`, and `apple-touch-icon.png` show the clean `#155263` + white `V` badge.
- **Auth (`UnifiedAuthLayout.tsx`, `Login.tsx`, `Register.tsx`) & Straightened SVGs (`FintechBackgroundDecor.tsx`, `VaultisMascot.tsx`)**:
  - `UnifiedAuthLayout.tsx`: Replace emerald gradient panel with flat `bg-[var(--frame-bg)] text-[var(--frame-text)]`, use clean `--surface` / `--control-bg` inputs and `--accent` CTA buttons (`rounded-lg`).
  - `FintechBackgroundDecor.tsx`: Keep all 3 SVG exports (`FintechStatsCorner`, `FintechCashFlowCorner`, `FintechBankPattern`) mounted, but straighten every rosette/petal/arch/dome/radial-glow into crisp `0°/90°` orthogonal fintech blueprint lines, stepped trend polylines, rectangular column bars, square junction nodes, and corner brackets (`┌ ┐ └ ┘`) colored with `var(--accent)` / `var(--line)` / `currentColor`.
  - `VaultisMascot.tsx`: Harmonize colors & speech tag to clean flat teal-slate / matte neutral styling matching the frame panel (zero harsh emerald borders or heavy glow).
- **Landing Page (`HomePage.tsx`)**:
  - Align `Hero` onto `bg-[var(--frame-bg)]` framing cleanly into `bg-[var(--bg)]` canvas; replace circular `Orbits` with a crisp straight orthogonal `BlueprintGrid` SVG (`rgba(255,255,255,0.12)` hairlines + crosshair ticks); flatten `FloatingCards`, `DistributionSection`, `TransferMockup` (single-accent `FinBank` card), `SecuritySection` (`1px` flat cards), and `Footer` onto shared palette tokens (`--bg`, `--surface`, `--line`, `--accent`).
  - **Real Mobile Home Screen Mockup (`PhoneScreen`)**: Mirror our real mobile app home screen inside the iPhone bezel (`Navbar` top strip with compact `V` logo + title + search/bell/AE avatar → `Dashboard` + date subtitle → 2 quick pills (`Add Expense` / `Add Income`) → `BalancePanel` with overlapping `FinBank` card, monthly limit bar, and 3-action tray (`Deposit / Withdraw / Freeze`) → Hero KPI preview → real 5-tab `BottomNav` with raised `+` center button). Respect `language` (`fr`/`en`/`ar`) and RTL!
- **Full Hardcoded Token Cleanup**:
  - Migrate all remaining hardcoded `emerald-*`/`rose-*`/`amber-*`/`sky-*`/`slate-*`/`zinc-*`/`white` utility classes in `SafeToSpendCard.tsx`, `SyncStatusBadge.tsx`, `ToastContext.tsx`, `TransactionUndoToast.tsx`, `DayDetailsModal.tsx`, `PwaInstallPrompt.tsx`, `CategoryEnvelopeCard.tsx`, `CardControlsPanel.tsx`, `BalancePanel.tsx`, `QuickTransfer.tsx`, `RecentActivity.tsx`, `StatCards.tsx`, `Sparkline.tsx`, `BudgetHealthCard.tsx`, `FlowAnalytics.tsx`, `FlowChart.tsx`, `IncomeExpenseChart.tsx`, `ProfileSessionCard.tsx`, `Switch.tsx`, `BeneficiaryDirectoryPanel.tsx`, `QrPayPanel.tsx`, `TransactionDetailSheet.tsx`, `DataExportSettingsTab.tsx`, `GeneralSettingsTab.tsx`, `CategoriesSettingsTab.tsx`, `CommandPalette.tsx`, `SyncCenterDrawer.tsx`, `BottomSheet.tsx`, `ProfileIdentityCard.tsx`, `TextField.tsx`, `AuraBackground.tsx`, and `DashBoard.tsx` onto shared CSS variables (`--accent`, `--positive`, `--negative`, `--warning`, `--info`, `--surface`, `--surface-overlay`, `--control-bg`, `--shadow-elevated`). Preserve `pdfStatement.ts` hexes for crisp print exports.
