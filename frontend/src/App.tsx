import { useState, useEffect, useRef, useCallback, type ReactNode } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  BarChart3,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  User as UserIcon,
  Users,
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
import ProfilePage from '@/pages/ProfilePage'
import NeuroShieldLogo from '@/components/brand/NeuroShieldLogo'
import UserAvatar from '@/components/ui/UserAvatar'
import { API_BASE, apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface User {
  id: string
  email: string
  name?: string
  avatar_url?: string | null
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

  // Sync user state if ProfilePage updates display name in localStorage
  useEffect(() => {
    const syncUser = () => setUser(readStoredUser())
    window.addEventListener('neuroshield:user-updated', syncUser)
    return () => window.removeEventListener('neuroshield:user-updated', syncUser)
  }, [])

  useEffect(() => {
    setSidebarOpen(false)
    setNotifOpen(false)
    setProfileOpen(false)
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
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
          apiFetch<{ recent_threats?: AlertSummary[] }>('/api/dashboard').catch(() => null),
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

  if (!user) {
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

  const displayName = user.name || user.email.split('@')[0]

  const monitoringNav: NavItem[] = [
    { label: 'Dashboard', href: '/dashboard', icon: <LayoutDashboard className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Detection', href: '/detection', icon: <Activity className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    {
      label: 'Threats',
      href: '/threats',
      icon: <ShieldAlert className="h-[18px] w-[18px]" strokeWidth={1.85} />,
      badge: alerts.length > 0 ? String(alerts.length) : undefined,
      tone: 'danger',
    },
    { label: 'Investigation', href: '/investigation', icon: <Search className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Explainable AI', href: '/explainable', icon: <Lightbulb className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
  ]

  const manageNav: NavItem[] = [
    {
      label: 'Response',
      href: '/response',
      icon: <Shield className="h-[18px] w-[18px]" strokeWidth={1.85} />,
      badge: pendingCount > 0 ? String(pendingCount) : undefined,
      tone: 'warning',
    },
    { label: 'Reports', href: '/reports', icon: <FileText className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Metrics', href: '/metrics', icon: <BarChart3 className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Users', href: '/users', icon: <Users className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Profile', href: '/profile', icon: <UserIcon className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Settings', href: '/settings', icon: <Settings className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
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
              'group relative flex w-full items-center gap-3.5 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium tracking-[-0.01em] transition-colors duration-150',
              collapsed && 'justify-center px-2',
              active ? 'text-foreground' : 'text-slate-400 hover:bg-white/[0.035] hover:text-slate-100',
            )}
          >
            {active && (
              <motion.span
                layoutId="sidebar-active-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="absolute inset-0 rounded-lg border border-white/[0.08] bg-white/[0.055]"
              />
            )}
            {active && (
              <motion.span
                layoutId="sidebar-active-accent"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="absolute bottom-2 left-0 top-2 w-[3px] rounded-full bg-primary"
              />
            )}
            <span className={cn('relative z-10 shrink-0 transition-colors', active ? 'text-primary' : 'text-slate-400 group-hover:text-slate-200')}>
              {item.icon}
            </span>
            {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
            {!collapsed && item.badge && (
              <span
                className={cn(
                  'relative z-10 ml-auto rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold',
                  item.tone === 'warning'
                    ? 'border-warning/25 bg-warning/15 text-warning'
                    : 'border-critical/25 bg-critical/15 text-critical',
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
      <motion.aside
        animate={{ width: collapsed ? 76 : 264 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          'fixed left-0 top-0 z-50 flex h-screen shrink-0 flex-col border-r border-border bg-sidebar px-3.5 py-5',
          'md:sticky',
          sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0',
        )}
      >
        <div className={cn('flex items-center justify-between pb-6', collapsed ? 'justify-center' : 'px-1.5')}>
          <button type="button" onClick={() => navigate('/dashboard')} className="text-left">
            <NeuroShieldLogo
              size="sm"
              showWordmark={!collapsed}
              subtitle={collapsed ? undefined : 'SOC Platform'}
            />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="hidden h-7 w-7 place-items-center rounded-md border border-border bg-card text-slate-400 transition-colors hover:border-slate-600 hover:text-foreground md:grid"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto pr-0.5">
          <div>
            {!collapsed && (
              <div className="px-3.5 pb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                Monitoring
              </div>
            )}
            {renderNav(monitoringNav)}
          </div>

          <div>
            {!collapsed && (
              <div className="px-3.5 pb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                Operations
              </div>
            )}
            {renderNav(manageNav)}
          </div>
        </div>

        <div className="mt-4 border-t border-border pt-3">
          {!collapsed && (
            <div className="mb-2 flex items-center gap-2.5 rounded-lg border border-border bg-card/60 px-3 py-2 text-xs">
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
                      ? 'Connecting…'
                      : 'Backend Offline'}
                </div>
                <div className="truncate text-[11px] text-slate-400">
                  {health.modelReady ? 'ML Model Loaded' : 'Artifact Missing'}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={logout}
            title={collapsed ? 'Sign out' : undefined}
            className={cn(
              'flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-critical/10 hover:text-critical',
              collapsed && 'justify-center px-2',
            )}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </motion.aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Enterprise Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-border bg-background/90 px-4 py-2.5 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-card text-foreground md:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="hidden items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1 text-xs sm:inline-flex">
              {health.status === 'online' ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-success" />
                  <span className="text-slate-300">System Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-warning" />
                  <span className="text-warning">
                    {health.status === 'checking' ? 'Checking API…' : 'Cold Start / Offline'}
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

          <div className="flex items-center gap-2">
            {/* Notification Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((p) => !p)
                  setProfileOpen(false)
                }}
                className="relative grid h-9 w-9 place-items-center rounded-lg border border-border bg-card text-slate-400 transition-colors hover:border-slate-600 hover:text-foreground"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-critical" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-xl">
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
                          className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left text-xs transition-colors hover:bg-white/[0.03]"
                        >
                          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-critical" />
                          <div className="min-w-0">
                            <div className="font-medium text-foreground">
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

            {/* Clean Profile Trigger & Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((p) => !p)
                  setNotifOpen(false)
                }}
                className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-left transition-colors hover:border-slate-600"
              >
                <UserAvatar name={displayName} email={user.email} avatarUrl={user.avatar_url} size="sm" />
                <div className="hidden min-w-0 text-xs sm:block">
                  <div className="max-w-[140px] truncate font-medium leading-tight text-foreground">
                    {displayName}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] uppercase leading-tight text-slate-400">
                    {user.role || 'user'}
                  </div>
                </div>
                <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-border bg-card shadow-xl">
                  <div className="border-b border-border bg-sidebar px-4 py-3">
                    <div className="truncate text-sm font-semibold text-foreground">{displayName}</div>
                    <div className="truncate text-xs text-slate-400">{user.email}</div>
                    <span className="mt-1.5 inline-block rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] uppercase text-primary">
                      {user.role || 'user'}
                    </span>
                  </div>

                  <div className="p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        navigate('/profile')
                        setProfileOpen(false)
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.04]"
                    >
                      <UserIcon className="h-4 w-4 text-slate-400" />
                      <span>My Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigate('/settings')
                        setProfileOpen(false)
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.04]"
                    >
                      <Settings className="h-4 w-4 text-slate-400" />
                      <span>Settings &amp; Diagnostics</span>
                    </button>
                  </div>

                  <div className="border-t border-border p-1.5">
                    <button
                      type="button"
                      onClick={logout}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-critical transition-colors hover:bg-critical/10"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Cold-start Banner */}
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

        <main ref={mainRef} className="flex-1 overflow-y-auto p-5 sm:p-6 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              <Routes location={location}>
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
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}
