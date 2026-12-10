import { useState, useEffect, useRef, useCallback, type ReactNode } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  RefreshCw,
  ShieldAlert,
  User as UserIcon,
  Wifi,
  WifiOff,
} from 'lucide-react'

import LandingPage from '@/pages/LandingPage'
import LoginPage from '@/pages/LoginPage'
import RegisterPage from '@/pages/RegisterPage'
import DashboardPage from '@/pages/DashboardPage'
import DetectionPage from '@/pages/DetectionPage'
import ThreatsPage from '@/pages/ThreatsPage'
import UsersPage from '@/pages/UsersPage'
import InvestigationPage from '@/pages/InvestigationPage'
import ExplainableAIDashboard from '@/pages/ExplainableAIDashboard'
import ResponsePage from '@/pages/ResponsePage'
import ReportsPage from '@/pages/ReportsPage'
import MetricsPage from '@/pages/MetricsPage'
import SettingsPage from '@/pages/SettingsPage'
import NeuroShieldLogo from '@/components/brand/NeuroShieldLogo'
import { API_BASE, apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface User {
  id: string
  email: string
  name?: string
  role: string
}

interface HealthState {
  status: 'checking' | 'online' | 'cold-start'
  modelReady: boolean
}

interface AlertSummary {
  id: string
  threat_category: string
  severity: string
  source_ip: string
}

interface NavItem {
  label: string
  href: string
  icon: ReactNode
  badge?: string
  tone?: 'danger' | 'warning'
}

const icons = {
  dashboard: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </svg>
  ),
  detection: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  ),
  threats: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  ),
  users: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
    </svg>
  ),
  investigation: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3M8.5 11h5M11 8.5v5" />
    </svg>
  ),
  explainable: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2a7 7 0 017 7c0 2.4-1.2 3.9-2.5 5.2-.9.9-1.5 2-1.5 3.3H9c0-1.3-.6-2.4-1.5-3.3C6.2 12.9 5 11.4 5 9a7 7 0 017-7z" />
      <path d="M9 21h6M10 18h4" />
    </svg>
  ),
  response: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z" />
    </svg>
  ),
  reports: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
    </svg>
  ),
  metrics: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M3 3v18h18" />
      <path d="M7 15l4-5 3 3 5-7" />
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h.01a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51h.01a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.01a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
    </svg>
  ),
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

