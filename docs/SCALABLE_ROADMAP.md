# SmartWallet / Vaultis — Scalable Architecture & Product Roadmap

**Date:** 2026-12-14  
**Baseline Commit:** `2a09df6`  
**Core Sequencing Rule:** **Stabilize & Scale First → Adapt New Features Second → Harden for Production**

This document is the living engineering and product backlog for transforming **Vaultis / SmartWallet** from a polished single-dashboard web app into a bug-free, modular, scalable fintech platform grounded in benchmarks (**Revolut**, **Monarch Money**, **Flouci**).

---

## Progress Tracker

| Stage | Focus | Status | Exit Gate |
|---|---|---|---|
| **Stage 0** | Multi-Layer Test Guardrail, Bug Fixes & Hygiene (*Zero Bugs First*) | **Complete** | Zero contract mismatches; `lint`, `vitest` (86), `build`, `mvnw test` (44), `playwright + axe` (22) all green |
| **Stage 1** | Scalable Design System & Multi-View UI Architecture | **Complete** | Zero `#hash` page illusions; modular dedicated routes (`/transactions`, `/transfers`, `/cards`, `/budgets`, `/analytics`); 33/33 Desktop + Mobile + RTL E2E specs green |
| **Stage 2** | Scalable Frontend Data Layer & 10,000+ TX Performance | **Complete** | Repository adapters + TanStack Query + Zustand + RHF/Zod; cursor pagination + SQL analytics RPC/aggregates; 205/205 Vitest, 62 JUnit, 37/37 active Playwright + 10k-row E2E green |
| **Stage 3** | New Functional Features (*Besoins Fonctionnels*) | **Complete (3.1–3.7; P2 3.8 optional)** | 253/253 Vitest, 88 JUnit (87 passed, 1 skipped), 51/51 active Playwright + Axe WCAG AA green across Desktop & Mobile |
| **Stage 4** | Non-Functional Hardening & Production Ops (*Besoins Non Fonctionnels*) | **Complete** | Immutable `REVERSAL` ledger + `Idempotency-Key` + Audit/Reconciliation; TOTP/cookies/rate-limit/CSP/HSTS; Flyway + Actuator + Sentry telemetry + Docker + CI; **263/263 Vitest**, **94/94 JUnit (1 skipped)**, **59/59 active Playwright + Axe WCAG AA** green |

---

## 1. Competitive Benchmark (Revolut · Monarch Money · Flouci)

### Benchmark Rationale
- **Revolut** *(Web + Mobile)* — Digital wallet & virtual cards benchmark: sub-account **Pockets**, server-enforced multi-use/disposable virtual cards, instant `@Revtag`/link P2P, flexible budget cycles, and clean mobile craft.
- **Monarch Money** *(Web + Mobile)* — Scalable personal finance architecture benchmark: dedicated multi-view SPA (Dashboard, Accounts, Transactions, Budgets, Reports, Recurring, Goals, Rules), cursor-paginated virtualized ledger, bulk edits, and customizable widgets.
- **Flouci** *(Tunisia — TND Digital Wallet)* — Local market benchmark: TND wallet + free RIB, <5s P2P via phone number or QR code, **STEG / SONEDE** bill payments, Ooredoo / Tunisie Telecom / Orange top-ups, merchant QR checkout, and BCT-aligned e-KYC tiers.

### Comparison Matrix

