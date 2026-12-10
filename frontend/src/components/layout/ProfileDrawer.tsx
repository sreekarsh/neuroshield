import { useEffect, useRef, useState } from 'react'
import { cn, getInitials } from '@/lib/utils'

type TabId = 'profile' | 'api-keys' | 'security'

interface ApiKey {
  id: string
  label: string
  masked: string
  created: string
  lastUsed: string
}

interface Session {
  id: string
  device: string
  detail: string
}

interface ProfileDrawerProps {
  open: boolean
  onClose: () => void
  displayName: string
  email: string
  role?: string
  onSaveName: (name: string) => void
  notify?: (message: string, err?: boolean) => void
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'profile', label: 'Profile' },
  { id: 'api-keys', label: 'API Keys' },
  { id: 'security', label: 'Security' },
]

const INITIAL_API_KEYS: ApiKey[] = [
  {
    id: 'key-production',
    label: 'Production ingest',
    masked: 'ns_live_••••••••8f2a',
    created: 'Nov 04, 2026',
    lastUsed: '12 min ago',
  },
  {
    id: 'key-cicd',
    label: 'CI/CD pipeline',
    masked: 'ns_live_••••••••1c9d',
    created: 'Oct 18, 2026',
    lastUsed: '2 days ago',
  },
]

const OTHER_SESSIONS: Session[] = [
  {
    id: 'session-macbook',
    device: 'Safari on macOS',
    detail: 'Bengaluru, IN · last active 2 h ago',
  },
]

const icons = {
  close: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
  lock: (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 018 0v4" />
    </svg>
  ),
  user: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-2a6 6 0 016-6h4a6 6 0 016 6v2" />
    </svg>
  ),
  bell: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 10-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
      <path d="M13.7 21a2 2 0 01-3.4 0" />
    </svg>
  ),
  mail: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="M22 7l-10 6L2 7" />
    </svg>
  ),
  key: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="7.5" cy="15.5" r="4.5" />
      <path d="M11 12l8-8M17 4h4v4" />
    </svg>
  ),
  shield: (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z" />
      <path d="M9 11.5l2 2 4-4.5" />
    </svg>
  ),
  monitor: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  ),
  phone: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </svg>
  ),
  copy: (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  ),
  warning: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  ),
  logout: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
      <path d="M16 17l5-5-5-5M21 12H9" />
    </svg>
  ),
}

const inputClass =
  'h-10 w-full rounded-lg border border-[#1f2937] bg-[#0b0f19] px-3 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 hover:border-[#2b3a50] focus:border-primary/50 focus:ring-2 focus:ring-primary/15'

const dateLabel = () =>
  new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })

function SectionHeader({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-[#1f2937] px-4 py-3">
      <span className="grid h-7 w-7 place-items-center rounded-md border border-[#1f2937] bg-[#111827] text-primary/90">
        {icon}
      </span>
      <h3 className="text-[10.5px] font-bold uppercase tracking-[1.1px] text-muted-foreground">{title}</h3>
    </div>
  )
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: () => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cn(
        'relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
        checked ? 'bg-success' : 'bg-[#1f2937]',
      )}
    >
      <span
        className={cn(
          'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.4)] transition-transform duration-200',
          checked ? 'translate-x-5' : 'translate-x-0',
        )}
      />
    </button>
  )
}

