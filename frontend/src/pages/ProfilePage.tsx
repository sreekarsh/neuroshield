import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Key,
  Lock,
  Mail,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import UserAvatar from '@/components/ui/UserAvatar'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

type TabId = 'overview' | 'api-keys' | 'security'

interface UserProfile {
  id: string
  email: string
  name: string
  avatar_url?: string | null
  role: string
  status: string
  last_login_at?: string | null
  created_at: string
}

const AVATAR_PRESETS: Array<{ label: string; url: string }> = [
  {
    label: 'Cyber Analyst',
    url: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#0C111D"/><circle cx="40" cy="30" r="14" fill="#38BDF8" fill-opacity="0.22" stroke="#38BDF8" stroke-width="2"/><path d="M18 68c2-13 11-20 22-20s20 7 22 20" fill="#38BDF8" fill-opacity="0.16" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"/></svg>'),
  },
  {
    label: 'SOC Lead',
    url: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#0C111D"/><path d="M40 12L18 22v17c0 14 9 24 22 29 13-5 22-15 22-29V22L40 12z" fill="#818CF8" fill-opacity="0.18" stroke="#818CF8" stroke-width="2.2" stroke-linejoin="round"/><circle cx="40" cy="36" r="6" fill="#38BDF8"/></svg>'),
  },
  {
    label: 'Threat Hunter',
    url: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#0C111D"/><circle cx="40" cy="40" r="22" fill="none" stroke="#10B981" stroke-width="2" stroke-dasharray="6 4"/><circle cx="40" cy="40" r="9" fill="#10B981" fill-opacity="0.25" stroke="#10B981" stroke-width="2"/><path d="M40 12v10M40 58v10M12 40h10M58 40h10" stroke="#10B981" stroke-width="2" stroke-linecap="round"/></svg>'),
  },
  {
    label: 'Incident Commander',
    url: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#0C111D"/><polygon points="40,12 65,26 65,54 40,68 15,54 15,26" fill="#F59E0B" fill-opacity="0.14" stroke="#F59E0B" stroke-width="2"/><circle cx="40" cy="40" r="7" fill="#F59E0B"/></svg>'),
  },
]

function resizeImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const size = 160
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Canvas not supported'))
          return
        }
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      img.onerror = () => reject(new Error('Invalid image file'))
      img.src = String(reader.result)
    }
    reader.onerror = () => reject(new Error('Failed to read image'))
    reader.readAsDataURL(file)
  })
}

interface ApiKeyItem {
  id: string
  label: string
  masked: string
  created_at: string
  last_used_at?: string | null
}

interface AuditItem {
  id: string
  actor_email: string
  action: string
  resource_type: string
  created_at: string
}