| Criterion | **Vaultis / SmartWallet (Baseline `2a09df6`)** | **Revolut** | **Monarch Money** | **Flouci (Tunisia)** |
|---|---|---|---|---|
| **Information Architecture** | 3 protected routes (`/dashboard`, `/profile`, `/settings`); Cards, Transactions & Analytics live behind `#hash` anchors & modals (`src/App.tsx`). | Dedicated tabs & deep routes (Home, Cards, Transfers, Pockets, Analytics, Hub). | Full multi-view SPA (Dashboard, Accounts, Transactions, Cash Flow, Budgets, Reports, Recurring, Goals, Rules). | Mobile-first tabs: Wallet Home, Send/Request, QR Pay, Bills/Top-up, Cards/RIB, History, Profile/KYC. |
| **Money & Ledger Core** | **Strong:** Integer minor-unit millime math (`src/lib/money.ts`) + atomic `FOR UPDATE` SQL RPCs (`supabase_schema.sql`, `WalletService.java`). **Gap:** 1 wallet/user; currency switch relabels numbers *without FX conversion*; undo physically `DELETE`s rows. | Multi-currency sub-accounts (30+), live FX conversion, immutable double-entry ledger, pending/settled states. | Multi-account (checking, savings, credit, investments, loans), net worth history, splits, tags, attachments. | Regulated TND wallet + RIB, cash-in/cash-out, merchant settlement ledger, fee schedules. |
| **P2P & Cards** | Raw `SW-...` P2P; contacts scraped by regex from TX descriptions (`DashBoard.tsx`); `cardFrozen` stored only in `localStorage` (`BalancePanel.tsx`). | Instant `@Revtag`/contact/link P2P, split bills; real virtual & disposable cards with server-enforced limits & freeze. | Card/bank sync, merchant rules, recurring charge tracking. | Phone number & QR P2P, money requests, merchant QR checkout, local bank card. |
| **Budgeting & Insights** | Single global `monthlyBudget` in `localStorage` (`PreferencesContext.tsx`); `public.budgets` SQL table is **unused**; static 7d/30d flow chart. | Category budgets, Pockets/Vaults with round-ups, subscription detector, spend pacing. | Category + Flex budgets with rollover, Savings Goals, Recurring calendar, custom date-range Reports. | Category spend + utility bill reminders (STEG, SONEDE, telecom). |
| **Offline & Sync** | **Core Differentiator:** Dexie v2 (`ownerId` isolation) + idempotent queue + `SyncCenterDrawer` (`syncEngine.ts`). **Gap:** `CREATE` only, Supabase only (stalls for Spring API users). | Read-only offline cache; mutations require server authorization. | Cloud-first cached reads; minor mobile edit queuing. | Online-required for payment authorization; receipt caching. |
| **Security & Compliance** | JWT in `localStorage` (`AuthContext.tsx`), 1h token with no refresh/revocation, no 2FA, no rate limit, raw `e.getMessage()` in `GlobalExceptionHandler.java`. | SCA/PSD2, biometrics + PIN step-up, passkeys/2FA, AML/KYC, audit logs. | MFA (TOTP/SMS), SOC 2 Type II, read-only tokens, household permissions. | BCT e-money rules, CIN + selfie e-KYC tiers, OTP/PIN signing. |
| **Mobile & Desktop UX** | Polished Light/Dark emerald craft, trilingual + RTL, swipe-down `BottomSheet`, `⌘K` palette. **Gap:** Full history trapped in `460px` modal; duplicate mobile/desktop DOM blocks. | Crisp mobile gestures + companion web workspace. | High-density keyboard-friendly desktop ledger + responsive mobile app. | 1-tap QR scan & thumb-first FR/AR mobile UX. |
| **Scalability** | **Breaks >1,000 TXs:** `3×–4×` redundant full-table downloads on mount, PostgREST 1,000-row cap, zero pagination, zero virtualization, 800-LOC `DashBoard.tsx`. | Partitioned ledger, cursor pagination, event-driven architecture. | Cursor pagination, SQL aggregations, virtualized 50k+ row ledger. | Paginated APIs, async webhooks, merchant scale. |

---

## 2. Stage 0 — Bug Fixes, Contract Alignment & Hygiene (*Zero Bugs First*)

Fix every broken API/DB contract, stale event listener, security/CSV inconsistency, and accessibility defect **before** refactoring routes or adding new features.

- [x] **0.0 Automated Multi-Layer Testing Guardrail (Playwright + Axe + Contract Regressions)**
  - *Action:* Added `@playwright/test` + `@axe-core/playwright` (`smart-wallet-ui/playwright.config.ts`, `e2e/helpers/assertHealthyPage.ts`, `e2e/health-matrix.spec.ts`, `e2e/core-flows.spec.ts`) checking Desktop (`1440×900`) & Mobile (`390×844`) across Light/Dark & FR/AR RTL for 0 console/HTTP errors, 0 horizontal overflow, `<= 1` visible `<h1>`, 0 WCAG AA critical/serious violations, plus core user journeys — wired into `.github/workflows/ci.yml`.

