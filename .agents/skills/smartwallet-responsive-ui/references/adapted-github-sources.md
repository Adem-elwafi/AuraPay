# Adapted GitHub Responsive Skills — Provenance & Mapping (Vaultis SmartWallet)

This workspace skill (`smartwallet-responsive-ui`) adapts four GitHub agent skills specifically to `C:\Users\Adem\Desktop\smart-wallet\smart-wallet-ui` (React 19 + TypeScript + Vite + Tailwind CSS v4 + RTL Arabic / LTR French & English).

## 1. Upstream GitHub Skills Inspected

| Source Repository & Skill | Key Upstream Patterns | Vaultis SmartWallet Adaptation |
| :--- | :--- | :--- |
| **`wshobson/agents`** (`plugins/ui-design/skills/responsive-design/SKILL.md` & `references/details.md`) | Container queries (`@container`, `cqi`), fluid typography (`clamp()`), dynamic viewport height (`100dvh` over `100vh`), mobile-first breakpoints. | Replaced `vw`-based balance text (`5.8vw`) inside `EliteCard.tsx` with `@container/card` + `cqi` units so squeezed side columns never clip balances, and replaced `100vh`/`min-h-screen` with `dvh`. |
| **`wshobson/agents`** (`tailwind-design-system`) & **`sickn33/agentic-awesome-skills`** (`tailwind-patterns`) | Tailwind v4 CSS-first tokens, native `@container`, asymmetric Bento layouts, no dynamic class interpolation. | Paired `@container/card` and `@container/seg` directly with SmartWallet's existing `--surface`, `--line`, `--card-grad` CSS variables across light/dark/gold themes. |
| **`jakubkrehel/skills`** (`better-layout` & `spacing-and-adaptivity.md` via `sickn33/agentic-awesome-skills`) | `minmax(0, 1fr)` & `min-w-0` anti-blowout rules, `max-height` + `overflow-y: auto` for short viewports, logical properties (`start`/`end`), keeping text from overflowing controls. | Fixed `Segmented` (`primitives.tsx`) tab overflow in RTL Arabic (`QuickTransfer`), added `min-w-0` to action buttons/cards, and added `@media (max-height: 760px)` compact rules for `UnifiedAuthLayout`, `HomePage`, `Sidebar`, and `FlowChart`. |
| **`addyosmani/agent-skills`** (`frontend-ui-engineering`) | No oversized cards, test across `320px`, `768px`, `1024px`, `1440px`, verify with project's own build/lint/test runners. | Bounded `EliteCard` (`max-w-[430px]`, `max-h-[268px]`) so single-column `sm:` views never blow up into giant cards, and verified via `npm run build`, `npm run lint`, `npm test`, and Playwright multi-viewport + height checks. |

## 2. User-Reported Screenshot Bugs Mapped to Root Causes

1. **Screenshot 1 — Giant `EliteCard` on single-column width**:
   - `EliteCard.tsx` used `sm:aspect-[1.586] w-full` with no `max-w` or `max-h`, so when `BalancePanel` stacked to 1 column (`640px–767px`), the card grew to ~380–430px tall.
2. **Screenshot 2 — Balance `0` clipped off card edge & truncated account number**:
   - `EliteCard.tsx` used `text-[clamp(1.25rem,5.8vw,2.25rem)]` (`vw`, viewport width) instead of `cqi` (container width). When `BalancePanel` switched to 2 columns at `md` (`768px+`), the card column shrank while `5.8vw` stayed huge, clipping `1 950,750`.
3. **Screenshot 3 — `Segmented` tabs overflowing pill border in `QuickTransfer`**:
   - `primitives.tsx` `Segmented` used `whitespace-nowrap px-3` with no container width clamping/wrapping, causing `تحويل P2P` / `مصاريف` / `إيداع` to spill outside the rounded pill in `lg:col-span-4`.
4. **Height Weirdness Across Devices**:
   - Fixed `min-h-screen` (`100vh`), `md:min-h-[600px]` in `UnifiedAuthLayout`, fixed `h-[640px] sm:h-[690px]` `PhoneMockup` in `HomePage`, fixed `240px` `FlowChart`, and tall uncompacted spacing on short viewports (`max-height: 760px` / landscape phones).
