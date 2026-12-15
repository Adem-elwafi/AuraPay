# SmartWallet Responsive Engineer Agent — Definition of Done (DoD)

## Agent Role
**Name**: `smartwallet-responsive-engineer`
**Target Workspace**: `C:\Users\Adem\Desktop\smart-wallet\smart-wallet-ui`
**Skill**: `.agents/skills/smartwallet-responsive-ui/SKILL.md`

## Definition of Done (Every Item Must Pass)

1. **`EliteCard` Proportions & Zero Clipping (`EliteCard.tsx`, `BalancePanel.tsx`, `CardsPage.tsx`)**:
   - `EliteCard` uses `@container/card` + `cqi` fluid typography (`clamp(..., cqi, ...)`) — **zero `vw` units** inside `EliteCard`.
   - Card is bounded (`max-w-[430px]`, `min-h-[192px] max-h-[268px]`) so it never balloons into a giant card on `sm`/`md` stacked layouts and never clips the balance (`1 950,750 د.ت` / `2 450,750 DT`) or account number (`SW-...`) when squeezed inside 2-column `BalancePanel` or `CardsPage` on `768px`–`1440px`.
2. **`Segmented` & `QuickTransfer` Zero Overflow (`primitives.tsx`, `QuickTransfer.tsx`, `FlowAnalytics.tsx`)**:
   - `Segmented` tabs (`تحويل P2P`, `مصاريف`, `إيداع` in AR, and FR/EN equivalents) stay **100% inside the pill border** (`tab.right <= tablist.right` and `tab.left >= tablist.left`) at `320px`, `375px`, `768px`, `1024px`, `1280px`, and `1440px` in both `ar` (RTL) and `fr`/`en` (LTR).
   - `QuickTransfer` presets, balance pill, and form inputs never overflow horizontally on `320px` or inside `lg:col-span-4` (`1024px`).
3. **Height Responsiveness (`dvh` + Short-Viewport Adaptation + Zero Clipping)**:
   - Replace `100vh` / `min-h-screen` / `min-h-[60vh]` in `index.css`, `Layout.tsx`, `UnifiedAuthLayout.tsx`, `HomePage.tsx`, `DashBoard.tsx`, `ProfilePage.tsx` with `dvh` (`min-h-dvh`, `min-h-[60dvh]`).
   - `UnifiedAuthLayout` (`/login`, `/register`) adapts cleanly on short heights (`1280x640`, `1024x600`, `667x375`) without clipping the form, title, or submit CTA.
   - `HomePage` hero, `PhoneMockup`, `TransferMockup`, `Sidebar`, `FlowChart`, and `BottomSheet`/modals remain proportional and fully scrollable/accessible across short (`375px`, `640px`, `720px`) and tall (`900px`, `1080px`) heights.
4. **Full-App Width, Grid & RTL/LTR Integrity**:
   - `document.documentElement.scrollWidth <= window.innerWidth` across `320x568`, `375x667`, `667x375`, `768x1024`, `1024x768`, `1280x720`, `1280x620`, and `1440x900` on `/`, `/login`, `/register`, `/dashboard` (demo mode in both `ar` RTL and `fr` LTR), `/cards`, `/transactions`, `/transfers`, `/analytics`, `/budgets`, `/goals`, `/profile`, `/settings`.
   - Zero regressions to themes (`light`, `emerald`, `dark`, `gold`), RTL mirroring, or accessibility.
5. **Build, Lint, Unit Tests & Geometry Verification**:
   - `npm run build` (`tsc -b && vite build`) passes (`exit 0`).
   - `npm run lint` (`eslint .`) passes (`exit 0`).
   - `npm test` (Vitest) passes (`exit 0`).
   - Playwright geometry/bounding-box script verifies every DoD layout assertion (zero horizontal overflow, `EliteCard` balance inside card bounds & bounded height, `Segmented` buttons inside tablist bounds, short-height non-clipping) against the built app!