export default function ProfilePage() {
  const [searchParams] = useSearchParams()
  const initialTab = searchParams.get('tab')
  const [tab, setTab] = useState<TabId>(
    initialTab === 'api-keys' || initialTab === 'security' ? initialTab : 'overview',
  )

  useEffect(() => {
    const t = searchParams.get('tab')
    if (t === 'api-keys' || t === 'security' || t === 'overview') {
      setTab(t)
    }
  }, [searchParams])
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([])
  const [activeIncidents, setActiveIncidents] = useState<number>(0)
  const [dbBackend, setDbBackend] = useState<string>('Connected')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [copiedId, setCopiedId] = useState(false)

  // Profile edit
  const [nameInput, setNameInput] = useState('')
  const [avatarInput, setAvatarInput] = useState<string | null>(null)
  const [savingName, setSavingName] = useState(false)

  // API key creation
  const [keyLabel, setKeyLabel] = useState('')
  const [creatingKey, setCreatingKey] = useState(false)
  const [revealedKey, setRevealedKey] = useState<string | null>(null)

  // Password change
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' })
  const [savingPw, setSavingPw] = useState(false)

  const loadProfile = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [me, keys, dash, logs, health] = await Promise.all([
        apiFetch<UserProfile>('/api/auth/me'),
        apiFetch<ApiKeyItem[]>('/api/profile/api-keys'),
        apiFetch<{ active_incidents?: number }>('/api/dashboard').catch(() => ({ active_incidents: 0 })),
        apiFetch<AuditItem[]>('/api/audit-logs?limit=15').catch(() => []),
        apiFetch<{ database_backend?: string }>('/api/health').catch(() => ({ database_backend: 'Database' })),
      ])
      setProfile(me)
      setNameInput(me.name || '')
      setAvatarInput(me.avatar_url || null)
      setApiKeys(Array.isArray(keys) ? keys : [])
      setActiveIncidents(dash.active_incidents ?? 0)
      setAuditLogs(Array.isArray(logs) ? logs : [])
      setDbBackend(health.database_backend || 'Database')

      localStorage.setItem(
        'user',
        JSON.stringify({
          id: me.id,
          email: me.email,
          name: me.name,
          avatar_url: me.avatar_url || null,
          role: me.role,
        }),
      )
      const avatarKey = `neuroshield_avatar:${me.email.toLowerCase()}`
      if (me.avatar_url) {
        localStorage.setItem(avatarKey, me.avatar_url)
      } else {
        localStorage.removeItem(avatarKey)
      }
      window.dispatchEvent(new Event('neuroshield:user-updated'))
      window.dispatchEvent(new Event('neuroshield-profile-updated'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile from database')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  const saveProfile = async (nextName: string, nextAvatar: string | null) => {
    setSavingName(true)
    setError('')
    setNotice('')
    try {
      const updated = await apiFetch<UserProfile>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: nextName, avatar_url: nextAvatar }),
      })
      setProfile(updated)
      setAvatarInput(updated.avatar_url || null)
      localStorage.setItem(
        'user',
        JSON.stringify({
          id: updated.id,
          email: updated.email,
          name: updated.name,
          avatar_url: updated.avatar_url || null,
          role: updated.role,
        }),
      )
      const avatarKey = `neuroshield_avatar:${updated.email.toLowerCase()}`
      if (updated.avatar_url) {
        localStorage.setItem(avatarKey, updated.avatar_url)
      } else {
        localStorage.removeItem(avatarKey)
      }
      window.dispatchEvent(new Event('neuroshield:user-updated'))
      window.dispatchEvent(new Event('neuroshield-profile-updated'))
      setNotice('Profile photo & details saved to database.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile')
    } finally {
      setSavingName(false)
    }
  }

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nameInput.trim()) return
    await saveProfile(nameInput.trim(), avatarInput)
  }

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const resized = await resizeImageFile(file)
      setAvatarInput(resized)
      await saveProfile(nameInput.trim() || profile?.name || 'SOC Analyst', resized)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image')
    }
  }

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!keyLabel.trim()) return
    setCreatingKey(true)
    setError('')
    setNotice('')
    try {
      const res = await apiFetch<{ secret_key: string; label: string }>('/api/profile/api-keys', {
        method: 'POST',
        body: JSON.stringify({ label: keyLabel.trim() }),
      })
      setRevealedKey(res.secret_key)
      setKeyLabel('')
      setNotice(`API key "${res.label}" created. Copy the secret now — it will not be shown again.`)
      await loadProfile()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create API key')
    } finally {
      setCreatingKey(false)
    }
  }

  const handleRevokeKey = async (id: string) => {
    setError('')
    setNotice('')
    try {
      await apiFetch(`/api/profile/api-keys/${id}`, { method: 'DELETE' })
      setNotice('API key revoked.')
      await loadProfile()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke API key')
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setNotice('')
    if (pwForm.next.length < 8) {
      setError('New password must be at least 8 characters.')
      return
    }
    if (pwForm.next !== pwForm.confirm) {
      setError('New passwords do not match.')
      return
    }
    setSavingPw(true)
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: pwForm.current,
          new_password: pwForm.next,
        }),
      })
      setPwForm({ current: '', next: '', confirm: '' })
      setNotice('Password updated successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change password')
    } finally {
      setSavingPw(false)
    }
  }

  const copyUserId = () => {
    if (!profile?.id) return
    navigator.clipboard.writeText(profile.id)
    setCopiedId(true)
    setTimeout(() => setCopiedId(false), 1800)
  }

  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : '—'
  const parseUtcDate = (ts?: string | null) => {
    if (!ts) return null
    const normalized = ts.endsWith('Z') || ts.includes('+') ? ts : `${ts}Z`
    return new Date(normalized)
  }

  const lastLogin = parseUtcDate(profile?.last_login_at)?.toLocaleString() || 'Current session'
  const isAdmin = (profile?.role || '').toLowerCase() === 'admin'

  const permissions = [
    { label: 'ML Threat Detection & CSV Analysis', granted: true },
    { label: 'On-Demand SHAP Explainability', granted: true },
    { label: '7-Agent LangGraph Investigation', granted: true },
    { label: 'Approve & Simulate Defensive Responses', granted: true },
    { label: 'Admin Role & User Management', granted: isAdmin },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Account & Security Profile"
        subtitle="Manage your analyst identity, database-backed API credentials, and session security"
      />

      {error && (
        <div className="flex items-center gap-2.5 rounded-lg border border-critical/30 bg-critical/10 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-critical" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2.5 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span>{notice}</span>
        </div>
      )}

      {/* Executive Identity Header Card */}
      <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111113]">
        <div className="relative border-b border-border bg-sidebar px-6 py-6">
          <div className="bg-cyber-grid pointer-events-none absolute inset-0 opacity-35" />
          <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <label className="group relative cursor-pointer" title="Upload profile photo">
                <UserAvatar
                  name={profile?.name}
                  email={profile?.email}
                  avatarUrl={avatarInput ?? profile?.avatar_url}
                  size="lg"
                  online
                />
                <span className="absolute inset-0 grid place-items-center rounded-xl bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
                  <Camera className="h-5 w-5 text-white" />
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleAvatarFile}
                />
              </label>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-xl font-bold text-foreground">
                    {profile?.name || 'Loading…'}
                  </h2>
                  <span
                    className={cn(
                      'rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase',
                      isAdmin
                        ? 'border-secondary/40 bg-secondary/15 text-secondary'
                        : 'border-primary/30 bg-primary/15 text-primary',
                    )}
                  >
                    ROLE: {profile?.role || 'user'}
                  </span>
                  <span className="rounded border border-success/30 bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
                    {profile?.status || 'Active'}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {profile?.email || '—'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    Joined {memberSince}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-success">
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    {dbBackend} Connected
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={copyUserId}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs text-slate-200 transition-colors hover:border-primary/40 hover:text-foreground"
              >
                {copiedId ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedId ? 'Copied ID' : `ID: ${profile?.id ? profile.id.slice(0, 8) : '—'}`}
              </button>
            </div>
          </div>
        </div>

        {/* Compact Telemetry Bar */}
        <div className="grid grid-cols-2 gap-3 px-6 py-4 sm:grid-cols-4">
          <div>
            <div className="text-[11px] text-muted-foreground">Active Incidents</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-foreground">{activeIncidents}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Personal API Keys</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-foreground">{apiKeys.length}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Audit Events</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-foreground">{auditLogs.length}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Last Sign-In</div>
            <div className="mt-0.5 truncate text-xs font-medium text-foreground">{lastLogin}</div>
          </div>
        </div>
      </div>

      {/* Main Tabbed Workspace */}
      <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111113]">
        <div className="flex border-b border-border bg-sidebar px-3">
          {[
            { id: 'overview' as const, label: 'Account Details', icon: UserIcon },
            { id: 'api-keys' as const, label: 'API Keys', icon: Key },
            { id: 'security' as const, label: 'Security & Activity', icon: Lock },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition-colors',
                tab === item.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <item.icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="p-6">
          {loading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">Loading account profile…</div>
          ) : tab === 'overview' ? (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left: Edit Form */}
              <form
                onSubmit={handleSaveName}
                className="flex flex-col justify-between space-y-5 rounded-lg border border-white/[0.08] bg-[#0C0C0E] p-5 lg:col-span-6"
              >
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Identity Settings</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Changes are persisted to the database and synced across your session.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="block text-xs font-medium text-slate-300">Profile Photo / Avatar</span>
                      {avatarInput && (
                        <button
                          type="button"
                          onClick={() => saveProfile(nameInput.trim() || profile?.name || 'SOC Analyst', null)}
                          className="text-[11px] text-critical hover:underline"
                        >
                          Remove photo
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40">
                        <Camera className="h-3.5 w-3.5 text-primary" />
                        Upload Photo
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={handleAvatarFile}
                        />
                      </label>
                      <div className="flex items-center gap-1.5">
                        {AVATAR_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            title={preset.label}
                            onClick={() => saveProfile(nameInput.trim() || profile?.name || 'SOC Analyst', preset.url)}
                            className={cn(
                              'h-8 w-8 overflow-hidden rounded-lg border transition-all',
                              avatarInput === preset.url
                                ? 'border-primary ring-2 ring-primary/30'
                                : 'border-border hover:border-slate-500',
                            )}
                          >
                            <img src={preset.url} alt={preset.label} className="h-full w-full object-cover" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="profile-name" className="block text-xs font-medium text-slate-300">
                      Display Name
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      required
                      minLength={2}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-300">Email Address</label>
                    <input
                      type="email"
                      value={profile?.email || ''}
                      disabled
                      className="w-full cursor-not-allowed rounded-lg border border-border bg-card px-3 py-2 text-sm text-muted-foreground"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-300">Full Account ID</label>
                    <div className="rounded-lg border border-border bg-card px-3 py-2 font-mono text-xs text-slate-400">
                      {profile?.id}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end border-t border-border pt-4">
                  <button
                    type="submit"
                    disabled={
                      savingName ||
                      (nameInput.trim() === (profile?.name || '') &&
                        (avatarInput ?? null) === (profile?.avatar_url ?? null))
                    }
                    className="rounded-md bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {savingName ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>

              {/* Right: Role Permissions & Recent Activity */}
              <div className="space-y-5 lg:col-span-6">
                <div className="rounded-lg border border-white/[0.08] bg-[#0C0C0E] p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                      <h3 className="text-sm font-semibold text-foreground">Role &amp; Access Scope</h3>
                    </div>
                    <span className="font-mono text-[11px] uppercase text-primary">{profile?.role}</span>
                  </div>
                  <div className="mt-3 space-y-2">
                    {permissions.map((perm) => (
                      <div key={perm.label} className="flex items-center justify-between text-xs">
                        <span className={perm.granted ? 'text-slate-200' : 'text-slate-500'}>{perm.label}</span>
                        <span
                          className={cn(
                            'rounded px-2 py-0.5 font-mono text-[10px] font-semibold',
                            perm.granted ? 'bg-success/10 text-success' : 'bg-muted text-slate-500',
                          )}
                        >
                          {perm.granted ? 'GRANTED' : 'ADMIN ONLY'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-white/[0.08] bg-[#0C0C0E] p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 text-secondary" />
                      <h3 className="text-sm font-semibold text-foreground">Recent Account Activity</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('security')}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="mt-3 divide-y divide-border">
                    {auditLogs.slice(0, 4).map((log) => (
                      <div key={log.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                        <span className="font-mono text-slate-200">{log.action}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {parseUtcDate(log.created_at)?.toLocaleTimeString() ?? ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : tab === 'api-keys' ? (
            <div className="space-y-5">
              <form
                onSubmit={handleCreateKey}
                className="flex flex-wrap items-end gap-3 rounded-lg border border-white/[0.08] bg-[#0C0C0E] p-4"
              >
                <div className="min-w-[220px] flex-1 space-y-1.5">
                  <label htmlFor="key-label" className="block text-xs font-medium text-slate-300">
                    New API Key Label
                  </label>
                  <input
                    id="key-label"
                    type="text"
                    value={keyLabel}
                    onChange={(e) => setKeyLabel(e.target.value)}
                    placeholder="e.g. SIEM Telemetry Ingest"
                    required
                    minLength={2}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingKey}
                  className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white hover:bg-primary/90 disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {creatingKey ? 'Generating…' : 'Generate Key'}
                </button>
              </form>

              {revealedKey && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-xs">
                  <div className="font-mono text-foreground">{revealedKey}</div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(revealedKey)
                      setNotice('Copied API key to clipboard.')
                      setRevealedKey(null)
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 text-primary"
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </button>
                </div>
              )}

              <div className="divide-y divide-border rounded-lg border border-white/[0.08] bg-[#0C0C0E]">
                {apiKeys.length === 0 ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    No API keys generated for this account yet.
                  </div>
                ) : (
                  apiKeys.map((k) => (
                    <div key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                      <div>
                        <div className="font-semibold text-foreground">{k.label}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          {k.masked} · Created {new Date(k.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRevokeKey(k.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-critical/30 bg-critical/10 px-2.5 py-1.5 text-critical hover:bg-critical/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleChangePassword}
                className="space-y-4 rounded-lg border border-white/[0.08] bg-[#0C0C0E] p-5 lg:col-span-5"
              >
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Update Password</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Requires your current password to re-hash and rotate credentials.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-300">Current Password</label>
                  <input
                    type="password"
                    value={pwForm.current}
                    onChange={(e) => setPwForm((p) => ({ ...p, current: e.target.value }))}
                    required
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-300">New Password (8+ characters)</label>
                  <input
                    type="password"
                    value={pwForm.next}
                    onChange={(e) => setPwForm((p) => ({ ...p, next: e.target.value }))}
                    required
                    minLength={8}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-300">Confirm New Password</label>
                  <input
                    type="password"
                    value={pwForm.confirm}
                    onChange={(e) => setPwForm((p) => ({ ...p, confirm: e.target.value }))}
                    required
                    minLength={8}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingPw}
                  className="rounded-md bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white hover:bg-primary/90 disabled:opacity-60"
                >
                  {savingPw ? 'Updating…' : 'Update Password'}
                </button>
              </form>

              <div className="rounded-lg border border-white/[0.08] bg-[#0C0C0E] p-5 lg:col-span-7">
                <h3 className="text-sm font-semibold text-foreground">Security Audit Log</h3>
                <div className="mt-3 divide-y divide-border">
                  {auditLogs.length === 0 ? (
                    <div className="py-6 text-center text-xs text-muted-foreground">No audit entries yet.</div>
                  ) : (
                    auditLogs.map((log) => (
                      <div key={log.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                        <div>
                          <span className="font-mono font-medium text-primary">{log.action}</span>{' '}
                          <span className="text-muted-foreground">({log.actor_email})</span>
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {parseUtcDate(log.created_at)?.toLocaleString() || log.created_at}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
