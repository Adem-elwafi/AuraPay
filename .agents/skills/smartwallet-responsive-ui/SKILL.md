---
name: smartwallet-responsive-ui
description: >-
  Responsive UI engineering skill tailored for the Vaultis SmartWallet React 19 +
  Vite + Tailwind CSS v4 fintech application (RTL Arabic, LTR French/English,
  multi-theme). Use when auditing, refactoring, or building SmartWallet cards,
  segmented controls, dashboards, auth pages, landing pages, sidebars, or sheets
  so they adapt cleanly across both viewport widths (320px–1536px+) and viewport
  heights (landscape mobile, 720p laptops, tall phones) without giant cards,
  clipped balances, or overflowing tabs.
---

# Vaultis SmartWallet Responsive UI Skill

Adapted for `C:\Users\Adem\Desktop\smart-wallet\smart-wallet-ui` (React 19 + TypeScript + Vite + Tailwind CSS v4 + RTL/LTR + Vitest + Playwright) from four upstream GitHub skills:
- `wshobson/agents`: `responsive-design` & `tailwind-design-system`
- `jakubkrehel/skills` (via `sickn33/agentic-awesome-skills`): `better-layout` & `spacing-and-adaptivity`
- `addyosmani/agent-skills`: `frontend-ui-engineering`

See [adapted-github-sources.md](./references/adapted-github-sources.md) for provenance and [responsive-dod-agent.md](./references/responsive-dod-agent.md) for the Definition of Done (DoD).

---

## Core SmartWallet Responsiveness Rules

### 1. Payment Card Sizing & Container Queries (`EliteCard.tsx`, `BalancePanel.tsx`, `CardsPage.tsx`)
- **Never** use viewport units (`vw`) for text inside `EliteCard` — when the card sits in a narrower grid column on `md`/`lg`, `vw` scales to the screen instead of the card and clips the balance.
- Wrap `EliteCard` in a Tailwind v4 container query context (`@container/card`) and scale balance (`clamp(1.125rem, 6.8cqi, 1.95rem)`), account number (`clamp(0.75rem, 3.6cqi, 0.95rem)`), padding, brand mark, and chip via container queries (`cqi`, `@[300px]/card:`, `@[360px]/card:`).
- **Never** let `sm:aspect-[1.586]` grow unchecked across a full-width tablet/mobile container (`600px+` wide -> `380px+` tall monster card). Bound card wrappers with `w-full max-w-[430px] mx-auto` (or `md:mx-0` when paired side-by-side) and `min-h-[192px] max-h-[268px]`.
- Keep `min-w-0` on balance, card number, and cardholder flex children so long numbers or labels never clip horizontally.

### 2. Container-Safe Controls (`Segmented` in `primitives.tsx`, `QuickTransfer.tsx`, `FlowAnalytics.tsx`)
- **Never** let `Segmented` tab buttons with `whitespace-nowrap` and fixed `px-3` overflow a narrow `lg:col-span-4` sidebar or RTL Arabic labels (`تحويل P2P`, `مصاريف`, `إيداع`).
- Constrain `Segmented` with `w-full max-w-full min-w-0` (`@container/seg`), give buttons `min-w-0 flex-1`, compact horizontal padding (`px-2 py-1.5 text-[11px] @[300px]/seg:px-3 @[300px]/seg:text-[12px]`), and `truncate` on labels (or `flex-wrap` when narrower than content) so tabs always stay strictly inside the pill border in AR, FR, and EN.
- Give `BalancePanel` quick-action buttons (`deposit`, `withdraw`, `freeze_card`, `manage_cards`) `min-w-0` + `truncate` and `grid-cols-1 min-[360px]:grid-cols-2` so narrow widths never clip labels.

### 3. Height-First Viewport Resilience (`dvh`, Short-Height Adaptation, Zero Clipping)
- **Never** use `100vh`, `min-h-screen`, `h-screen`, or `min-h-[60vh]` for viewport shells; use `min-h-dvh` (`100dvh`) / `min-h-[60dvh]` so mobile browser bars and resized windows never miscompute height.
- **Auth (`UnifiedAuthLayout.tsx`)**:
  - Replace `md:min-h-[600px] overflow-hidden` rigid sizing with height-aware rules (`md:min-h-[min(600px,calc(100dvh-2rem))]`) and `@media (max-height: 760px)` compact density (tighter padding, compact `VaultisMascot`, tighter margins) so `1280x720`, `1366x680`, and landscape viewports fit cleanly without clipping.
- **Landing Hero (`HomePage.tsx`)**:
  - Adapt `Hero` vertical padding (`pt-24 sm:pt-32` + compact `@media (max-height: 760px)` rules) and make `PhoneMockup` height fluid/height-bounded (`h-[min(640px,78dvh)] sm:h-[min(690px,80dvh)] min-h-[480px]`) while preserving the `HERO_BACKGROUND` bottom transition alignment and GSAP desktop parallax (`>= 1024px`).
- **Sidebar & BottomSheet (`Sidebar.tsx`, `BottomSheet.tsx`)**:
  - Keep `Sidebar` nav items scrollable (`min-h-0 flex-1 overflow-y-auto`) with compact spacing at `@media (max-height: 700px)` so footer controls never crush the navigation list.
  - Keep `BottomSheet` and modals (`DayDetailsModal`, `OnboardingWizard`, `CommandPalette`, `EnvelopeEditorModal`, `StatementImportModal`) bounded by `max-h-[92dvh]` with `min-h-0 flex-1 overflow-y-auto`.
- **Charts (`FlowChart.tsx`)**:
  - Ensure `FlowChart` height scales smoothly on compact viewports (`clamp(180px, 30dvh, 240px)`) and remains readable with zero overlap on `320px`+ widths.

### 4. RTL (`ar`) + LTR (`fr`/`en`) + Multi-Theme Integrity
- Use logical properties (`ps-`, `pe-`, `ms-`, `me-`, `start-`, `end-`) and keep `dir="ltr"` / `<bdi>` on numeric balances and card numbers inside RTL layouts.
- Preserve all theme tokens (`[data-theme="light"]`, `[data-theme="emerald"]`, `[data-theme="dark"]`, `[data-theme="gold"]`) and `--z-*` layering in `src/index.css`.

---

## Workflow Procedure

1. **Inspect & Audit**: Check `EliteCard`, `BalancePanel`, `CardsPage`, `Segmented`, `QuickTransfer`, `UnifiedAuthLayout`, `HomePage`, `Layout`, `Sidebar`, `BottomSheet`, `FlowAnalytics`, `FlowChart`, `StatCards`, `RecentActivity`, `ProfilePage`, and `index.css` across widths (`320px`, `375px`, `640px`, `768px`, `1024px`, `1280px`, `1440px`) and heights (`375px` landscape, `600px`, `720px`, `900px`) in both LTR (`fr`) and RTL (`ar`).
2. **Apply Fixes**: Implement container-query card scaling, container-safe `Segmented`, height-aware `dvh` + `@media (max-height: ...)` rules, and `min-w-0` overflow guards.
3. **Verify**:
   - Run `npm run build` (`tsc -b && vite build`), `npm run lint`, and `npm test` (Vitest) in `smart-wallet-ui`.
   - Run Playwright geometry & layout checks across desktop, tablet, mobile, short-height (`1280x640`, `667x375`), and RTL (`ar`) / LTR (`fr`) confirming zero horizontal overflow, zero clipped text inside `EliteCard`, zero overflowing tabs inside `Segmented`, and bounded card proportions.
   - Update `graphify` if code files changed (`graphify update .` when `graphify` CLI is available).