export default function ProfileDrawer({
  open,
  onClose,
  displayName,
  email,
  role = 'Admin',
  onSaveName,
  notify,
}: ProfileDrawerProps) {
  const [tab, setTab] = useState<TabId>('profile')
  const [draftName, setDraftName] = useState(displayName)
  const [criticalAlerts, setCriticalAlerts] = useState(true)
  const [weeklyDigest, setWeeklyDigest] = useState(false)
  const [apiKeys, setApiKeys] = useState<ApiKey[]>(INITIAL_API_KEYS)
  const [revealedKey, setRevealedKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [otherSessions, setOtherSessions] = useState<Session[]>(OTHER_SESSIONS)
  const copyTimer = useRef<number | null>(null)

  useEffect(() => {
    if (!open) return
    setTab('profile')
    setDraftName(displayName)
  }, [open, displayName])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
    },
    [],
  )

  if (!open) return null

  const initials = getInitials(displayName)

  const saveProfile = () => {
    const name = draftName.trim()
    if (!name) {
      notify?.('Display name cannot be empty', true)
      return
    }
    onSaveName(name)
    notify?.('Profile changes saved')
  }

  const revokeKey = (key: ApiKey) => {
    setApiKeys((prev) => prev.filter((item) => item.id !== key.id))
    notify?.(`Revoked ${key.label} API key`)
  }

  const generateKey = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    const raw = `ns_live_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
    const masked = `ns_live_${'•'.repeat(8)}${raw.slice(-4)}`
    setRevealedKey(raw)
    setCopied(false)
    setApiKeys((prev) => [
      {
        id: `key-${Date.now()}`,
        label: 'New API key',
        masked,
        created: dateLabel(),
        lastUsed: 'Never',
      },
      ...prev,
    ])
    notify?.('New API key generated — copy it now')
  }

  const copyKey = async () => {
    if (!revealedKey) return
    let copiedOk = false
    try {
      await navigator.clipboard.writeText(revealedKey)
      copiedOk = true
    } catch {
      try {
        const textarea = document.createElement('textarea')
        textarea.value = revealedKey
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        copiedOk = document.execCommand('copy')
        document.body.removeChild(textarea)
      } catch {
        copiedOk = false
      }
    }
    if (!copiedOk) {
      notify?.('Clipboard unavailable — select the key and copy manually', true)
      return
    }
    setCopied(true)
    notify?.('Raw API key copied to clipboard')
    if (copyTimer.current) window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopied(false), 2000)
  }

  const signOutOtherSessions = () => {
    if (!otherSessions.length) return
    const count = otherSessions.length
    setOtherSessions([])
    notify?.(`Signed out of ${count} other session${count > 1 ? 's' : ''}`)
  }

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Account settings"
        className="fixed inset-y-0 right-0 z-50 flex w-96 max-w-full animate-slide-in flex-col border-l border-[#1f2937] bg-[#111827] shadow-2xl"
      >
        <div className="relative shrink-0 border-b border-[#1f2937]">
          <div className="h-16 bg-[radial-gradient(140%_160%_at_8%_0%,rgba(99,102,241,0.32)_0%,rgba(34,211,238,0.10)_48%,transparent_78%)]" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account settings"
            className="absolute right-3.5 top-3.5 grid h-8 w-8 place-items-center rounded-lg text-slate-300/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {icons.close}
          </button>
          <div className="px-5 pb-4">
            <div className="-mt-7 flex items-end gap-3.5">
              <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-secondary/35 via-[#1b2540] to-primary/15 text-[15px] font-bold tracking-wide text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)] ring-4 ring-[#111827]">
                {initials}
                <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#111827] bg-success" />
              </span>
              <div className="min-w-0 pb-0.5">
                <div className="flex items-center gap-2">
                  <p className="truncate text-[15px] font-semibold tracking-[-0.1px] text-foreground">
                    {displayName}
                  </p>
                  <span className="shrink-0 rounded-full bg-secondary/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.5px] text-secondary ring-1 ring-inset ring-secondary/25">
                    {role}
                  </span>
                </div>
                <p className="mt-1 truncate text-[11.5px] text-muted-foreground">{email}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[10.5px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                Online
              </span>
              <span className="text-[#2b3a50]">•</span>
              <span>Member since Mar 2024</span>
            </div>
          </div>
        </div>

        <div className="shrink-0 px-5 py-3">
          <div
            role="tablist"
            aria-label="Account settings sections"
            className="grid grid-cols-3 gap-1 rounded-lg border border-[#1f2937] bg-[#0b0f19] p-1"
          >
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={cn(
                  'rounded-md px-2 py-1.5 text-[11.5px] font-semibold tracking-[0.1px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  tab === item.id
                    ? 'bg-secondary/15 text-white shadow-[inset_0_0_0_1px_rgba(99,102,241,0.35)]'
                    : 'text-muted-foreground hover:bg-white/[0.04] hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
          {tab === 'profile' && (
            <div role="tabpanel" aria-label="Profile" className="animate-fade-in space-y-4">
              <section className="overflow-hidden rounded-xl border border-[#1f2937] bg-[#0b0f19]/50">
                <SectionHeader icon={icons.user} title="Personal details" />
                <div className="space-y-4 p-4">
                  <label className="block">
                    <span className="mb-1.5 block text-[11.5px] font-medium text-slate-300">
                      Display name
                    </span>
                    <input
                      value={draftName}
                      onChange={(event) => setDraftName(event.target.value)}
                      className={inputClass}
                    />
                    <span className="mt-1.5 block text-[10.5px] text-muted-foreground">
                      Shown across alerts, reports and audit logs.
                    </span>
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-[11.5px] font-medium text-slate-300">
                      Email address
                    </span>
                    <div className="relative">
                      <input
                        value={email}
                        readOnly
                        className={cn(inputClass, 'cursor-not-allowed pr-9 text-muted-foreground')}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground/70">
                        {icons.lock}
                      </span>
                    </div>
                    <span className="mt-1.5 block text-[10.5px] text-muted-foreground">
                      Read-only. Managed by your identity provider.
                    </span>
                  </label>
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-[#1f2937] bg-[#111827]/60 px-3 py-2.5">
                    <div>
                      <p className="text-[12.5px] font-medium text-foreground">Workspace role</p>
                      <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                        Full access to detections, response and reports
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-secondary/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.5px] text-secondary">
                      {role}
                    </span>
                  </div>
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border border-[#1f2937] bg-[#0b0f19]/50">
                <SectionHeader icon={icons.bell} title="Notification preferences" />
                <div className="divide-y divide-[#1f2937]">
                  <div className="flex items-start justify-between gap-4 px-4 py-3.5">
                    <div className="flex gap-3">
                      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#1f2937] bg-[#111827] text-warning/90">
                        {icons.warning}
                      </span>
                      <div>
                        <p className="text-[12.5px] font-medium text-foreground">Critical Threat Alerts</p>
                        <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">
                          Immediate email and Slack alert for critical detections.
                        </p>
                      </div>
                    </div>
                    <Toggle
                      checked={criticalAlerts}
                      onChange={() => setCriticalAlerts((value) => !value)}
                      label="Critical Threat Alerts"
                    />
                  </div>
                  <div className="flex items-start justify-between gap-4 px-4 py-3.5">
                    <div className="flex gap-3">
                      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#1f2937] bg-[#111827] text-primary/80">
                        {icons.mail}
                      </span>
                      <div>
                        <p className="text-[12.5px] font-medium text-foreground">Weekly Security Digest</p>
                        <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">
                          Monday summary of threats, posture and resolved incidents.
                        </p>
                      </div>
                    </div>
                    <Toggle
                      checked={weeklyDigest}
                      onChange={() => setWeeklyDigest((value) => !value)}
                      label="Weekly Security Digest"
                    />
                  </div>
                </div>
              </section>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={saveProfile}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-[13px] font-semibold text-[#061019] transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  {icons.check}
                  Save Changes
                </button>
                <p className="text-center text-[10px] text-muted-foreground">
                  Changes apply immediately across your workspace.
                </p>
              </div>
            </div>
          )}

          {tab === 'api-keys' && (
            <div role="tabpanel" aria-label="API Keys" className="animate-fade-in space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold text-foreground">Active keys</p>
                  <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                    {apiKeys.length} key{apiKeys.length === 1 ? '' : 's'} · inherited admin scope
                  </p>
                </div>
                <button
                  type="button"
                  onClick={generateKey}
                  className="shrink-0 rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-[10.5px] font-semibold text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  + Generate New API Key
                </button>
              </div>

              {revealedKey && (
                <div className="rounded-xl border border-warning/25 bg-warning/[0.06] p-3.5">
                  <div className="flex items-start gap-2">
                    <span className="mt-px text-warning">{icons.warning}</span>
                    <div>
                      <p className="text-[11.5px] font-semibold text-warning">Save this key now</p>
                      <p className="mt-0.5 text-[10.5px] text-warning/70">
                        For security, it will not be shown again.
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-start gap-2">
                    <code className="min-w-0 flex-1 break-all rounded-lg border border-[#1f2937] bg-[#0b0f19] px-3 py-2 font-mono text-[11px] leading-relaxed text-foreground">
                      {revealedKey}
                    </code>
                    <button
                      type="button"
                      onClick={copyKey}
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[10.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                        copied
                          ? 'border-success/30 bg-success/10 text-success'
                          : 'border-[#1f2937] bg-[#111827] text-foreground hover:border-primary/40 hover:text-primary',
                      )}
                    >
                      {copied ? icons.check : icons.copy}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {apiKeys.length ? (
                  apiKeys.map((key) => (
                    <div
                      key={key.id}
                      className="rounded-xl border border-[#1f2937] bg-[#0b0f19]/50 p-3.5 transition-colors hover:border-[#2b3a50]"
                    >
                      <div className="flex items-start gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#1f2937] bg-[#111827] text-primary/80">
                          {icons.key}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-[12.5px] font-semibold text-foreground">
                                {key.label}
                              </p>
                              <code className="mt-1 block truncate font-mono text-[10.5px] text-muted-foreground">
                                {key.masked}
                              </code>
                            </div>
                            <button
                              type="button"
                              onClick={() => revokeKey(key)}
                              className="shrink-0 rounded-md border border-transparent px-2 py-1 text-[10.5px] font-semibold text-destructive/90 transition-colors hover:border-destructive/25 hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/30"
                            >
                              Revoke
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
                            <span>Created {key.created}</span>
                            <span className="inline-flex items-center gap-1">
                              <span
                                className={cn(
                                  'h-1 w-1 rounded-full',
                                  key.lastUsed === 'Never' ? 'bg-muted-foreground/60' : 'bg-success',
                                )}
                              />
                              {key.lastUsed === 'Never' ? 'Never used' : `Last used ${key.lastUsed}`}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-dashed border-[#1f2937] px-4 py-7 text-center">
                    <p className="text-[11.5px] font-medium text-foreground">No active API keys</p>
                    <p className="mt-1 text-[10.5px] text-muted-foreground">
                      Generate a key to authenticate collectors.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div role="tabpanel" aria-label="Security" className="animate-fade-in space-y-4">
              <section className="overflow-hidden rounded-xl border border-[#1f2937] bg-[#0b0f19]/50">
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-success/20 bg-success/10 text-success">
                      {icons.shield}
                    </span>
                    <div>
                      <p className="text-[12.5px] font-semibold text-foreground">
                        Two-factor authentication
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                        Authenticator app · verified Nov 02, 2026
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-success/10 px-2.5 py-1 text-[10px] font-semibold text-success ring-1 ring-inset ring-success/20">
                    Active
                  </span>
                </div>
                <div className="grid grid-cols-2 divide-x divide-[#1f2937] border-t border-[#1f2937]">
                  <div className="px-4 py-2.5">
                    <p className="text-[9.5px] font-semibold uppercase tracking-[0.7px] text-muted-foreground">
                      Method
                    </p>
                    <p className="mt-1 text-[11.5px] text-foreground">Authenticator app</p>
                  </div>
                  <div className="px-4 py-2.5">
                    <p className="text-[9.5px] font-semibold uppercase tracking-[0.7px] text-muted-foreground">
                      Recovery
                    </p>
                    <p className="mt-1 text-[11.5px] text-foreground">Email backup enabled</p>
                  </div>
                </div>
              </section>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[10px] font-bold uppercase tracking-[1.1px] text-muted-foreground">
                    Active sessions
                  </h3>
                  <span className="rounded-full bg-[#1f2937] px-2 py-0.5 text-[9.5px] font-semibold text-slate-300">
                    {1 + otherSessions.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  <div className="rounded-xl border border-[#1f2937] bg-[#0b0f19]/50 p-3.5">
                    <div className="flex items-start gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#1f2937] bg-[#111827] text-primary/80">
                        {icons.monitor}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[12.5px] font-semibold text-foreground">Chrome on Windows</p>
                            <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                              Mumbai, IN · 144.21.58.9
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-success/10 px-2 py-0.5 text-[9.5px] font-semibold text-success">
                            This device
                          </span>
                        </div>
                        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[10px] font-medium text-success">
                          <span className="h-1 w-1 rounded-full bg-success" />
                          Active now
                        </p>
                      </div>
                    </div>
                  </div>
                  {otherSessions.map((session) => (
                    <div
                      key={session.id}
                      className="rounded-xl border border-[#1f2937] bg-[#0b0f19]/50 p-3.5"
                    >
                      <div className="flex items-start gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#1f2937] bg-[#111827] text-primary/80">
                          {icons.phone}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-[12.5px] font-semibold text-foreground">
                                {session.device}
                              </p>
                              <p className="mt-0.5 break-words text-[10.5px] leading-relaxed text-muted-foreground">
                                {session.detail}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-warning/10 px-2 py-0.5 text-[9.5px] font-semibold text-warning">
                              Idle
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {!otherSessions.length && (
                    <div className="rounded-xl border border-dashed border-[#1f2937] px-4 py-5 text-center">
                      <p className="text-[11px] font-medium text-foreground">No other active sessions</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        You are signed in only on this device.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={signOutOtherSessions}
                disabled={!otherSessions.length}
                className={cn(
                  'inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/30',
                  otherSessions.length
                    ? 'border-destructive/25 bg-destructive/[0.06] text-destructive hover:bg-destructive/10'
                    : 'cursor-not-allowed border-[#1f2937] text-muted-foreground/60',
                )}
              >
                {icons.logout}
                Sign Out Other Sessions
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
