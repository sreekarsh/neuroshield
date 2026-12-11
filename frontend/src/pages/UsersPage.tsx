import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, ShieldCheck, Users } from 'lucide-react'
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

export default function UsersPage() {
  const [users, setUsers] = useState<DbUser[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}') as { role?: string }
    } catch {
      return {}
    }
  })()
  const isAdmin = (currentUser.role || '').toLowerCase() === 'admin'

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [u, logs] = await Promise.all([
        apiFetch<DbUser[]>('/api/users'),
        apiFetch<AuditEntry[]>('/api/audit-logs?limit=20'),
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
    loadData()
  }, [loadData])

  const toggleRole = async (u: DbUser) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin'
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole, status: u.status }),
      })
      loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role update requires admin privileges')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Audit Trail"
        subtitle="Role-based access control (Admin / User) and security audit log history"
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-critical/30 bg-critical/10 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-critical" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-semibold text-foreground">Registered Accounts</h2>
          </div>
          <span className="font-mono text-xs text-muted-foreground">{users.length} account(s)</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-sidebar text-[11px] uppercase text-muted-foreground">
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Login</th>
                {isAdmin && <th className="px-4 py-3 text-right">Admin Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Loading users…
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-background/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar name={u.name} email={u.email} avatarUrl={u.avatar_url} size="sm" />
                        <div>
                          <div className="font-semibold text-foreground">{u.name}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase',
                          u.role === 'admin'
                            ? 'border-secondary/30 bg-secondary/10 text-secondary'
                            : 'border-primary/30 bg-primary/10 text-primary',
                        )}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-success">{u.status}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : '—'}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleRole(u)}
                          className="rounded-lg border border-border bg-sidebar px-2.5 py-1 text-xs text-primary hover:border-primary/40"
                        >
                          Make {u.role === 'admin' ? 'user' : 'admin'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Log */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <ShieldCheck className="h-4 w-4 text-success" />
          <h2 className="font-display text-base font-semibold text-foreground">Security Audit Logs</h2>
        </div>
        <div className="divide-y divide-border">
          {auditLogs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
              <div>
                <span className="font-mono font-semibold text-primary">{log.action}</span>{' '}
                <span className="text-muted-foreground">by {log.actor_email}</span>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                {new Date(log.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