- [x] **0.1 Unify Transaction Categories Across UI, Spring Boot & Supabase**
  - *Issue:* `smart-wallet-api/src/main/java/com/smartwallet/model/TransactionCategory.java` defines only 6 enum values (`ALIMENTATION`, `TRANSPORT`, `LOISIRS`, `SHOPPING`, `REVENUS`, `AUTRE`), while `smart-wallet-ui/src/context/PreferencesContext.tsx` sends `CAFE`, `LOGEMENT`, `FACTURES`, `SANTE`, and user-defined category IDs, breaking Jackson deserialization on Spring API.
  - *Done:* Converted `Transaction.category` & `ExpenseRequest.category` to normalized uppercase `String` (up to 50 chars via `TransactionCategory.normalize()`), and expanded `TransactionCategory` enum with `CAFE`, `LOGEMENT`, `FACTURES`, `SANTE`.

- [x] **0.2 Implement Missing Spring Boot Password Update Endpoint**
  - *Issue:* `smart-wallet-ui/src/pages/ProfilePage.tsx:322` calls `PUT /v1/profile/password`, which does not exist in `ProfileController.java`.
  - *Done:* Added `PUT /api/v1/profile/password` (`UpdatePasswordRequest`) with `PasswordEncoder` verification, min-8-char validation, and `ProfileControllerTest`.

- [x] **0.3 Fix Dead `vaultis-stats-updated` Event in `Sidebar.tsx`**
  - *Issue:* `smart-wallet-ui/src/components/layout/Sidebar.tsx` listens for `window.addEventListener("vaultis-stats-updated", ...)`, which was never dispatched anywhere.
  - *Done:* Dispatched `{ monthlySpent: dashboardStats?.totalExpenses ?? 0 }` from `DashBoard.tsx` whenever `dashboardStats` updates.

- [x] **0.4 Harmonize Expense Overdraft & Balance Validation Across All 4 Modes**
  - *Issue:* Spring `WalletService.createExpense`, Supabase `record_transaction_rpc`, and `QuickTransfer.tsx` allowed negative wallet balances on expenses, contradicting Local & Demo `createExpense`.
  - *Done:* Enforced consistent `InsufficientBalanceException` / `Insufficient balance` check in `WalletService.createExpense`, `supabase_schema.sql` (`record_transaction_rpc`), and `(mode === "p2p" || mode === "expense") && value > currentBalance` in `QuickTransfer.tsx`.

- [x] **0.5 Remove Broken Legacy `PGRST202` Client-Table Fallback Writes in `transaction.service.ts` & `syncEngine.ts`**
  - *Issue:* Legacy `PGRST202` fallback code tried direct client `INSERT`/`UPDATE` on `wallets`/`transactions` (now blocked by RLS) and seeded a phantom `1000.0` balance.
  - *Done:* Removed dead `PGRST202` client-table write fallbacks from `transaction.service.ts` and `syncEngine.ts` so RPC errors surface cleanly.

- [x] **0.6 Share Formula-Injection-Safe CSV Export Helper**
  - *Issue:* `SettingsPage.tsx` neutralized CSV spreadsheet formula cells (`=`, `+`, `-`, `@`), whereas `TransactionsList.tsx` wrote raw unescaped cell strings.
  - *Done:* Extracted `smart-wallet-ui/src/lib/csv.ts` (`csvCell`, `buildCsv`) with 14 unit tests in `csv.test.ts`, reused by both `TransactionsList.tsx` and `SettingsPage.tsx`.

- [x] **0.7 Sanitize Spring `GlobalExceptionHandler.java` 500 Responses**
  - *Issue:* `GlobalExceptionHandler.java` returned raw `e.getMessage()` on unexpected exceptions and turned Spring 404/405 responses into HTTP 500.
  - *Done:* Logged exceptions server-side with an 8-char correlation reference (`Internal server error (ref: <id>)`), sanitized `TransactionController` 500 blocks, and preserved `ErrorResponseException` / 404 / 405 status codes.

