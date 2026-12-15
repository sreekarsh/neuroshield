import { useState, useEffect, useRef, useCallback, type ReactNode } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  Archive,
  BarChart3,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  HelpCircle,
  Hexagon,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Lightbulb,
  LogOut,
  Menu,
  Palette,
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
import VaultPage from '@/pages/VaultPage'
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
  latencyMs: number | null
  modelName: string
  modelVersion: string
  f1Score: number | null
  agentsActive: number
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
  const [health, setHealth] = useState<HealthState>({
    status: 'checking',
    modelReady: true,
    latencyMs: null,
    modelName: 'XGBoost',
    modelVersion: 'v1.0.0',
    f1Score: null,
    agentsActive: 7,
  })
  const [alerts, setAlerts] = useState<AlertSummary[]>([])
  const [threatCount, setThreatCount] = useState(0)
  useEffect(() => {
    const onCleared = () => setThreatCount(0)
    const onRespUpdated = () => {
      apiFetch<Array<{ status: string }>>('/api/responses?status=pending')
        .then((r) => setPendingCount(r.length))
        .catch(() => {})
    }
    window.addEventListener('neuroshield-threats-cleared', onCleared)
    window.addEventListener('neuroshield-responses-updated', onRespUpdated)
    return () => {
      window.removeEventListener('neuroshield-threats-cleared', onCleared)
      window.removeEventListener('neuroshield-responses-updated', onRespUpdated)
    }
  }, [])
  const [pendingCount, setPendingCount] = useState<number>(0)
  const [healthOpen, setHealthOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifRead, setNotifRead] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const avatarKey = `neuroshield_avatar:${(user?.email || 'default').toLowerCase()}`
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => localStorage.getItem(avatarKey))
  useEffect(() => {
    const syncAvatar = () => setAvatarUrl(localStorage.getItem(avatarKey))
    syncAvatar()
    window.addEventListener('neuroshield-profile-updated', syncAvatar)
    window.addEventListener('storage', syncAvatar)
    return () => {
      window.removeEventListener('neuroshield-profile-updated', syncAvatar)
      window.removeEventListener('storage', syncAvatar)
    }
  }, [avatarKey])
  const [themeMode, setThemeMode] = useState<'slate' | 'midnight' | 'emerald'>(() => {
    const saved = localStorage.getItem('neuroshield_theme')
    return saved === 'midnight' || saved === 'emerald' ? saved : 'slate'
  })
  const [themeOpen, setThemeOpen] = useState(false)
  const [tenant, setTenant] = useState('Prod-SOC-01 · Live')
  const [tenantOpen, setTenantOpen] = useState(false)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [cmdQuery, setCmdQuery] = useState('')

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmdOpen((prev) => !prev)
      } else if (e.key === 'Escape') {
        setCmdOpen(false)
        setTenantOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const mainRef = useRef<HTMLElement | null>(null)
  const themeRef = useRef<HTMLDivElement | null>(null)
  const notifRef = useRef<HTMLDivElement | null>(null)
  const profileRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = themeMode
  }, [themeMode])

  useEffect(() => {
    const syncUser = () => setUser(readStoredUser())
    window.addEventListener('storage', syncUser)
    window.addEventListener('neuroshield-user-updated', syncUser)
    return () => {
      window.removeEventListener('storage', syncUser)
      window.removeEventListener('neuroshield-user-updated', syncUser)
    }
  }, [])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (themeRef.current && !themeRef.current.contains(target)) {
        setThemeOpen(false)
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false)
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])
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
    setHealthOpen(false)
    setNotifOpen(false)
    setProfileOpen(false)
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [location.pathname])

  const checkBackend = useCallback(async () => {
    setHealth((prev) => ({ ...prev, status: 'checking' }))
    const t0 = performance.now()
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 5000)
      const res = await fetch(`${API_BASE}/api/health`, { signal: controller.signal })
      clearTimeout(timer)
      if (!res.ok) throw new Error('unhealthy')
      const data = await res.json()
      const latencyMs = Math.round(performance.now() - t0)

      let modelName = 'XGBoost'
      let modelVersion = 'v1.0.0'
      let f1Score: number | null = null
      let agentsActive = 7

      if (localStorage.getItem('authToken')) {
        const [dash, responses, metrics, agentRes] = await Promise.all([
          apiFetch<{ recent_threats?: AlertSummary[] }>('/api/dashboard').catch(() => null),
          apiFetch<Array<{ id: string }>>('/api/responses?status=pending').catch(() => []),
          apiFetch<{ model_name?: string; model_version?: string; selected_metrics?: { f1_score?: number } }>('/api/models/metrics').catch(() => null),
          apiFetch<{ agents?: Array<{ status: string }> }>('/api/agents/status').catch(() => null),
        ])
        if (dash?.recent_threats) setAlerts(dash.recent_threats.slice(0, 5))
        setThreatCount((dash as { active_incidents?: number; recent_threats?: AlertSummary[] })?.active_incidents ?? dash?.recent_threats?.length ?? 0)
        if (Array.isArray(responses)) setPendingCount(responses.length)
        if (metrics) {
          modelName = metrics.model_name || modelName
          modelVersion = metrics.model_version || modelVersion
          f1Score = metrics.selected_metrics?.f1_score ?? null
        }
        if (agentRes?.agents) {
          agentsActive = agentRes.agents.length
        }
      }

      setHealth({
        status: 'online',
        modelReady: Boolean(data.model_ready),
        latencyMs,
        modelName,
        modelVersion,
        f1Score,
        agentsActive,
      })
    } catch {
      setHealth((prev) => ({ ...prev, status: 'cold-start', modelReady: false, latencyMs: null }))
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
      badge: threatCount > 0 ? String(threatCount) : undefined,
      tone: 'danger',
    },
    { label: 'Investigation', href: '/investigation', icon: <Search className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Explainable AI', href: '/explainable', icon: <Lightbulb className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
  ]

  const operationsNav: NavItem[] = [
    {
      label: 'Response',
      href: '/response',
      icon: <Shield className="h-[18px] w-[18px]" strokeWidth={1.85} />,
      badge: pendingCount > 0 ? String(pendingCount) : undefined,
      tone: 'warning',
    },
    { label: 'Reports', href: '/reports', icon: <FileText className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Metrics', href: '/metrics', icon: <BarChart3 className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Vault', href: '/vault', icon: <Archive className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
  ]

  const utilityNav: NavItem[] = [
    { label: 'Users', href: '/users', icon: <Users className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Profile', href: '/profile', icon: <UserIcon className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
    { label: 'Settings', href: '/settings', icon: <Settings className="h-[18px] w-[18px]" strokeWidth={1.85} /> },
  ]

  const allNavItems = [...monitoringNav, ...operationsNav, ...utilityNav]
  const filteredCmdItems = allNavItems.filter((item) =>
    item.label.toLowerCase().includes(cmdQuery.trim().toLowerCase()),
  )

  const renderNav = (items: NavItem[]) => (
    <nav className="flex flex-col gap-0.5">
      {items.map((item) => {
        const active = isActive(location.pathname, item.href)
        return (
          <button
            key={item.href}
            type="button"
            title={collapsed ? item.label : undefined}
            onClick={() => navigate(item.href)}
            className={cn(
              'group relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium tracking-[-0.01em] transition-all duration-150',
              collapsed && 'justify-center px-2',
              active
                ? 'border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.02] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100',
            )}
          >
            {active && !collapsed && (
              <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-sky-400 shadow-[0_0_8px_#38BDF8]" />
            )}
            <span
              className={cn(
                'relative z-10 shrink-0 transition-colors duration-150',
                active
                  ? 'text-sky-400 drop-shadow-[0_0_6px_rgba(56,189,248,0.45)]'
                  : 'text-zinc-500 group-hover:text-zinc-300',
              )}
            >
              {item.icon}
            </span>
            {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
            {!collapsed && item.badge && (
              <span
                className={cn(
                  'relative z-10 ml-auto rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
                  item.tone === 'warning'
                    ? 'border-amber-500/30 bg-amber-500/15 text-amber-400'
                    : 'border-rose-500/30 bg-rose-500/15 text-rose-400',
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
      {/* Collapsible Enterprise Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 68 : 264 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          'fixed left-0 top-0 z-50 flex h-screen shrink-0 flex-col border-r border-white/[0.08] bg-[#0C0C0E] px-3 py-4',
          'md:sticky',
          sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0',
        )}
      >
        {/* Top Brand & Collapse */}
        <div className={cn('flex items-center justify-between pb-3', collapsed ? 'justify-center' : 'px-1')}>
          <button type="button" onClick={() => navigate('/dashboard')} className="text-left" title={collapsed ? 'NeuroShield' : undefined}>
            <NeuroShieldLogo
              size="sm"
              showWordmark={!collapsed}
              subtitle={collapsed ? undefined : 'SOC Platform'}
            />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="hidden h-7 w-7 place-items-center rounded-md border border-white/10 bg-[#111114] text-slate-400 transition-colors hover:border-slate-600 hover:text-white md:grid"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Environment / Tenant Switcher + Command Palette */}
        {!collapsed ? (
          <div className="mb-4 space-y-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setTenantOpen((prev) => !prev)}
                className="flex h-8 w-full items-center justify-between rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/15 hover:bg-white/[0.05]"
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                  <span className="truncate font-mono text-[11px]">{tenant}</span>
                </span>
                <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform', tenantOpen && 'rotate-180')} />
              </button>
              {tenantOpen && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 rounded-lg border border-white/10 bg-[#111114] p-1 shadow-xl">
                  {['Prod-SOC-01 · Live', 'Staging-SOC-02 · Replay', 'Lab-CICIDS · Offline'].map((env) => (
                    <button
                      key={env}
                      type="button"
                      onClick={() => {
                        setTenant(env)
                        setTenantOpen(false)
                      }}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left font-mono text-[11px] transition-colors',
                        tenant === env ? 'bg-sky-500/15 text-sky-300' : 'text-slate-300 hover:bg-white/[0.05]',
                      )}
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          env.includes('Live') ? 'bg-emerald-400' : env.includes('Replay') ? 'bg-amber-400' : 'bg-slate-400',
                        )}
                      />
                      <span className="truncate">{env}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setCmdQuery('')
                setCmdOpen(true)
              }}
              className="flex w-full items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5 text-xs text-zinc-400 transition-all hover:border-sky-500/40 hover:bg-white/[0.04] hover:text-zinc-200 hover:ring-2 hover:ring-sky-500/10"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <span className="truncate">Search threats, IPs...</span>
              </span>
              <kbd className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 shadow-[0_1px_0_rgba(255,255,255,0.08)]">
                ⌘K
              </kbd>
            </button>
          </div>
        ) : (
          <div className="mb-3 flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCmdQuery('')
                setCmdOpen(true)
              }}
              title="Command Palette (⌘K)"
              className="grid h-9 w-9 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.02] text-slate-400 transition-colors hover:border-white/15 hover:bg-white/[0.05] hover:text-slate-200"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Scrollable Middle Navigation */}
        <div className="flex-1 space-y-4 overflow-y-auto pr-0.5">
          <div className="border-t border-white/[0.06] pt-3">
            {!collapsed && (
              <div className="px-3 pb-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                Monitoring
              </div>
            )}
            {renderNav(monitoringNav)}
          </div>

          <div className="border-t border-white/[0.06] pt-3">
            {!collapsed && (
              <div className="px-3 pb-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                Operations
              </div>
            )}
            {renderNav(operationsNav)}
          </div>
        </div>

        {/* Pinned Bottom Utility Footer */}
        <div className="mt-3 space-y-1 border-t border-white/[0.06] pt-3">
          {renderNav(utilityNav)}
          <button
            type="button"
            onClick={logout}
            title={collapsed ? 'Sign out' : undefined}
            className={cn(
              'mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-zinc-400 transition-colors duration-150 hover:bg-rose-500/[0.08] hover:text-rose-400',
              collapsed && 'justify-center px-2',
            )}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" strokeWidth={1.85} />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </motion.aside>

      {/* Command Palette Quick-Jump Modal */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/65 px-4 pt-24 backdrop-blur-sm"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-xl border border-white/10 bg-[#111114] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-white/10 px-3.5 py-2.5">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to route or search threats..."
                className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-500 outline-none"
              />
              <kbd className="rounded border border-white/10 bg-[#0A0A0C] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                ESC
              </kbd>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {filteredCmdItems.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    navigate(item.href)
                    setCmdOpen(false)
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-slate-300 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="text-slate-400">{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">{item.href}</span>
                </button>
              ))}
              {cmdQuery.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    navigate(`/threats?q=${encodeURIComponent(cmdQuery.trim())}`)
                    setCmdOpen(false)
                  }}
                  className="mt-1 flex w-full items-center justify-between rounded-lg border border-sky-500/20 bg-sky-500/10 px-3 py-2 text-left text-xs text-sky-300 transition-colors hover:bg-sky-500/20"
                >
                  <span>Search threats & IPs for &ldquo;{cmdQuery.trim()}&rdquo;</span>
                  <span className="font-mono text-[11px]">/threats</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Enterprise Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-white/[0.08] bg-[#0C0C0E]/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <motion.span
              initial={{ x: '-30%' }}
              animate={{ x: '230%' }}
              transition={{
                duration: 4.2,
                repeat: Infinity,
                repeatType: 'reverse',
                ease: 'easeInOut',
              }}
              className="absolute bottom-0 left-0 h-px w-1/3 bg-gradient-to-r from-transparent via-violet-400/90 to-transparent shadow-[0_0_12px_rgba(139,92,246,0.7)]"
            />
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-card text-foreground md:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setHealthOpen((p) => !p)
                  setNotifOpen(false)
                  setProfileOpen(false)
                }}
                className="hidden items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs transition-colors hover:border-slate-600 sm:inline-flex"
              >
                {health.status === 'online' ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span className="font-medium text-zinc-200">System Operational</span>
                    <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5 text-warning" />
                    <span className="text-warning">
                      {health.status === 'checking' ? 'Checking API…' : 'Cold Start / Offline'}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-warning" />
                  </>
                )}
              </button>

              {healthOpen && (
                <div className="absolute left-0 z-50 mt-2 w-72 overflow-hidden rounded-xl border border-border border-t-white/10 bg-card shadow-2xl">
                  <div className="flex items-center justify-between border-b border-border bg-sidebar px-4 py-2.5 text-xs font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Wifi className={cn('h-3.5 w-3.5', health.status === 'online' ? 'text-success' : 'text-warning')} />
                      System Health
                    </span>
                    <button
                      type="button"
                      onClick={checkBackend}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Ping
                    </button>
                  </div>
                  <div className="space-y-2.5 p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">API Latency</span>
                      <span className="font-mono font-semibold tabular-nums text-foreground">
                        {health.latencyMs !== null ? `${health.latencyMs} ms` : '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">ML Classifier</span>
                      <span className="font-mono text-foreground">
                        {health.modelName} · {health.modelVersion}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Model F1-Score</span>
                      <span className="font-mono font-semibold tabular-nums text-success">
                        {health.f1Score !== null ? `${(health.f1Score * 100).toFixed(2)}%` : 'Loaded'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">LangGraph Workers</span>
                      <span className="font-mono text-primary">{health.agentsActive} / 7 Ready</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* 1. Support / Tour Lifebuoy */}
            <button
              type="button"
              onClick={() => navigate('/reports')}
              className="group grid h-10 w-10 place-items-center rounded-xl border border-zinc-800/80 bg-[#0d0d10] text-amber-400 transition-colors hover:border-amber-500/40 hover:bg-zinc-900 hover:text-amber-300"
              aria-label="Reports & Documentation"
              title="Reports & Documentation"
            >
              <LifeBuoy className="h-[18px] w-[18px] transition-colors group-hover:text-white" strokeWidth={1.75} />
            </button>

            {/* 2. Theme Switcher */}
            <div ref={themeRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setThemeOpen((p) => !p)
                  setNotifOpen(false)
                  setProfileOpen(false)
                }}
                className="group grid h-10 w-10 place-items-center rounded-xl border border-zinc-800/80 bg-[#0d0d10] text-amber-400 transition-colors hover:border-amber-500/40 hover:bg-zinc-900 hover:text-amber-300"
                aria-label="Switch theme"
                title="Switch SOC Theme"
              >
                <Palette className="h-[18px] w-[18px] transition-colors group-hover:text-white" strokeWidth={1.75} />
              </button>
              {themeOpen && (
                <div className="absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-xl border border-white/10 bg-[#111114] p-1.5 shadow-2xl backdrop-blur-xl">
                  <div className="px-2.5 py-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    SOC Theme
                  </div>
                  {(
                    [
                      { id: 'slate', label: 'Dark Slate (Default)', dot: 'bg-sky-400' },
                      { id: 'midnight', label: 'Midnight Cyber', dot: 'bg-indigo-400' },
                      { id: 'emerald', label: 'Matrix Ops', dot: 'bg-emerald-400' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setThemeMode(t.id)
                        localStorage.setItem('neuroshield_theme', t.id)
                        document.documentElement.dataset.theme = t.id
                        setThemeOpen(false)
                      }}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                        themeMode === t.id
                          ? 'bg-sky-500/15 font-medium text-white'
                          : 'text-slate-300 hover:bg-white/[0.05]',
                      )}
                    >
                      <span className={cn('h-2 w-2 rounded-full', t.dot)} />
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 3. Modernized Notification Dropdown */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((p) => !p)
                  setProfileOpen(false)
                  setThemeOpen(false)
                }}
                className="group relative grid h-10 w-10 place-items-center rounded-xl border border-zinc-800/80 bg-[#0d0d10] text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
                aria-label="Notifications"
              >
                <Bell className="h-[18px] w-[18px] text-amber-400 transition-colors group-hover:text-amber-300" strokeWidth={1.75} />
                {alerts.length > 0 && !notifRead && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold tabular-nums text-white ring-2 ring-[#050505]">
                    {alerts.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-white/10 bg-[#111114] shadow-2xl backdrop-blur-xl">
                  <div className="flex items-center justify-between border-b border-white/10 bg-[#0A0A0C]/80 px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-white">Threat Alerts</span>
                      <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-rose-400">
                        {alerts.length}
                      </span>
                    </div>
                    {alerts.length > 0 && (
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setNotifRead(true)}
                          className="text-[11px] font-medium text-sky-400 transition-colors hover:text-sky-300"
                        >
                          Mark all read
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAlerts([])
                            setNotifRead(true)
                          }}
                          className="text-[11px] font-medium text-rose-400 transition-colors hover:text-rose-300"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="max-h-72 divide-y divide-white/[0.06] overflow-y-auto">
                    {alerts.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        All clear — no recent threat alerts.
                      </div>
                    ) : (
                      alerts.map((a) => {
                        const isCrit = (a.severity || '').toLowerCase() === 'critical'
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false)
                              navigate(`/investigation/${a.id}`)
                            }}
                            className="flex w-full items-start gap-3 px-4 py-3 text-left text-xs transition-colors hover:bg-white/[0.04]"
                          >
                            <span
                              className={cn(
                                'mt-1 h-2 w-2 shrink-0 rounded-full',
                                isCrit ? 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.7)]' : 'bg-amber-400',
                              )}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-semibold text-slate-100">
                                  {a.threat_category}
                                </span>
                                <span
                                  className={cn(
                                    'rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em]',
                                    isCrit ? 'bg-rose-500/15 text-rose-400' : 'bg-amber-500/15 text-amber-400',
                                  )}
                                >
                                  {a.severity}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-slate-400">
                                Source {a.source_ip}
                              </div>
                            </div>
                          </button>
                        )
                      })
                    )}
                  </div>
                  <div className="border-t border-white/10 bg-[#0A0A0C]/60 p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false)
                        navigate('/threats')
                      }}
                      className="w-full rounded-lg py-1.5 text-center text-xs font-medium text-sky-400 transition-colors hover:bg-white/[0.04] hover:text-sky-300"
                    >
                      View all threats &rarr;
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Help ? */}
            <button
              type="button"
              onClick={() => navigate('/explainable')}
              className="group grid h-10 w-10 place-items-center rounded-xl border border-zinc-800/80 bg-[#0d0d10] text-amber-400 transition-colors hover:border-amber-500/40 hover:bg-zinc-900 hover:text-amber-300"
              aria-label="Explainable AI Help"
              title="Explainable AI & Help"
            >
              <HelpCircle className="h-[18px] w-[18px] transition-colors group-hover:text-white" strokeWidth={1.75} />
            </button>

            {/* 5. Settings Gear */}
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="group grid h-10 w-10 place-items-center rounded-xl border border-zinc-800/80 bg-[#0d0d10] text-amber-400 transition-colors hover:border-amber-500/40 hover:bg-zinc-900 hover:text-amber-300"
              aria-label="Settings"
              title="System Settings"
            >
              <Settings className="h-[18px] w-[18px] transition-colors group-hover:text-white" strokeWidth={1.75} />
            </button>

            {/* User Profile Dropdown Pill (Far Right) */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((p) => !p)
                  setNotifOpen(false)
                  setThemeOpen(false)
                }}
                className="flex h-10 items-center gap-2.5 rounded-xl border border-zinc-800/80 bg-[#0d0d10] px-2.5 text-left transition-colors hover:border-zinc-700 hover:bg-zinc-900"
              >
                <div className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-lg border border-amber-500/20 bg-amber-500/10">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
                  ) : (
                    <Hexagon className="h-4 w-4 text-amber-400" strokeWidth={1.75} />
                  )}
                </div>
                <div className="hidden min-w-0 sm:block">
                  <div className="max-w-[140px] truncate text-xs font-semibold leading-tight text-zinc-100">
                    {displayName}
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium uppercase leading-tight tracking-wider text-zinc-500">
                    {user.role || 'USER'}
                  </div>
                </div>
                <ChevronDown className="hidden h-3.5 w-3.5 text-zinc-400 sm:block" />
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
                    {(user.role || '').toLowerCase() === 'admin' && (
                      <button
                        type="button"
                        onClick={() => {
                          navigate('/users')
                          setProfileOpen(false)
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-violet-300 transition-colors hover:bg-violet-500/10"
                      >
                        <Shield className="h-4 w-4 text-violet-400" />
                        <span>Admin Panel</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        navigate('/profile?tab=api-keys')
                        setProfileOpen(false)
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.04]"
                    >
                      <KeyRound className="h-4 w-4 text-slate-400" />
                      <span>API Keys</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigate('/profile?tab=security')
                        setProfileOpen(false)
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.04]"
                    >
                      <ShieldAlert className="h-4 w-4 text-slate-400" />
                      <span>Security &amp; Audit Logs</span>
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

        <main ref={mainRef} className="relative flex-1 overflow-y-auto bg-[#09090B] p-6">
          <div className="mx-auto w-full max-w-[1600px]">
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
                <Route path="/vault" element={<VaultPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  )
}
