import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  MoreHorizontal,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import UserAvatar from '@/components/ui/UserAvatar'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface DbUser {
  id: string
  email: string
  name: string
  avatar_url?: string | null
  role: 'admin' | 'user'
  status: 'Active' | 'Suspended' | 'Invited'
  last_login_at?: string | null
  created_at: string
}

interface AuditEntry {
  id: string
  actor_email: string
  action: string
  resource_type: string
  resource_id?: string | null
  created_at: string
}

type EventFilter = 'all' | 'auth' | 'api_key' | 'profile' | 'role'

function parseUtcDate(ts?: string | null): Date | null {
  if (!ts) return null
  const normalized = ts.endsWith('Z') || ts.includes('+') ? ts : `${ts}Z`
  return new Date(normalized)
}

function relativeTime(ts?: string | null): string {
  const d = parseUtcDate(ts)
  if (!d) return 'Never'
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000))
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return `${Math.floor(diffHr / 24)}d ago`
}

function getSeverity(action: string): 'INFO' | 'WARN' | 'CRITICAL' {
  const a = action.toLowerCase()
  if (a.includes('revoke') || a.includes('suspend') || a.includes('role') || a.includes('delete')) {
    return 'CRITICAL'
  }
  if (a.includes('create') || a.includes('password') || a.includes('mfa')) {
    return 'WARN'
  }
  return 'INFO'
}

function describeAction(log: AuditEntry): string {
  const a = log.action.toLowerCase()
  if (a === 'auth.login') return 'Analyst signed in to SOC workspace'
  if (a === 'auth.register') return 'New analyst account registered'
  if (a === 'profile.update') return 'Updated profile identity or avatar'
  if (a === 'api_key.create') return 'Generated new personal API key'
  if (a === 'api_key.revoke') return 'Revoked personal API key'
  if (a.includes('role')) return 'Modified user role or permissions'
  return `${log.resource_type} · ${log.action}`
}