- [x] **0.8 Accessibility (WCAG 2.1 AA) Fixes**
  - *Done:*
    - Replaced duplicate `<h1>` in `Navbar.tsx` with `<span>`.
    - Added localized **Skip to main content** link + `#main-content` target in `Layout.tsx` (and `HomePage.tsx`).
    - Added `aria-label` to both filter `<select>` controls and made the scroll region keyboard-focusable (`tabIndex={0}`) in `TransactionsList.tsx`; added `label` prop to `FlowAnalytics` `ProgressBar`s.
    - Fixed all Axe-detected contrast failures across Light & Dark themes (`src/index.css`, `Button.tsx`, `Login.tsx`, `Register.tsx`, `BottomNav.tsx`, `HomePage.tsx`, `Logo.tsx`, `SettingsPage.tsx`, `TransactionUndoToast.tsx`).
    - Made `Delta` in `src/components/ui/primitives.tsx` format decimals using active `useLanguage()` locale.

- [x] **0.9 Repository & Code Hygiene Cleanup**
  - *Done:* Deleted unused `smart-wallet-ui/src/components/AuthLayout.tsx` and stray `smart-wallet-ui/src/node_modules/`, and ignored Playwright/Vite test artifacts in `.gitignore` & `eslint.config.js`.

**Stage 0 Exit Gate:** Passed (`npm run lint` = 0, `npm run test` = 86/86, `npm run build` = 0, `.\mvnw.cmd -B test` = 44 passed / 1 pre-existing integration skipped, `npm run test:e2e` = 22 passed / 2 viewport-skipped, `graphify update .` = 0). Note: re-run updated `supabase_schema.sql` in Supabase SQL Editor on next deploy for the `record_transaction_rpc` overdraft check.

---

## 3. Stage 1 — Scalable Design System & Multi-View UI Architecture

Eliminate the "single-dashboard demo" ceiling by building reusable design-system primitives and promoting core features to real dedicated routes.

### 1A. Standardized Design System Layer (`src/components/ui/`, `src/components/data/`, `src/core/`)
- [x] **1.1 Build Missing Production UI Primitives**
  - Standardized `Switch`, `Select`, `Alert`, `Tabs`, `Skeleton`, `EmptyState`, `ErrorState`, `PageHeader`, and `ErrorBoundary` (`src/components/ui/index.ts`, 24 unit tests in `primitives.stage1.test.tsx`). (`ToastContext.confirm` already provides confirm dialogs.)
- [x] **1.2 Deduplicate Ad-Hoc UI & Domain Constants**
  - Replaced inline `Switch` in `SyncCenterDrawer.tsx` with `<Switch />`, replaced demo/error banners in `DashBoard.tsx` with `<Alert />`, and consolidated duplicated `CATEGORY_KEYS` + contact extraction into `src/core/categories.ts` (reused by `DashBoard.tsx`, `BudgetsPage.tsx`, `CommandPalette.tsx`). *(Remaining inline `Switch` in `GeneralSettingsTab.tsx` can swap smoothly as needed.)*
- [x] **1.3 Scalable Data Primitives (`FilterBar` & Virtualized `DataTable`)**
  - Installed `@tanstack/react-table` and `@tanstack/react-virtual`.
  - Built reusable `FilterBar` (`src/components/data/FilterBar.tsx`) and `DataTable` (`src/components/data/DataTable.tsx`, 4 Vitest specs including 500-row virtualization check, mobile card view fallback, sortable sticky headers).
- [x] **1.4 System Theme Support** *(Deferred full `src/lib/i18n.ts` namespace split to Stage 2 alongside repository/query layer)*
  - Added OS `prefers-color-scheme` fallback in `ThemeProvider.tsx`.

### 1B. Multi-View Information Architecture (Retire `#hash` Scroll Hacks)

```text
Public
├── /                        Marketing Landing
├── /login                   Sign in
├── /register                Sign up
└── /reset-password          Password recovery (wired in Stage 3)

Protected App Shell (Persistent Sidebar + Topbar + 5-slot BottomNav + More Hub + Quick-Action Sheet + Sync Drawer + ⌘K)
├── /dashboard               Executive Overview (337 LOC: Balance, 3 KPIs, Budget Pulse, Flow, Last 5 TXs)
├── /transactions            Full Virtualized Ledger (227 LOC: FilterBar, DataTable, CSV export, TransactionDetailSheet)
├── /transfers               Dedicated Money Movement (158 LOC: P2P Send, Contacts directory, P2P preview)
├── /cards                   Cards Hub (162 LOC: Interactive EliteCard, lock toggle, spending limit)
├── /budgets                 Budgets Hub (170 LOC: BudgetHealthCard, per-category monthly spend breakdown)
├── /analytics               Reports & Insights (178 LOC: StatCards, FlowAnalytics, DayDetailsModal, CSV export)
├── /profile                 Modular Identity, Security & Session (145 LOC)
└── /settings                Tabbed Settings (126 LOC: /settings?tab=general|categories|sync|data)
```

