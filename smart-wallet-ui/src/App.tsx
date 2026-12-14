import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { lazy, Suspense, useEffect, type JSX } from 'react'
import Layout from './components/Layout'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { AuthProvider, useAuth } from './context/AuthContext'
import { queryClient } from './core/query'
import { ThemeProvider } from './theme/ThemeProvider'
import { LanguageProvider } from './context/LanguageContext'
import { PreferencesProvider } from './context/PreferencesContext'
import { ToastProvider } from './context/ToastContext'

const HomePage = lazy(() => import('./pages/HomePage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'))
const Dashboard = lazy(() => import('./pages/DashBoard'))
const TransactionsPage = lazy(() => import('./pages/TransactionsPage'))
const TransfersPage = lazy(() => import('./pages/TransfersPage'))
const CardsPage = lazy(() => import('./pages/CardsPage'))
const BudgetsPage = lazy(() => import('./pages/BudgetsPage'))
const GoalsPage = lazy(() => import('./pages/GoalsPage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'))
const TermsPage = lazy(() => import('./pages/TermsPage'))

/** Branded placeholder shown while a page chunk or the initial session is loading. */
function PageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="SmartWallet" className="min-h-screen bg-[var(--bg)] p-4 sm:p-8">
      <div className="mx-auto max-w-6xl animate-pulse space-y-6">
        <div className="h-3 w-32 rounded-full bg-[var(--accent)] opacity-40" />
        <div className="h-9 w-64 max-w-full rounded-xl bg-[var(--surface)]" />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="h-56 rounded-[28px] bg-[var(--surface)] p-6">
              <div className="h-2 w-24 rounded-full bg-[var(--accent)] opacity-40" />
            </div>
            <div className="h-40 rounded-[28px] bg-[var(--surface)]" />
          </div>
          <div className="h-72 rounded-[28px] bg-[var(--surface)]" />
        </div>
      </div>
    </div>
  )
}

const hasDemoSession = (): boolean =>
  typeof window !== 'undefined' &&
  (new URLSearchParams(window.location.search).get('demo') === 'true' ||
    localStorage.getItem('token') === 'sw-demo-session')

// Background refreshes (`isRefreshing`) are deliberately ignored: they must never unmount the page.
function RequireAuth({ children }: { children: JSX.Element }): JSX.Element {
  const { isAuthenticated, loading } = useAuth()

  if (isAuthenticated || hasDemoSession()) return children
  if (loading) return <PageSkeleton />
  return <Navigate to="/login" replace />
}

function RedirectIfAuthenticated({ children }: { children: JSX.Element }): JSX.Element {
  const { isAuthenticated, loading } = useAuth()

  if (isAuthenticated) return <Navigate to="/dashboard" replace />
  if (loading && !hasDemoSession()) return <PageSkeleton />
  return children
}

/** Old sub-routes point at their new pages. The query string (e.g. `?demo=true`) is kept. */
function LegacyRedirect({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={{ pathname: to, search }} replace />
}

/** The current protected page. Keyed by path so a crashed page doesn't stay on screen after navigating. */
function ProtectedPage() {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary key={pathname}>
      <Suspense fallback={<PageSkeleton />}>
        <Outlet />
      </Suspense>
    </ErrorBoundary>
  )
}

/** A new page starts at the top. Hash changes and hash targets are left to the page itself. */
function ScrollToTop() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    if (hash) return
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    document.documentElement.scrollTop = 0
  }, [pathname, hash])

  return null
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="emerald">
        <LanguageProvider>
          <PreferencesProvider>
            <ToastProvider>
              <BrowserRouter>
                <ScrollToTop />
                <AuthProvider>
                  <Suspense fallback={<PageSkeleton />}>
                    <Routes>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/privacy" element={<PrivacyPolicyPage />} />
                      <Route path="/terms" element={<TermsPage />} />

                      {/* Auth Pages - No Layout */}
                      <Route
                        path="/login"
                        element={
                          <RedirectIfAuthenticated>
                            <LoginPage />
                          </RedirectIfAuthenticated>
                        }
                      />
                      <Route
                        path="/register"
                        element={
                          <RedirectIfAuthenticated>
                            <RegisterPage />
                          </RedirectIfAuthenticated>
                        }
                      />
                      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                      <Route path="/reset-password" element={<ResetPasswordPage />} />

                      {/* Protected Routes - one shared Layout that stays mounted across pages */}
                      <Route
                        element={
                          <RequireAuth>
                            <Layout>
                              <ProtectedPage />
                            </Layout>
                          </RequireAuth>
                        }
                      >
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/transactions" element={<TransactionsPage />} />
                        <Route path="/transfers" element={<TransfersPage />} />
                        <Route path="/cards" element={<CardsPage />} />
                        <Route path="/budgets" element={<BudgetsPage />} />
                        <Route path="/goals" element={<GoalsPage />} />
                        <Route path="/analytics" element={<AnalyticsPage />} />
                        <Route path="/profile" element={<ProfilePage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                      </Route>

                      <Route path="/dashboard/cartes" element={<LegacyRedirect to="/cards" />} />
                      <Route path="/dashboard/transactions" element={<LegacyRedirect to="/transactions" />} />
                      <Route path="/dashboard/profil" element={<LegacyRedirect to="/profile" />} />

                      {/* Catch all - redirect to home */}
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Suspense>
                </AuthProvider>
              </BrowserRouter>
            </ToastProvider>
          </PreferencesProvider>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
