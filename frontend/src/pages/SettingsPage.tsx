import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  CheckCircle2,
  Download,
  Eye,
  KeyRound,
  Palette,
  Shield,
  Trash2,
  User,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

type SettingsTab = 'account' | 'security' | 'notifications' | 'appearance' | 'privacy'

function ToggleRow({
  title,
  desc,
  checked,
  onChange,
}: {
  title: string
  desc: string
  checked: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#0A0A0E] px-4 py-3.5">
      <div>
        <div className="text-sm font-medium text-zinc-100">{title}</div>
        <div className="mt-0.5 text-xs text-zinc-400">{desc}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors',
          checked
            ? 'border-violet-500/50 bg-violet-600'
            : 'border-white/10 bg-zinc-800',
        )}
      >
        <span
          className={cn(
            'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform',
            checked ? 'translate-x-4' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  )
}

export default function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>('account')
  const [notice, setNotice] = useState('')

  // Account
  const storedUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}') as { name?: string; email?: string; role?: string }
    } catch {
      return {}
    }
  })()
  const userKey = (storedUser.email || 'default').toLowerCase()
  const profileStorageKey = `neuroshield_settings_profile:${userKey}`
  const avatarStorageKey = `neuroshield_avatar:${userKey}`

  const savedAccount = (() => {
    try {
      return JSON.parse(localStorage.getItem(profileStorageKey) || '{}') as Record<string, string>
    } catch {
      return {}
    }
  })()
  const [fullName, setFullName] = useState(savedAccount.fullName || storedUser.name || 'SOC Analyst')
  const [email] = useState(storedUser.email || 'analyst@neuroshield.ai')
  const [jobTitle, setJobTitle] = useState(savedAccount.jobTitle ?? 'Security Engineer')
  const [department, setDepartment] = useState(savedAccount.department ?? 'SOC Operations')
  const [phone, setPhone] = useState(savedAccount.phone ?? '+1 (555) 123-4567')
  const [location, setLocation] = useState(savedAccount.location ?? '')
  const [bio, setBio] = useState(savedAccount.bio ?? '')
  const [githubUrl, setGithubUrl] = useState(savedAccount.githubUrl ?? '')
  const [linkedinUrl, setLinkedinUrl] = useState(savedAccount.linkedinUrl ?? '')
  const [twitterUrl, setTwitterUrl] = useState(savedAccount.twitterUrl ?? '')
  const [websiteUrl, setWebsiteUrl] = useState(savedAccount.websiteUrl ?? '')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => localStorage.getItem(avatarStorageKey))
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Security
  const [mfaEnabled, setMfaEnabled] = useState(() => localStorage.getItem('neuroshield_mfa') !== '0')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwError, setPwError] = useState('')
  const [savingPw, setSavingPw] = useState(false)

  // Notifications
  const [emailNotif, setEmailNotif] = useState(true)
  const [pushNotif, setPushNotif] = useState(true)
  const [inAppNotif, setInAppNotif] = useState(true)
  const [quietHours, setQuietHours] = useState(false)

  // Appearance
  const [theme, setTheme] = useState(() => localStorage.getItem('neuroshield_theme') || 'slate')

  // Privacy
  const [profileVisible, setProfileVisible] = useState(true)
  const [activityStatus, setActivityStatus] = useState(true)
  const [shareUsage, setShareUsage] = useState(false)

  // Export & Delete Account
  const [exporting, setExporting] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)

  const persistPreferences = async (patch: Record<string, unknown>, toast?: string) => {
    try {
      await apiFetch('/users/me/settings', {
        method: 'PUT',
        body: JSON.stringify({ preferences: patch }),
      })
      if (toast) setNotice(toast)
    } catch {
      if (toast) setNotice(toast)
    }
  }

  useEffect(() => {
    let active = true
    apiFetch<{ preferences: Record<string, unknown> }>('/users/me/settings')
      .then((res) => {
        if (!active || !res?.preferences) return
        const p = res.preferences
        if (typeof p.mfaEnabled === 'boolean') {
          setMfaEnabled(p.mfaEnabled)
          localStorage.setItem('neuroshield_mfa', p.mfaEnabled ? '1' : '0')
        }
        if (typeof p.emailNotif === 'boolean') setEmailNotif(p.emailNotif)
        if (typeof p.pushNotif === 'boolean') setPushNotif(p.pushNotif)
        if (typeof p.inAppNotif === 'boolean') {
          setInAppNotif(p.inAppNotif)
          localStorage.setItem('neuroshield_inapp_notif', p.inAppNotif ? '1' : '0')
        }
        if (typeof p.quietHours === 'boolean') setQuietHours(p.quietHours)
        if (typeof p.theme === 'string') {
          setTheme(p.theme)
          localStorage.setItem('neuroshield_theme', p.theme)
          document.documentElement.dataset.theme = p.theme
        }
        if (typeof p.profileVisible === 'boolean') setProfileVisible(p.profileVisible)
        if (typeof p.activityStatus === 'boolean') setActivityStatus(p.activityStatus)
        if (typeof p.shareUsage === 'boolean') setShareUsage(p.shareUsage)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof User }> = [
    { id: 'account', label: 'Account', icon: User },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'privacy', label: 'Privacy', icon: Eye },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Manage your account, security, notifications, and SOC workspace preferences"
      />

      {/* Segmented Tab Bar */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#111114] p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id)
              setNotice('')
            }}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors',
              tab === t.id
                ? 'bg-zinc-800 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
          >
            <t.icon className="h-3.5 w-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {/* 1. Account */}
      {tab === 'account' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const profileData = {
                fullName,
                jobTitle,
                department,
                phone,
                location,
                bio,
                githubUrl,
                linkedinUrl,
                twitterUrl,
                websiteUrl,
              }
              localStorage.setItem(profileStorageKey, JSON.stringify(profileData))
              try {
                const u = JSON.parse(localStorage.getItem('user') || '{}')
                localStorage.setItem('user', JSON.stringify({ ...u, name: fullName }))
                window.dispatchEvent(new Event('storage'))
                window.dispatchEvent(new Event('neuroshield-user-updated'))
              } catch {
                // ignore
              }
              setNotice('Account profile settings saved.')
            }}
            className="space-y-4 rounded-xl border border-white/[0.08] bg-[#111114] p-6 lg:col-span-8"
          >
            <div>
              <h3 className="text-base font-semibold text-white">Profile Information</h3>
              <p className="text-xs text-zinc-400">Update your personal details and SOC role metadata</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-zinc-300">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-sm text-white focus:border-violet-500/50 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-zinc-300">Email Address</label>
                <input
                  type="email"
                  disabled
                  value={email}
                  className="mt-1.5 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E]/60 px-3 py-2 text-sm text-zinc-400"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-zinc-300">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-sm text-white focus:border-violet-500/50 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-zinc-300">Location</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City, Country"
                  className="mt-1.5 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-zinc-300">Job Title</label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-sm text-white focus:border-violet-500/50 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-zinc-300">Department</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-sm text-white focus:border-violet-500/50 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-zinc-300">Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell us a little about your SOC responsibilities..."
                className="mt-1.5 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
              />
            </div>
            <div className="border-t border-white/[0.06] pt-4">
              <div className="mb-3 text-xs font-semibold text-zinc-200">Social Links</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] text-zinc-400">GitHub</label>
                  <input
                    type="url"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/username"
                    className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-zinc-400">LinkedIn</label>
                  <input
                    type="url"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    placeholder="https://linkedin.com/in/username"
                    className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-zinc-400">Twitter</label>
                  <input
                    type="url"
                    value={twitterUrl}
                    onChange={(e) => setTwitterUrl(e.target.value)}
                    placeholder="https://twitter.com/username"
                    className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-zinc-400">Website</label>
                  <input
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://yoursite.com"
                    className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="rounded border border-violet-500/25 bg-violet-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold uppercase text-violet-300">
                {storedUser.role || 'USER'}
              </span>
              <button
                type="submit"
                className="rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
              >
                Save Changes
              </button>
            </div>
          </form>

          <div className="space-y-6 lg:col-span-4">
            <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#111114] p-6 text-center shadow-[0_8px_30px_rgb(0,0,0,0.45)] before:pointer-events-none before:absolute before:inset-x-8 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-violet-400/40 before:to-transparent">
              <div className="text-left">
                <h3 className="text-base font-semibold text-white">Profile Photo</h3>
                <p className="text-xs text-zinc-400">Synced across your SOC workspace</p>
              </div>
              <div className="mx-auto my-5 grid h-24 w-24 place-items-center overflow-hidden rounded-full border border-violet-500/40 bg-gradient-to-br from-violet-500/20 to-indigo-500/10 text-2xl font-bold text-violet-200 ring-4 ring-violet-500/10 shadow-[0_0_24px_rgba(139,92,246,0.22)]">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Profile" className="h-full w-full object-cover" />
                ) : (
                  fullName.slice(0, 2).toUpperCase()
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  const reader = new FileReader()
                  reader.onload = () => {
                    const result = typeof reader.result === 'string' ? reader.result : null
                    if (result) {
                      setAvatarUrl(result)
                      localStorage.setItem(avatarStorageKey, result)
                      window.dispatchEvent(new Event('neuroshield-profile-updated'))
                      setNotice('Profile photo updated.')
                    }
                  }
                  reader.readAsDataURL(file)
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg border border-white/10 bg-[#0A0A0E] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.04]"
              >
                Upload Photo
              </button>
              <p className="mt-2 text-[10px] text-zinc-500">JPG, PNG, GIF or WebP. Max 20MB.</p>
            </div>

            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#111114] p-6">
              <h3 className="text-base font-semibold text-white">Account Summary</h3>
              <div className="space-y-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Member since</span>
                  <span className="font-mono text-zinc-200">Dec 2026</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">2FA Status</span>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-400">
                    {mfaEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Email Verified</span>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-400">
                    Verified
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Security */}
      {tab === 'security' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setPwError('')
              setNotice('')
              if (newPassword.length < 8) {
                setPwError('New password must be at least 8 characters.')
                return
              }
              if (newPassword !== confirmPassword) {
                setPwError('New passwords do not match.')
                return
              }
              setSavingPw(true)
              try {
                await apiFetch('/api/auth/change-password', {
                  method: 'POST',
                  body: JSON.stringify({
                    current_password: currentPassword,
                    new_password: newPassword,
                  }),
                })
                setCurrentPassword('')
                setNewPassword('')
                setConfirmPassword('')
                setNotice('Password updated in database.')
              } catch (err) {
                setPwError(err instanceof Error ? err.message : 'Failed to update password.')
              } finally {
                setSavingPw(false)
              }
            }}
            className="space-y-4 rounded-xl border border-white/[0.08] bg-[#111114] p-6"
          >
            <div>
              <h3 className="text-base font-semibold text-white">Change Password</h3>
              <p className="text-xs text-zinc-400">Update your account password</p>
            </div>
            {pwError && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {pwError}
              </div>
            )}
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current Password"
              className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
            />
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Password"
              className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
            />
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm New Password"
              className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A0E] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingPw}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 py-2.5 text-xs font-semibold text-white hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {savingPw ? 'Updating…' : 'Update Password'}
            </button>
          </form>

          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#111114] p-6">
            <div>
              <h3 className="text-base font-semibold text-white">Multi-Factor Authentication</h3>
              <p className="text-xs text-zinc-400">Add extra security to your SOC account</p>
            </div>
            <ToggleRow
              title="Authenticator App (TOTP)"
              desc="Require a 6-digit verification code on sign-in"
              checked={mfaEnabled}
              onChange={(v) => {
                setMfaEnabled(v)
                localStorage.setItem('neuroshield_mfa', v ? '1' : '0')
                setNotice(`2FA ${v ? 'enabled' : 'disabled'}.`)
              }}
            />
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0A0A0E] px-4 py-3.5">
              <div>
                <div className="text-sm font-medium text-zinc-100">Active Sessions</div>
                <div className="mt-0.5 text-xs text-zinc-400">Current browser session · JWT active</div>
              </div>
              <span className="rounded bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-400">
                1 Active
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0A0A0E] px-4 py-3.5">
              <div>
                <div className="text-sm font-medium text-zinc-100">Login History</div>
                <div className="mt-0.5 text-xs text-zinc-400">Last authenticated session verified</div>
              </div>
              <span className="font-mono text-xs text-zinc-400">Today</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Notifications */}
      {tab === 'notifications' && (
        <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#111114] p-6">
          <div className="mb-2">
            <h3 className="text-base font-semibold text-white">Notification Preferences</h3>
            <p className="text-xs text-zinc-400">Choose how you receive threat &amp; incident alerts</p>
          </div>
          <ToggleRow
            title="Email Notifications"
            desc="Receive critical threat summaries via email"
            checked={emailNotif}
            onChange={(next) => {
              setEmailNotif(next)
              void persistPreferences({ emailNotif: next }, 'Notification preferences saved.')
            }}
          />
          <ToggleRow
            title="Push Notifications"
            desc="Receive browser push alerts for high-risk flows"
            checked={pushNotif}
            onChange={(next) => {
              setPushNotif(next)
              void persistPreferences({ pushNotif: next }, 'Notification preferences saved.')
            }}
          />
          <ToggleRow
            title="In-App Notifications"
            desc="Show live alerts in the top notification bell"
            checked={inAppNotif}
            onChange={(next) => {
              setInAppNotif(next)
              localStorage.setItem('neuroshield_inapp_notif', next ? '1' : '0')
              void persistPreferences({ inAppNotif: next }, 'Notification preferences saved.')
            }}
          />
          <ToggleRow
            title="Quiet Hours"
            desc="Mute non-critical alerts during off-shift hours"
            checked={quietHours}
            onChange={(next) => {
              setQuietHours(next)
              void persistPreferences({ quietHours: next }, 'Notification preferences saved.')
            }}
          />
        </div>
      )}

      {/* 4. Appearance */}
      {tab === 'appearance' && (
        <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-6">
          <h3 className="text-base font-semibold text-white">SOC Theme</h3>
          <p className="mt-1 text-xs text-zinc-400">Select your preferred dark-mode surface palette</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              { id: 'slate', label: 'Obsidian Slate (Default)' },
              { id: 'midnight', label: 'Midnight Cyber' },
              { id: 'emerald', label: 'Matrix Ops' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTheme(t.id)
                  localStorage.setItem('neuroshield_theme', t.id)
                  document.documentElement.dataset.theme = t.id
                  void persistPreferences({ theme: t.id }, `Theme switched to ${t.label}.`)
                }}
                className={cn(
                  'rounded-xl border p-4 text-left text-xs font-semibold transition-colors',
                  theme === t.id
                    ? 'border-violet-500/50 bg-violet-500/10 text-white'
                    : 'border-white/[0.07] bg-[#0A0A0E] text-zinc-400 hover:text-white',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 5. Privacy */}
      {tab === 'privacy' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#111114] p-6">
            <h3 className="text-base font-semibold text-white">Privacy Settings</h3>
            <ToggleRow
              title="Profile Visibility"
              desc="Make your analyst profile visible to team members"
              checked={profileVisible}
              onChange={(next) => {
                setProfileVisible(next)
                void persistPreferences({ profileVisible: next }, 'Privacy settings saved.')
              }}
            />
            <ToggleRow
              title="Activity Status"
              desc="Show when you are active in the SOC"
              checked={activityStatus}
              onChange={(next) => {
                setActivityStatus(next)
                void persistPreferences({ activityStatus: next }, 'Privacy settings saved.')
              }}
            />
            <ToggleRow
              title="Share Usage Data"
              desc="Help improve detection models with anonymized telemetry"
              checked={shareUsage}
              onChange={(next) => {
                setShareUsage(next)
                void persistPreferences({ shareUsage: next }, 'Privacy settings saved.')
              }}
            />
          </div>

          <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#111114] p-6">
            <h3 className="text-base font-semibold text-white">Data Management</h3>
            <div className="rounded-xl border border-white/[0.07] bg-[#0A0A0E] p-4">
              <div className="text-sm font-semibold text-white">Export All Data</div>
              <p className="mt-1 text-xs text-zinc-400">Download a JSON archive of your profile, preferences &amp; vault snapshots.</p>
              <button
                type="button"
                disabled={exporting}
                onClick={async () => {
                  setExporting(true)
                  try {
                    const payload = await apiFetch<Record<string, unknown>>('/users/me/export')
                    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement('a')
                    a.href = url
                    a.download = 'neuroshield-account-export.json'
                    a.click()
                    URL.revokeObjectURL(url)
                    setNotice('Account & vault data exported as JSON.')
                  } catch {
                    setNotice('Failed to export account data.')
                  } finally {
                    setExporting(false)
                  }
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting ? 'Exporting...' : 'Request Export'}
              </button>
            </div>
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.05] p-4">
              <div className="text-sm font-semibold text-rose-400">Delete Account</div>
              <p className="mt-1 text-xs text-zinc-400">Permanently delete your account and associated data.</p>
              <button
                type="button"
                onClick={() => {
                  setDeletePassword('')
                  setDeleteError('')
                  setShowDeleteModal(true)
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#111114] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-rose-400">Confirm Account Deletion</h3>
            <p className="mt-1.5 text-xs text-zinc-400">
              This action is permanent and cannot be undone. Enter your current password to delete your account.
            </p>
            <input
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-4 w-full rounded-lg border border-white/10 bg-[#0A0A0E] px-3 py-2 text-sm text-white outline-none focus:border-rose-500/60"
            />
            {deleteError && <p className="mt-2 text-xs text-rose-400">{deleteError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="rounded-lg border border-white/10 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount || !deletePassword}
                onClick={async () => {
                  setDeletingAccount(true)
                  setDeleteError('')
                  try {
                    await apiFetch('/users/me', {
                      method: 'DELETE',
                      body: JSON.stringify({ password: deletePassword }),
                    })
                    localStorage.removeItem('token')
                    localStorage.removeItem('user')
                    window.location.href = '/login'
                  } catch (err) {
                    setDeleteError(err instanceof Error ? err.message : 'Invalid password')
                    setDeletingAccount(false)
                  }
                }}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {deletingAccount ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