*Mobile `BottomNav` (5 slots):* **Home** (`/dashboard`) · **Transactions** (`/transactions`) · **`+` Quick Action** · **Budgets** (`/budgets`) · **More** (swipeable hub sheet for Transfers, Cards, Analytics, Profile, Settings).

- [x] **1.5 Shrink `DashBoard.tsx` (`810` LOC → `337` LOC Executive Overview)**
  - Removed duplicate mobile + desktop `RecentActivity` DOM blocks, `#hash` scroll-spy (`vaultis-active-section`, `vaultis-scroll-to-section`, deleted `scrollToAnchor.ts`), and the History `BottomSheet` modal.
- [x] **1.6 Create Dedicated `/transactions` Page**
  - Built `src/pages/TransactionsPage.tsx` (`227` LOC) + `TransactionDetailSheet.tsx`, wired "View all" links and Sidebar/BottomNav/CommandPalette navigation directly to `/transactions`.
- [x] **1.7 Create Dedicated `/transfers`, `/cards`, `/budgets`, and `/analytics` Pages**
  - Built `TransfersPage.tsx` (`158` LOC), `CardsPage.tsx` (`162` LOC), `BudgetsPage.tsx` (`170` LOC), and `AnalyticsPage.tsx` (`178` LOC); updated `/dashboard/cartes` → `/cards`, `/dashboard/transactions` → `/transactions`, `/dashboard/profil` → `/profile`; wired `FlowAnalytics` "View report" to `/analytics` and `BalancePanel` "Cards" to `/cards`.
- [x] **1.8 Modularize `SettingsPage.tsx` (`838` LOC → `126` LOC) & `ProfilePage.tsx` (`655` LOC → `145` LOC)**
  - Split into focused subcomponents under `src/features/settings/` and `src/features/profile/`.

**Stage 1 Exit Gate:** Passed (`npm run lint` = 0, `npm run test` = 114/114 across 15 Vitest files, `npm run build` = 0 in 800ms, `npm run test:e2e` = 33/33 active Playwright + Axe WCAG AA specs across Desktop `1440×900` & Mobile `390×844` + Light/Dark + FR/AR RTL, `graphify update .` = 0).

---

## 4. Stage 2 — Scalable Frontend Data Layer & Ledger Performance

Eliminate 4-way `if/else` branching in services, duplicate fetches, and the 1,000-row ceiling so all new features in Stage 3 plug into one clean architecture.

### Target Feature-Sliced Structure (`smart-wallet-ui/src/`)
```text
src/
├── app/                 # router.tsx, providers.tsx, AppShell.tsx
├── core/
│   ├── repository/      # IWalletRepo, ITransactionRepo, IBudgetRepo, ICardRepo, IContactRepo (+ supabase/spring/local/demo adapters)
│   ├── query/           # TanStack Query client + centralized queryKeys & cache invalidation
│   ├── sync/            # Generalized offline outbox (Dexie) across entities
│   └── money/           # Minor-unit arithmetic, FX formatting, CSV utilities
├── design-system/       # Primitives, overlays, virtualized DataTable, FilterBar, charts
├── features/            # auth, dashboard, transactions, transfers, cards, budgets, analytics, recurring, profile, settings, sync
└── i18n/                # Typed locale namespaces (fr, en, ar)
```

- [x] **2.1 Introduce Repository Adapter Pattern (`src/core/repository/`)**
  - Define clean interfaces (`IWalletRepo`, `ITransactionRepo`, `IBudgetRepo`, `ICardRepo`, `IContactRepo`) with 4 isolated adapters (`supabase.adapter.ts`, `spring.adapter.ts`, `local.adapter.ts`, `demo.adapter.ts`) resolved once per session.
  - Retire the monolithic 899-LOC `transaction.service.ts` and 269-LOC `analytics.service.ts` into thin compatibility facades (`26` LOC / `19` LOC).

