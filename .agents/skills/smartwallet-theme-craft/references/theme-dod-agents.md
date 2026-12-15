# SmartWallet Theme Craft (v4) — Multi-Agent Terminal Execution Plan

Divide work strictly between **Claude Code CLI** (heavier architectural/complex refactors) and **OpenCode CLI** (non-Claude model for focused cleanups, secondary files, static SVG/PWA assets, and verification) with **zero overlapping file edits**.

## 1. Claude Agent A (Heavy Core: Tokens, Framed Hub Shell, Card, Primitives)
- `src/index.css`
- `src/components/Layout.tsx`
- `src/components/layout/Sidebar.tsx`
- `src/components/Navbar.tsx`
- `src/components/layout/BottomNav.tsx`
- `src/components/brand/EliteCard.tsx`
- `src/components/ui/Card.tsx`
- `src/components/ui/Button.tsx`
- `src/components/ui/primitives.tsx` (`ArcGauge`, `StatusDot`, flat `Delta`, `ProgressBar`)
- `src/components/backgrounds/AuraBackground.tsx`

## 2. Claude Agent B (Heavy Features: Landing Page + Real Mobile Mockup + Auth + Straight SVGs)
- `src/pages/HomePage.tsx` (Hero/Landing vibe + orthogonal `BlueprintGrid` + real mobile home screen inside `PhoneMockup`)
- `src/components/layout/UnifiedAuthLayout.tsx`, `src/components/Login.tsx`, `src/components/Register.tsx`
- `src/components/brand/FintechBackgroundDecor.tsx` (straight orthogonal SVG geometry, zero rosettes/mosque arches)
- `src/components/brand/VaultisMascot.tsx`
- `src/features/dashboard/BalancePanel.tsx`, `StatCards.tsx`, `Sparkline.tsx`, `BudgetHealthCard.tsx` (`ArcGauge`), `FlowAnalytics.tsx`, `FlowChart.tsx`, `QuickTransfer.tsx`, `RecentActivity.tsx`
- `src/pages/DashBoard.tsx`, `CardsPage.tsx`, `BudgetsPage.tsx`, `AnalyticsPage.tsx`

## 3. OpenCode Agent C (Non-Claude Model: Logo + PWA Icons + Manifest)
- `src/components/brand/Logo.tsx` (simple geometric flat `V` mark)
- `scripts/generate-pwa-icons.mjs` + run `npm run icons` (`pwa-192x192.png`, `pwa-512x512.png`, `apple-touch-icon.png`)
- `public/favicon.svg`, `public/vaultis-icon.svg`, `public/vaultis-logo-full.svg`
- `index.html`, `vite.config.ts` (`theme_color` / `background_color` `#155263`)

## 4. OpenCode Agent D (Non-Claude Model: Hardcoded Tailwind Cleanup Across Shared Widgets/Modals/Settings)
- `src/features/goals/SafeToSpendCard.tsx`
- `src/features/budgets/CategoryEnvelopeCard.tsx`
- `src/features/cards/CardControlsPanel.tsx`
- `src/features/analytics/IncomeExpenseChart.tsx`
- `src/features/transactions/TransactionDetailSheet.tsx`
- `src/features/transfers/QrPayPanel.tsx`, `BeneficiaryDirectoryPanel.tsx`
- `src/features/settings/CategoriesSettingsTab.tsx`, `GeneralSettingsTab.tsx`, `DataExportSettingsTab.tsx`, `CloudSyncSettingsTab.tsx`
- `src/features/profile/ProfileSessionCard.tsx`, `ProfileIdentityCard.tsx`
- `src/components/SyncStatusBadge.tsx`, `SyncCenterDrawer.tsx`, `DayDetailsModal.tsx`, `PwaInstallPrompt.tsx`, `CommandPalette.tsx`
- `src/context/ToastContext.tsx`, `src/components/ui/TransactionUndoToast.tsx`, `BottomSheet.tsx`, `Switch.tsx`, `TextField.tsx`, `Select.tsx`, `Tabs.tsx`, `Alert.tsx`
- `src/pages/ProfilePage.tsx`, `SettingsPage.tsx`, `TransactionsPage.tsx`