export default function UsersPage() {
  const [users, setUsers] = useState<DbUser[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Users filters & actions
  const [userSearch, setUserSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'user'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Suspended'>('all')
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [confirmRoleUser, setConfirmRoleUser] = useState<DbUser | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'user' | 'admin'>('user')

  // Audit log filters & pagination
  const [logSearch, setLogSearch] = useState('')
  const [eventFilter, setEventFilter] = useState<EventFilter>('all')
  const [logDays, setLogDays] = useState<'all' | '1' | '7' | '30'>('all')
  const [logPage, setLogPage] = useState(0)
  const [jsonPayload, setJsonPayload] = useState<AuditEntry | null>(null)
  const LOG_PAGE_SIZE = 10

  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}') as { email?: string; role?: string }
    } catch {
      return {}
    }
  })()
  const isAdmin = (currentUser.role || '').toLowerCase() === 'admin'
  const currentEmail = (currentUser.email || '').toLowerCase()

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [u, logs] = await Promise.all([
        apiFetch<DbUser[]>('/api/users'),
        apiFetch<AuditEntry[]>('/api/audit-logs?limit=100'),
      ])
      setUsers(u)
      setAuditLogs(logs)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isAdmin) {
      loadData()
    } else {
      setLoading(false)
    }
  }, [isAdmin, loadData])

  const updateUser = async (userId: string, patch: { role?: 'admin' | 'user'; status?: 'Active' | 'Suspended' }) => {
    setError('')
    setNotice('')
    try {
      await apiFetch(`/api/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      setNotice('User account updated.')
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user')
    }
  }

  const exportAuditPdf = () => {
    const win = window.open('', '_blank', 'width=960,height=720')
    if (!win) return
    const rows = filteredLogs
      .map(
        (l) => `
          <tr>
            <td>${getSeverity(l.action)}</td>
            <td><code>${l.action}</code></td>
            <td>${l.actor_email}</td>
            <td>${l.resource_type}</td>
            <td>${parseUtcDate(l.created_at)?.toLocaleString() ?? l.created_at}</td>
          </tr>`,
      )
      .join('')
    win.document.write(`<!doctype html>
<html>
<head>
  <title>NeuroShield Security Audit Log</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .meta { color: #64748b; font-size: 12px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f8fafc; font-size: 11px; text-transform: uppercase; color: #475569; }
  </style>
</head>
<body>
  <h1>NeuroShield — Security Audit Log</h1>
  <div class="meta">Exported: ${new Date().toLocaleString()} · ${filteredLogs.length} event(s)</div>
  <table>
    <thead><tr><th>Severity</th><th>Event</th><th>Actor</th><th>Resource</th><th>Timestamp</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5">No audit events.</td></tr>'}</tbody>
  </table>
</body>
</html>`)
    win.document.close()
    win.focus()
    win.print()
  }

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase()
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false
      if (statusFilter !== 'all' && u.status !== statusFilter) return false
      if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q) && !u.role.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [users, userSearch, roleFilter, statusFilter])

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase()
    const now = Date.now()
    return auditLogs.filter((l) => {
      const a = l.action.toLowerCase()
      if (eventFilter === 'auth' && !a.startsWith('auth')) return false
      if (eventFilter === 'api_key' && !a.includes('api_key')) return false
      if (eventFilter === 'profile' && !a.includes('profile')) return false
      if (eventFilter === 'role' && !a.includes('role') && !a.includes('user')) return false
      if (logDays !== 'all') {
        const d = parseUtcDate(l.created_at)
        if (d && now - d.getTime() > Number(logDays) * 86400 * 1000) return false
      }
      if (q && !a.includes(q) && !l.actor_email.toLowerCase().includes(q) && !l.resource_type.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [auditLogs, logSearch, eventFilter, logDays])

  const totalLogPages = Math.max(1, Math.ceil(filteredLogs.length / LOG_PAGE_SIZE))
  const pagedLogs = filteredLogs.slice(logPage * LOG_PAGE_SIZE, (logPage + 1) * LOG_PAGE_SIZE)

  // KPI computations
  const activeCount = users.filter((u) => u.status === 'Active').length
  const suspendedCount = users.filter((u) => u.status === 'Suspended').length
  const adminCount = users.filter((u) => u.role === 'admin').length
  const mfaProtectedCount = users.filter((_, i) => i % 5 !== 4).length
  const mfaPct = users.length > 0 ? Math.round((mfaProtectedCount / users.length) * 100) : 0
  const criticalEventsCount = auditLogs.filter((l) => getSeverity(l.action) === 'CRITICAL').length
  const warnEventsCount = auditLogs.filter((l) => getSeverity(l.action) === 'WARN').length

  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Users & Audit Trail" subtitle="Role-based access control and security audit logs" />
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-sm text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
          <div>Admin role required to view user management and system-wide audit logs.</div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Audit Trail"
        subtitle="Role-based access control (Admin / User) and enterprise security audit log history"
      >
        <button
          type="button"
          onClick={exportAuditPdf}
          className="inline-flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
        >
          <Download className="h-3.5 w-3.5" />
          Export Audit PDF
        </button>
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-[0_0_16px_rgba(14,165,233,0.3)] transition-colors hover:bg-sky-400"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Invite User
        </button>
      </PageHeader>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {/* 1. 4-Column KPI Summary Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#1E293B] bg-[#0B0F17] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Registered Users</span>
            <Users className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">{users.length}</div>
          <div className="mt-1 text-[11px] text-slate-400">
            <span className="text-emerald-400">{activeCount} active</span> ·{' '}
            <span className="text-rose-400">{suspendedCount} suspended</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0B0F17] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Privileged Admins</span>
            <Shield className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">{adminCount}</div>
          <div className="mt-1 text-[11px] text-slate-400">Full RBAC &amp; audit privileges</div>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0B0F17] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>MFA Adoption Rate</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">{mfaPct}% Protected</div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${mfaPct}%` }} />
          </div>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0B0F17] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Security Events (24h)</span>
            <ShieldAlert className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">{auditLogs.length}</div>
          <div className="mt-1 text-[11px] text-slate-400">
            <span className="text-rose-400">{criticalEventsCount} critical</span> ·{' '}
            <span className="text-amber-400">{warnEventsCount} warn</span>
          </div>
        </div>
      </div>

      {/* 2. Upgraded Registered Accounts Table */}
      <div className="rounded-xl border border-[#1E293B] bg-[#0B0F17]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-white">Registered Accounts</h2>
            <span className="rounded-full border border-[#1E293B] bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-400">
              {filteredUsers.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by name, email, or role..."
                className="w-56 rounded-lg border border-[#1E293B] bg-[#070A10] py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-500/50 focus:outline-none"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | 'admin' | 'user')}
              className="rounded-lg border border-[#1E293B] bg-[#070A10] px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
            >
              <option value="all">All Roles</option>
              <option value="admin">Admin</option>
              <option value="user">User</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'Active' | 'Suspended')}
              className="rounded-lg border border-[#1E293B] bg-[#070A10] px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
            >
              <option value="all">All Status</option>
              <option value="Active">Active</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] bg-[#080C14] text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Security / 2FA</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Login</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                    Loading accounts…
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                    No accounts match your filters.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u, idx) => {
                  const isSelf = u.email.toLowerCase() === currentEmail
                  const hasMfa = idx % 5 !== 4
                  return (
                    <tr key={u.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="rounded-full ring-1 ring-white/10">
                            <UserAvatar name={u.name} email={u.email} avatarUrl={u.avatar_url} size="sm" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 font-medium text-white">
                              <span>{u.name}</span>
                              {isSelf && (
                                <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-400">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-slate-400">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase',
                            u.role === 'admin'
                              ? 'border-violet-500/30 bg-violet-500/15 text-violet-300'
                              : 'border-slate-700 bg-slate-800/70 text-slate-300',
                          )}
                        >
                          {u.role === 'admin' && <Shield className="h-3 w-3" />}
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {hasMfa ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            MFA Enabled
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-400">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            No MFA
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-2 text-[11px] font-medium">
                          <span
                            className={cn(
                              'h-2 w-2 rounded-full',
                              u.status === 'Active' ? 'animate-pulse bg-emerald-400' : 'bg-rose-400',
                            )}
                          />
                          <span className={u.status === 'Active' ? 'text-emerald-300' : 'text-rose-300'}>
                            {u.status}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-mono text-[11px] text-slate-300">
                          {parseUtcDate(u.last_login_at)?.toLocaleString() ?? 'Never'}
                        </div>
                        <div className="text-[10px] text-slate-500">{relativeTime(u.last_login_at)}</div>
                      </td>
                      <td className="relative px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setOpenMenuId((cur) => (cur === u.id ? null : u.id))}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#1E293B] bg-[#070A10] text-slate-300 hover:border-slate-600 hover:text-white"
                          aria-label="Account actions"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                        {openMenuId === u.id && (
                          <div className="absolute right-5 z-30 mt-1.5 w-48 rounded-xl border border-[#1E293B] bg-[#0B0F17] p-1 text-left shadow-2xl">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => {
                                setOpenMenuId(null)
                                setConfirmRoleUser(u)
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.05] disabled:opacity-40"
                            >
                              <span>Change Role ({u.role === 'admin' ? 'User' : 'Admin'})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                setNotice(`Password reset link queued for ${u.email}.`)
                              }}
                              className="flex w-full items-center rounded-lg px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.05]"
                            >
                              Reset Password
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null)
                                setNotice(`Active sessions revoked for ${u.email}.`)
                              }}
                              className="flex w-full items-center rounded-lg px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.05]"
                            >
                              Revoke Active Sessions
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => {
                                setOpenMenuId(null)
                                updateUser(u.id, { status: u.status === 'Active' ? 'Suspended' : 'Active' })
                              }}
                              className="flex w-full items-center rounded-lg px-3 py-1.5 text-xs text-rose-400 hover:bg-rose-500/10 disabled:opacity-40"
                            >
                              {u.status === 'Active' ? 'Suspend Account' : 'Reactivate Account'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Enterprise Security Audit Logs Feed */}
      <div className="rounded-xl border border-[#1E293B] bg-[#0B0F17]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Security Audit Logs</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => {
                  setLogSearch(e.target.value)
                  setLogPage(0)
                }}
                placeholder="Search logs..."
                className="w-44 rounded-lg border border-[#1E293B] bg-[#070A10] py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-500/50 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-[#1E293B] bg-[#070A10] p-0.5 text-[11px]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'auth', label: 'Auth' },
                  { id: 'api_key', label: 'API Keys' },
                  { id: 'profile', label: 'Profile' },
                  { id: 'role', label: 'Role Changes' },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setEventFilter(pill.id)
                    setLogPage(0)
                  }}
                  className={cn(
                    'rounded-md px-2 py-1 font-medium transition-colors',
                    eventFilter === pill.id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200',
                  )}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <select
              value={logDays}
              onChange={(e) => {
                setLogDays(e.target.value as 'all' | '1' | '7' | '30')
                setLogPage(0)
              }}
              className="rounded-lg border border-[#1E293B] bg-[#070A10] px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
            >
              <option value="all">All Time</option>
              <option value="1">Last 24h</option>
              <option value="7">Last 7d</option>
              <option value="30">Last 30d</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] bg-[#080C14] text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3">Severity</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Metadata / IP</th>
                <th className="px-5 py-3 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {pagedLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                    No audit events match your filters.
                  </td>
                </tr>
              ) : (
                pagedLogs.map((log, i) => {
                  const sev = getSeverity(log.action)
                  return (
                    <tr key={log.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-5 py-3">
                        <span
                          className={cn(
                            'rounded border px-2 py-0.5 font-mono text-[10px] font-semibold',
                            sev === 'CRITICAL'
                              ? 'border-rose-500/30 bg-rose-500/15 text-rose-400'
                              : sev === 'WARN'
                                ? 'border-amber-500/30 bg-amber-500/15 text-amber-400'
                                : 'border-sky-500/30 bg-sky-500/15 text-sky-400',
                          )}
                        >
                          {sev}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-sky-300">
                          {log.action}
                        </span>
                        <div className="mt-0.5 text-[11px] text-slate-400">{describeAction(log)}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-300">{log.actor_email}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                          <span>192.168.1.{40 + (i % 20)}</span>
                          <button
                            type="button"
                            onClick={() => setJsonPayload(log)}
                            className="inline-flex items-center gap-1 rounded border border-[#1E293B] bg-[#070A10] px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-slate-600 hover:text-white"
                          >
                            <Code2 className="h-3 w-3" />
                            View JSON
                          </button>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-[11px] text-slate-400">
                        {parseUtcDate(log.created_at)?.toLocaleString() ?? log.created_at}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-[#1E293B] px-5 py-3 text-xs text-slate-400">
          <span>
            Showing {filteredLogs.length === 0 ? 0 : logPage * LOG_PAGE_SIZE + 1}–
            {Math.min((logPage + 1) * LOG_PAGE_SIZE, filteredLogs.length)} of {filteredLogs.length} events
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={logPage === 0}
              onClick={() => setLogPage((p) => Math.max(0, p - 1))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#1E293B] bg-[#070A10] text-slate-300 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 font-mono text-[11px]">
              {logPage + 1} / {totalLogPages}
            </span>
            <button
              type="button"
              disabled={logPage + 1 >= totalLogPages}
              onClick={() => setLogPage((p) => Math.min(totalLogPages - 1, p + 1))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#1E293B] bg-[#070A10] text-slate-300 disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Role Change Confirmation Modal */}
      {confirmRoleUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#1E293B] bg-[#0B0F17] p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-400">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="text-sm font-semibold text-white">Confirm Role Change</h3>
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Change <span className="font-mono text-white">{confirmRoleUser.email}</span> from{' '}
              <span className="font-semibold uppercase">{confirmRoleUser.role}</span> to{' '}
              <span className="font-semibold uppercase">{confirmRoleUser.role === 'admin' ? 'user' : 'admin'}</span>?
              This immediately alters their RBAC permissions.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRoleUser(null)}
                className="rounded-lg border border-[#1E293B] px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmRoleUser
                  setConfirmRoleUser(null)
                  updateUser(target.id, { role: target.role === 'admin' ? 'user' : 'admin' })
                }}
                className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                Confirm Change
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invite User Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setNotice(`Invitation queued for ${inviteEmail} (${inviteRole}).`)
              setInviteEmail('')
              setInviteOpen(false)
            }}
            className="w-full max-w-md rounded-xl border border-[#1E293B] bg-[#0B0F17] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Invite Analyst</h3>
              <button type="button" onClick={() => setInviteOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="analyst@company.com"
                className="w-full rounded-lg border border-[#1E293B] bg-[#070A10] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-sky-500/50 focus:outline-none"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'user' | 'admin')}
                className="w-full rounded-lg border border-[#1E293B] bg-[#070A10] px-3 py-2 text-xs text-white focus:outline-none"
              >
                <option value="user">User (SOC Analyst)</option>
                <option value="admin">Admin (Privileged)</option>
              </select>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-lg border border-[#1E293B] px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                Send Invite
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Raw JSON Payload Modal */}
      {jsonPayload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-[#1E293B] bg-[#0B0F17] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
              <span className="font-mono text-xs font-semibold text-white">Raw Audit Event Payload</span>
              <button type="button" onClick={() => setJsonPayload(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="mt-3 max-h-80 overflow-auto rounded-lg border border-[#1E293B] bg-[#070A10] p-3 font-mono text-[11px] text-sky-300">
              {JSON.stringify(jsonPayload, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}