- [x] **2.2 Adopt TanStack Query (`@tanstack/react-query`)**
  - Replace manual `useEffect` fetchers across pages (`DashBoard`, `TransactionsPage`, `TransfersPage`, `AnalyticsPage`, `BudgetsPage`, `CardsPage`, `CommandPalette`, `Sidebar`, `TransactionsList`).
  - Eliminate redundant full-ledger downloads on dashboard mount and replace `vaultis-tx-updated` / `vaultis-stats-updated` `CustomEvent` listeners with declarative query invalidation + Supabase Realtime / STOMP / `SyncEngine` cache updates + `clearLedgerCache()` on account/mode changes.

- [x] **2.3 Replace `appEvents.ts` Window Events with a Typed UI Store (Zustand)**
  - Manage `quickActionOpen`, `quickActionMode`, `syncDrawerOpen`, `commandPaletteOpen`, `sidebarExpanded`, and `mobileSidebarOpen` via `useUiStore` hooks instead of imperative `window.dispatchEvent` calls.

- [x] **2.4 Standardize Forms with React Hook Form + Zod**
  - Validate Login, Register, QuickTransfer/Expense/Deposit, Budget limit updates, and Profile Identity/Security forms through reusable Zod schemas (`src/core/validation/schemas.ts`) + accessible trilingual field error mapping.

