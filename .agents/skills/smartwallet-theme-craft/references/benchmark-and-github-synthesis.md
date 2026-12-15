# Visual Benchmark & GitHub Skills Synthesis — Vaultis SmartWallet

## 1. Visual Benchmark: Top Pinterest / Dribbble References vs. SmartWallet

**References Inspected Visually:**
- **Online Banking Dashboard – Magnexus** (`dribbble.com`, Suhayel Ahmed Nasim — Dark Mode Bento)
- **Finance Wallet Dashboard Design** (`dribbble.com/shots/25690555`, MD Mostahid — Dark Mode Card-Centric Wallet)
- **Finance Dashboard UI Design – NeuroBank** (`dribbble.com/shots/26803847`, Phenomenon Studio — 294 likes / 71k views, Dark Bento)
- **Fintech App Web Design – Portal** (`dribbble.com`, Phenomenon Studio — 533 likes / 143k views, Light Mode + Emerald)
- **Finance Dashboard Design** (`dribbble.com`, Sujon Hossain / Oripio — Light Mode Minimalist Bento)
- **Pinterest Fintech Wallet Search Grid** (`pinterest.com/search/pins/?q=fintech%20wallet%20dashboard%20ui%20design` — dark glowing bento + light mint/lime-accented bento cards)

### Comparison Matrix

| Dimension | What Top References Excel At | What SmartWallet Already Does Well | Where SmartWallet Is Currently Weak |
| :--- | :--- | :--- | :--- |
| **Light Mode Surface Depth** | Soft cool-gray/mint canvas (`#F2F5F4`) framing pure `#FFFFFF` cards with whisper-quiet 1px ring + ambient lift (`Oripio`, `Portal`). | Clean CSS variables in `src/index.css` and `ThemeProvider.tsx`. | `--bg` (`#f8fafc`) and `--surface` (`#ffffff`) with `shadow-none` look nearly flat together; cards lack subtle ambient elevation. |
| **Dark Mode Card & Surface Contrast** | Deep obsidian canvas with stepped lightness (`+4%` per layer), top specular rim highlights, and rich dark brushed virtual cards (`Magnexus`, `Mostahid`). | Good `data-theme="dark"` token structure and `--z-*` scale. | `--surface` (`#111513`) and `--surface-2` (`#171d1a`) feel flat; dark-mode `EliteCard` uses a bright neon-green gradient (`#10b981 -> #064e3b`) that feels plasticky compared to obsidian-emerald metal. |
| **Financial Figure Typography** | Bold geometric integers paired with subdued fractional cents/currency (`€148,920` + `.45`, `47,874.00` + `USD`) for instant scanability. | Uses `tabular-nums` and `dir="ltr"` / `<bdi>` for RTL safety. | 3-decimal TND amounts (`2 450,750 DT`) render integer, millimes, and currency at identical weight/size, making numbers feel visually dense. |
| **Visual Hierarchy & Chrome** | Clear single focal point; quiet card headers without repetitive ALL-CAPS labels (`NeuroBank`, `Oripio`). | Detached floating `Navbar` + collapsible `Sidebar` rail + `BottomNav`. | `.eyebrow` ALL-CAPS `tracking-[0.22em]` appears above almost every card; top Demo banner is tall and pushes the hero `EliteCard` down; `Sidebar` active rail state is faint. |
| **Controls & Inputs** | Inset/recessed input wells, crisp focus halos, tactile pill buttons (`Magnexus`, `Oripio`). | Solid `Button` / `TextField` / `Select` primitives with ARIA focus rings. | Inputs share `--surface-2` with static tiles instead of recessed `--control-bg`; `transition-all` used in a few controls; some raw `bg-white` / `zinc-*` / `amber-*` drift remains. |
| **Data Visualization** | Gradient-filled area sparklines, rounded bar tops, clean tooltips, uncluttered empty axes (`NeuroBank`, `Portal`). | Interactive SVG `FlowChart` with hover/touch crosshair, `DayDetailsModal`, and `IncomeExpenseChart`. | `IncomeExpenseChart` prints dense green/red `0,000 DT` rows under 10 empty months; `ProgressBar` and `BudgetHealthCard` use flat fills and raw Tailwind palette classes. |
| **Engineering & Localization** | *(Often mocked as static English-only shots)* | **Major SmartWallet strength**: Real React 19 + Dexie offline-first PWA, `@container/card` `cqi` scaling, trilingual FR/EN/AR with full RTL mirroring, and `dvh` height resilience. | Must keep 100% of these responsive, RTL, and offline-first strengths intact during visual refactoring. |

---

## 2. GitHub Skills Read & Synthesized (Read-Only Extraction)

| Upstream GitHub Skill | Core Principles Extracted | Concrete Application in `smartwallet-theme-craft` |
| :--- | :--- | :--- |
| **`dammyjay93/interface-design`** (`.claude/skills/interface-design/SKILL.md`, `design-deslop.md`, `design-review.md`, `system-precision.md`) | Whisper-quiet surface elevation steps; light-mode 3-layer ring+lift shadows vs dark-mode 1px `rgba` borders + top rim highlight; recessed/darker inputs; 60/30/10 accent discipline; 4-tier text hierarchy; squint/swap/signature tests; explicit property transitions (no `transition: all`). | Stepped `--bg` -> `--surface` -> `--surface-2` -> `--surface-3` + `--control-bg` tokens; `--shadow-card` & `--shadow-elevated`; 4-tier `--text`/`--text-secondary`/`--muted`/`--subtle`; semantic cleanup pass. |
| **`anthropics/skills`** (`skills/frontend-design/SKILL.md`) | Ground aesthetic in product domain (private banking / TND wealth); eliminate generic AI tells (tracked ALL-CAPS eyebrows above every heading, identical flat boxes); spend boldness in one focal spot while keeping chrome quiet. | Remove routine `.eyebrow` spam from `CardHeader`s; make `EliteCard` + `MoneyValue` split-decimal balance the unmistakable hero focal point; slim down the Demo banner. |
| **`nextlevelbuilder/ui-ux-pro-max-skill`** (`.claude/skills/ui-ux-pro-max/SKILL.md`, `design-system/SKILL.md`, `references/pro-rules.md`, `data/colors.csv`) | Three-layer tokens (`primitive -> semantic -> component`); dark-mode glare desaturation; consistent icon stroke & vector-only discipline; >= 4.5:1 contrast; RTL-safe layout rules. | Desaturated dark-mode `--positive` (`#34D399`), `--negative` (`#FB7185`), `--warning` (`#FBBF24`); unified semantic badge/pill tokens (`*-soft`); strict 44px touch targets on mobile. |
| **`wshobson/agents`** (`visual-design-foundations`, `design-system-patterns`, `tailwind-design-system`) | Tailwind v4 CSS-first `@theme` + custom properties; purpose-named tokens rather than raw palette classes; 4/8px spacing discipline; unified light/dark switching without theme-specific hacks. | Centralize palette & elevation tokens in `src/index.css` `@theme` + `[data-theme="emerald"]` / `[data-theme="dark"]`; eradicate hardcoded `zinc-*`/`slate-*`/`bg-white` drift. |
| **`vercel-labs/agent-skills`** (`web-design-guidelines/SKILL.md` & `command.md`) | `tabular-nums`, `text-wrap: balance` on headings, `focus-visible:ring-*` rings, `prefers-reduced-motion`, explicit compositor transitions (`transform`/`opacity`), proper ellipses (`…`), accessible labels. | Enforce `text-wrap: balance` on page headings, `tabular-nums` + split decimal formatting, explicit `transition-[...]` lists, and preserved keyboard/screen-reader accessibility. |