function readStoredUser(): User | null {
  const token = localStorage.getItem('authToken')
  const storedUser = localStorage.getItem('user')
  if (!token || !storedUser) return null
  try {
    return JSON.parse(storedUser) as User
  } catch {
    localStorage.removeItem('authToken')
    localStorage.removeItem('user')
    return null
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(readStoredUser)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [health, setHealth] = useState<HealthState>({ status: 'checking', modelReady: true })
  const [alerts, setAlerts] = useState<AlertSummary[]>([])
  const [pendingCount, setPendingCount] = useState<number>(0)
  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  const mainRef = useRef<HTMLElement | null>(null)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    setSidebarOpen(false)
    setNotifOpen(false)
    setProfileOpen(false)
    window.scrollTo({ top: 0 })
    mainRef.current?.scrollTo({ top: 0 })
  }, [location.pathname])

  const checkBackend = useCallback(async () => {
    setHealth((prev) => ({ ...prev, status: 'checking' }))
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 5000)
      const res = await fetch(`${API_BASE}/api/health`, { signal: controller.signal })
      clearTimeout(timer)
      if (!res.ok) throw new Error('unhealthy')
      const data = await res.json()
      setHealth({ status: 'online', modelReady: Boolean(data.model_ready) })

      if (localStorage.getItem('authToken')) {
        const [dash, responses] = await Promise.all([
          apiFetch<{ recent_threats?: AlertSummary[]; active_incidents?: number }>('/api/dashboard').catch(() => null),
          apiFetch<Array<{ id: string }>>('/api/responses?status=pending').catch(() => []),
        ])
        if (dash?.recent_threats) setAlerts(dash.recent_threats.slice(0, 5))
        if (Array.isArray(responses)) setPendingCount(responses.length)
      }
    } catch {
      setHealth({ status: 'cold-start', modelReady: false })
    }
  }, [])

  useEffect(() => {
    if (!user) return
    checkBackend()
  }, [user, checkBackend])

  const logout = () => {
    localStorage.removeItem('authToken')
    localStorage.removeItem('user')
    setUser(null)
    navigate('/login')
  }

  const isAuthenticated = !!user

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </div>
    )
  }

  const monitoringNav: NavItem[] = [
    { label: 'Dashboard', href: '/dashboard', icon: icons.dashboard },
    { label: 'Detection', href: '/detection', icon: icons.detection },
    {
      label: 'Threats',
      href: '/threats',
      icon: icons.threats,
      badge: alerts.length > 0 ? String(alerts.length) : undefined,
      tone: 'danger',
    },
    { label: 'Investigation', href: '/investigation', icon: icons.investigation },
    { label: 'Explainable AI', href: '/explainable', icon: icons.explainable },
  ]

  const manageNav: NavItem[] = [
    {
      label: 'Response',
      href: '/response',
      icon: icons.response,
      badge: pendingCount > 0 ? String(pendingCount) : undefined,
      tone: 'warning',
    },
    { label: 'Reports', href: '/reports', icon: icons.reports },
    { label: 'Metrics', href: '/metrics', icon: icons.metrics },
    { label: 'Users', href: '/users', icon: icons.users },
    { label: 'Settings', href: '/settings', icon: icons.settings },
  ]

  const renderNav = (items: NavItem[]) => (
    <nav className="flex flex-col gap-1">
      {items.map((item) => {
        const active = isActive(location.pathname, item.href)
        return (
          <button
            key={item.href}
            type="button"
            title={collapsed ? item.label : undefined}
            onClick={() => navigate(item.href)}
            className={cn(
              'relative flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left text-sm font-medium transition-all duration-150',
              collapsed && 'justify-center px-2',
              active
                ? 'border-primary/25 bg-primary/10 text-foreground shadow-[inset_2px_0_0_#22d3ee]'
                : 'text-muted-foreground hover:bg-card/80 hover:text-foreground',
            )}
          >
            <span className={cn('h-[18px] w-[18px] shrink-0 [&>svg]:h-[18px] [&>svg]:w-[18px]', active && 'text-primary')}>
              {item.icon}
            </span>
            {!collapsed && <span className="truncate">{item.label}</span>}
            {!collapsed && item.badge && (
              <span
                className={cn(
                  'ml-auto rounded-full border px-2 py-px font-mono text-[11px] font-semibold',
                  item.tone === 'warning'
                    ? 'border-warning/30 bg-warning/10 text-warning'
                    : 'border-critical/30 bg-critical/10 text-critical',
                )}
              >
                {item.badge}
              </span>
            )}
          </button>
        )
      })}
    </nav>
  )

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Collapsible Sidebar */}
      <aside
        className={cn(
          'fixed left-0 top-0 z-50 flex h-screen shrink-0 flex-col border-r border-border bg-sidebar px-3 py-4 transition-all duration-200',
          'md:sticky',
          collapsed ? 'w-[76px]' : 'w-64',
          sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0',
        )}
      >
        <div className={cn('flex items-center justify-between pb-5', collapsed ? 'justify-center' : 'px-1')}>
          <button type="button" onClick={() => navigate('/dashboard')} className="text-left">
            <NeuroShieldLogo
              size="sm"
              showWordmark={!collapsed}
              subtitle={collapsed ? undefined : 'Threat Intelligence'}
            />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="hidden h-7 w-7 place-items-center rounded-lg border border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-primary md:grid"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto">
          <div>
            {!collapsed && (
              <div className="px-3 pb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                Monitoring
              </div>
            )}
            {renderNav(monitoringNav)}
          </div>

          <div>
            {!collapsed && (
              <div className="px-3 pb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                Manage
              </div>
            )}
            {renderNav(manageNav)}
          </div>
        </div>

        <div className="mt-4 border-t border-border pt-3">
          {!collapsed && (
            <div className="mb-2.5 flex items-center gap-2.5 rounded-xl border border-border bg-card/80 px-3 py-2 text-xs">
              <span
                className={cn(
                  'h-2 w-2 shrink-0 rounded-full',
                  health.status === 'online'
                    ? 'bg-success'
                    : health.status === 'checking'
                      ? 'animate-pulse bg-warning'
                      : 'bg-critical',
                )}
              />
              <div className="min-w-0">
                <div className="truncate font-medium text-foreground">
                  {health.status === 'online'
                    ? 'API Connected'
                    : health.status === 'checking'
                      ? 'Connecting API…'
                      : 'Backend Waking / Offline'}
                </div>
                <div className="truncate text-[11px] text-muted-foreground">
                  {health.modelReady ? 'ML Artifact Ready' : 'Check Model Status'}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={logout}
            title={collapsed ? 'Logout' : undefined}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-xl border border-transparent px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:border-critical/25 hover:bg-critical/10 hover:text-critical',
              collapsed && 'justify-center px-2',
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Navbar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-border bg-background/85 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-foreground md:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs sm:inline-flex">
              {health.status === 'online' ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-success" />
                  <span className="text-muted-foreground">Backend Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-warning" />
                  <span className="text-warning">
                    {health.status === 'checking' ? 'Checking backend…' : 'Cold start / unreachable'}
                  </span>
                  <button
                    type="button"
                    onClick={checkBackend}
                    className="ml-1 inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Notification Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((p) => !p)
                  setProfileOpen(false)
                }}
                className="relative grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-critical" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
                  <div className="flex items-center justify-between border-b border-border bg-sidebar px-4 py-2.5 text-xs font-semibold">
                    <span>Recent Threat Alerts</span>
                    <span className="font-mono text-primary">{alerts.length}</span>
                  </div>
                  <div className="max-h-72 divide-y divide-border overflow-y-auto">
                    {alerts.length === 0 ? (
                      <div className="p-4 text-center text-xs text-muted-foreground">
                        No recent alerts loaded.
                      </div>
                    ) : (
                      alerts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => navigate(`/investigation/${a.id}`)}
                          className="flex w-full items-start gap-2.5 px-4 py-3 text-left text-xs hover:bg-background/60"
                        >
                          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-critical" />
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground">
                              {a.threat_category} · {a.severity}
                            </div>
                            <div className="truncate font-mono text-[11px] text-muted-foreground">
                              Source {a.source_ip}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((p) => !p)
                  setNotifOpen(false)
                }}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-1.5 text-left transition-colors hover:border-primary/40"
              >
                <div className="grid h-7 w-7 place-items-center rounded-lg bg-primary/15 text-primary">
                  <UserIcon className="h-4 w-4" />
                </div>
                <div className="hidden text-xs sm:block">
                  <div className="max-w-[140px] truncate font-medium text-foreground">{user.email}</div>
                  <div className="font-mono text-[10px] uppercase text-primary">{user.role || 'user'}</div>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-border bg-card p-1.5 shadow-2xl">
                  <div className="border-b border-border px-3 py-2 text-xs">
                    <div className="truncate font-semibold text-foreground">{user.email}</div>
                    <div className="font-mono text-[10px] uppercase text-muted-foreground">
                      Role: {user.role || 'user'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/settings')}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-foreground hover:bg-background/70"
                  >
                    Settings &amp; Diagnostics
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-critical hover:bg-critical/10"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Cold-start Banner when Render backend is waking */}
        {health.status === 'cold-start' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warning/30 bg-warning/10 px-4 py-2 text-xs text-amber-200 sm:px-6">
            <span>
              Backend API is waking up (free-tier cold start) or unreachable. Live queries will resume once ready.
            </span>
            <button
              type="button"
              onClick={checkBackend}
              className="rounded-md border border-warning/40 bg-background/50 px-2.5 py-1 font-medium text-warning hover:bg-background"
            >
              Retry Connection
            </button>
          </div>
        )}

        <main ref={mainRef} className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/detection" element={<DetectionPage />} />
            <Route path="/threats" element={<ThreatsPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/investigation/:threatId?" element={<InvestigationPage />} />
            <Route path="/explainable" element={<ExplainableAIDashboard />} />
            <Route path="/response" element={<ResponsePage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/metrics" element={<MetricsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}