- [x] **2.5 Implement Cursor Pagination & SQL-Side Analytics Aggregation**
  - **Supabase:** Add keyset `listPage` pagination for `/transactions` + Postgres `get_dashboard_analytics_rpc(...)` (monthly totals, daily cash-flow series, category breakdown computed in SQL — breaking free of PostgREST's 1,000-row truncation limit, with graceful fallback if RPC is not yet deployed).
  - **Spring Boot:** Add cursor endpoint (`GET /api/v1/transactions?cursor=...&limit=...&category=...&type=...&q=...`) + SQL `@Query` aggregates (`sumIncomingBetween`, `sumOutgoingBetween`, `findByWalletIdAndTimestampBetween`) in `TransactionRepository.kt` instead of `findAllByWalletId()`.
  - **Database Indexes:** Add composite indexes `(user_id, timestamp DESC)` and `(user_id, category, timestamp DESC)` in `supabase_schema.sql` and JPA `@Table(indexes = ...)` in `Transaction.java`.

**Stage 2 Exit Gate:** Passed (`npm run lint` = 0, `npm run test` = 205/205 across 19 Vitest files, `npm run build` = 0 in 1.05s, `.\mvnw.cmd -B test` = 62 passed / 1 pre-existing skipped, `npm run test:e2e` = 37/37 active Playwright + Axe WCAG AA specs including 10,000-row virtualized ledger & cache invalidation across Desktop `1440×900` & Mobile `390×844`, `graphify update .` = 0).

---

## 5. Stage 3 — New Functional Features (*Besoins Fonctionnels*)

Now that the bugs are gone and the multi-route + repository architecture scales cleanly, add high-value features in priority order:

- [x] **3.1 Real Per-Category Monthly Budgets (`public.budgets` + Spring `Budget` Entity)** *(P0)*
  - Activated `public.budgets` (`rollover`, `updated_at`) and added Spring Boot `Budget` entity + `/api/v1/budgets` CRUD (`BudgetController`, `BudgetService`, `BudgetRepository`).
  - Built `/budgets`: per-category monthly envelopes, rollover toggle, threshold badges (On track / 50%+ / 80%+ / 100%+), and historical month-by-month selector + MoM comparison.

- [x] **3.2 Full Transaction Lifecycle: Edit, Recategorize, Notes/Tags, Split & Receipts** *(P0)*
  - Added `PATCH /api/v1/transactions/{id}`, Supabase `update_transaction_rpc`, and Dexie v3 `transactions.update` with split-sum validation (`<= amount`).
  - Extended `TransactionDetailSheet` & `TransactionsPage` with inline edit mode, notes, tags, multi-category splits, and client-side compressed receipt image attachments (`receiptImage.ts`).

- [x] **3.3 Server-Enforced Cards & Multi-Wallet / Real Multi-Currency FX** *(P0)*
  - Backed `EliteCard` with real `cards` table (`public.cards` + Spring `Card` entity + `/api/v1/cards`, `ACTIVE`/`FROZEN`/`CANCELLED`, masked PAN + expiry, daily/monthly limits, online/contactless toggles enforced on debit).
  - Upgraded `Wallet` from `@OneToOne` to `@ManyToOne` (`GET /api/v1/wallets`, `POST /api/v1/wallets`, `POST /api/v1/wallets/transfer`) with immutable currency, cross-currency FX conversion (`src/lib/fx.ts` + `transfer_between_wallets_rpc`), and Consolidated Net Worth.

- [x] **3.4 Real Beneficiary Directory, Lookup & QR P2P + Money Requests** *(P1)*
  - Persisted `beneficiaries` & `money_requests` across Supabase (`lookup_recipient_rpc`, RLS tables), Spring Boot (`BeneficiaryController`, `MoneyRequestController`), and Dexie `version(4)`.
  - Added `@handle`/email/phone/`SW-...` recipient lookup, saved Beneficiaries directory, offline SVG QR Pay (`qrPayload.ts` + `QrPayPanel.tsx`), P2P money requests (`PAY`/`DECLINE`/`CANCEL`), and minor-unit Bill Split calculator on `/transfers`.

- [x] **3.5 Savings Goals / Pockets & Recurring Bills / Tunisian Services** *(P1)*
  - **Vaults / Pockets:** Persisted `savings_goals` + `fund_savings_goal_rpc` + `SavingsGoalController` + `SavingsGoalsPanel.tsx` on `/goals` with progress bars, target dates, round-up badge, Fund/Withdraw transfers.
  - **Recurring & Bill Calendar:** Added `recurring_bills` + `RecurringBillController` + `RecurringBillsPanel.tsx` with Tunisian templates (**STEG**, **SONEDE**, **Topnet**, **Ooredoo**, **Tunisie Telecom**, **Orange**), pause/resume switches, Pay Now, & **Safe-to-Spend** daily allowance (`safeToSpend.ts` + `SafeToSpendCard.tsx`).

- [x] **3.6 Reports Center, PDF Statements, Categorization Rules & Onboarding Wizard** *(P1)*
  - Extended `/analytics` (`AnalyticsPage.tsx`) with date range filters (`MTD`/`QTD`/`YTD`/`12M`/`CUSTOM`), Income vs. Expense grouped bar chart (`IncomeExpenseChart.tsx`), XSS-safe printable PDF *Relevé bancaire* (`pdfStatement.ts`), and sanitized CSV/OFX import (`statementImport.ts` + `StatementImportModal.tsx`).
  - Added `categorization_rules` + `CategorizationRuleController` + `CategorizationRulesPanel.tsx` wired into `QuickTransfer.tsx` auto-categorization, plus a 4-step **Onboarding Wizard** (`OnboardingWizard.tsx`, relaunchable from General Settings).

- [x] **3.7 Complete Account Recovery & Session Flows** *(P0/P1)*
  - Added `/forgot-password` & `/reset-password` pages (`ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx`) + Spring `/api/v1/auth/forgot-password` & `/reset-password`, email verification status/resend & global session revocation (`ProfileSessionCard.tsx`).

- [ ] **3.8 P2 Differentiators** *(P2)*
  - Household / Shared Wallets with viewer/contributor roles.
  - Anomaly detection & end-of-month balance forecasting.
  - Bi-directional offline sync supporting `UPDATE`/`DELETE`, budgets/goals, and Spring Boot API sync target (not just Supabase).

---

## 6. Stage 4 — Non-Functional Hardening & Production Ops (*Besoins Non Fonctionnels*)

- [x] **4.1 Security & Authentication Hardening**
  - Added `HttpOnly; SameSite=Strict` refresh token cookies (`POST /api/v1/auth/refresh`), `TokenRevocationService` + `POST /api/v1/auth/logout`, RFC 6238 `TotpService` (`POST /api/v1/auth/2fa/setup` & `/verify`), and high-value `>= 500` P2P step-up confirmation in `QuickTransfer.tsx`.
  - Added per-IP `RateLimitFilter` (`429` + `Retry-After`), env-driven CORS & security headers in `SecurityConfiguration.java` and `smart-wallet-ui/vercel.json` (CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`), and blocked `plain:` credential fallback in `localAuth.ts`.

- [x] **4.2 Financial Data Integrity & Auditability**
  - Replaced physical `DELETE` undo in `WalletService.java` and `supabase_schema.sql` (`undo_transaction_rpc`) with **immutable append-only double-entry `REVERSAL` entries**.
  - Added `Idempotency-Key` header enforcement on Spring Boot write endpoints (`POST /expense`, `/deposit`, `/transfer`, sent automatically by `spring.adapter.ts`), `audit_events` logging + `GET /api/v1/audit`, `ReconciliationService`, Flyway `V1__baseline_schema.sql`, and versioned `supabase/migrations/20261214000000_vaultis_baseline.sql`.

- [x] **4.3 Object Storage for Avatars & Receipts**
  - Built `mediaStorage.ts` (`< 100 KB` WebP/JPEG compression + Supabase Storage `avatars` bucket upload with graceful fallback) wired into `ProfileIdentityCard.tsx`, plus Supabase `avatars` & `receipts` bucket + owner RLS policies in `supabase_schema.sql`.

- [x] **4.4 Observability, Monitoring & Containerized DevOps**
  - Added `spring-boot-starter-actuator` (`/actuator/health`, `/actuator/prometheus`), Micrometer metrics, `RequestCorrelationFilter` (`X-Request-Id` MDC), `application-prod.properties`, `telemetry.ts` (Web Vitals + error capture + Sentry envelope support wired in `main.tsx` & `ErrorBoundary.tsx`), multi-stage `Dockerfile`s, `nginx.conf`, and `docker-compose.yml`.

- [x] **4.5 E2E, Contract & Integration Testing Gates**
  - Verified **263/263** Vitest specs, **94** Spring JUnit tests (`1` pre-existing skipped), **59/59** active Playwright + Axe WCAG AA E2E tests across Desktop & Mobile + Light/Dark + FR/AR RTL, added `devops-lint` CI validation (`docker compose config -q` + YAML), and published `docs/openapi.yaml` (OpenAPI 3.1.0).

- [x] **4.6 Privacy & Regulatory Compliance (GDPR / Tunisian INPDP Loi 2004-63)**
  - Added trilingual GDPR/INPDP `/privacy` (`PrivacyPolicyPage.tsx`) & `/terms` (`TermsPage.tsx`) linked in `Register.tsx` & `HomePage.tsx`, typed-confirmation Self-Service Account Deletion (`DELETE /api/v1/profile`, `delete_own_account_data_rpc`, `ProfileSessionCard.tsx`), and gated raw Supabase keys behind a Developer/Self-Host switch in `CloudSyncSettingsTab.tsx`.

**Stage 4 Exit Gate:** Passed (`npm run lint` = 0, `npm run test` = 263/263 across 26 Vitest files, `npm run build` = 0 in 1.02s, `.\mvnw.cmd -B test` = 94 passed / 1 pre-existing skipped, `npm run test:e2e` = 59 passed / 3 viewport-specific skips across 6 Playwright + Axe specs, `docker compose config -q` = 0, `graphify update .` = 0 across 291 files).

---

## 7. Execution Protocol

1. **One Stage at a Time:** Complete and verify **Stage 0** completely before starting **Stage 1**, then **Stage 2**, then **Stage 3**, then **Stage 4**.
2. **Parallel Subagent Ownership:** Split each sub-wave across specialized `claude-worker` agents with strict non-overlapping file lists.
3. **Quality Gate After Every Wave:**
   - Frontend: `npm run lint`, `npm run test`, `npm run build`
   - Backend (when touched): `.\mvnw.cmd test`
   - Knowledge Graph: `graphify update .`
   - Visual & Interactive QA: Desktop (`1440×900`) + Mobile (`390×844`) + Arabic RTL + Light/Dark modes in live browser with zero console/page errors.
4. **Track Completion:** Mark completed items `[x]` and update the Progress Tracker table at the top of this file after each Exit Gate passes.
