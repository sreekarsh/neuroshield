import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sliders,
} from 'lucide-react'
import NeuroShieldLogo from '@/components/brand/NeuroShieldLogo'
import { API_BASE } from '@/lib/api'
import { cn } from '@/lib/utils'

interface LoginForm {
  email: string
  password: string
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4A9.6 9.6 0 0 0 2.4 12a9.6 9.6 0 0 0 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12Z"
      />
      <path
        fill="#34A853"
        d="M3.5 7.4l3.2 2.3A5.8 5.8 0 0 1 12 6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4c-3.7 0-6.9 2.1-8.5 5Z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.6c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.5-1.9.9-3.4.9-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.4c1.6 3.2 4.9 5.5 8.8 5.5Z"
      />
      <path
        fill="#4285F4"
        d="M21.2 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.2-1 2.2-2.1 2.9l2.9 2.4c1.7-1.6 2.9-4 2.9-7.6Z"
      />
    </svg>
  )
}

async function completeLoginSession(token: string, fallbackEmail: string, fallbackRole = 'user') {
  localStorage.setItem('authToken', token)

  try {
    const meRes = await fetch(`${API_BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (meRes.ok) {
      const me = await meRes.json()
      localStorage.setItem(
        'user',
        JSON.stringify({
          id: me.id,
          email: me.email,
          name: me.name,
          avatar_url: me.avatar_url || null,
          role: me.role || fallbackRole,
        }),
      )
      window.location.href = '/dashboard'
      return
    }
  } catch {
    // Fallback to token-adjacent metadata if /me cannot be reached
  }

  localStorage.setItem(
    'user',
    JSON.stringify({ id: fallbackEmail, email: fallbackEmail, role: fallbackRole }),
  )
  window.location.href = '/dashboard'
}

export default function LoginPage() {
  const [form, setForm] = useState<LoginForm>({ email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const [error, setError] = useState('')
  const [failedAttempts, setFailedAttempts] = useState<number>(0)
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotStep, setForgotStep] = useState<'email' | 'code'>('email')
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotCode, setForgotCode] = useState('')
  const [forgotNewPw, setForgotNewPw] = useState('')
  const [forgotShowPw, setForgotShowPw] = useState(false)
  const [forgotMsg, setForgotMsg] = useState('')
  const [forgotErr, setForgotErr] = useState('')
  const [forgotLoading, setForgotLoading] = useState(false)

  useEffect(() => {
    if (lockoutSeconds <= 0) return
    const t = setInterval(() => {
      setLockoutSeconds((s) => (s <= 1 ? 0 : s - 1))
    }, 1000)
    return () => clearInterval(t)
  }, [lockoutSeconds])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (lockoutSeconds > 0) {
      setError(`Too many failed attempts. Please wait ${lockoutSeconds}s before trying again.`)
      return
    }
    setError('')
    setIsLoading(true)

    try {
      const response = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email.trim(), password: form.password }),
      })

      const data = await response.json()

      if (response.ok && data.access_token) {
        setFailedAttempts(0)
        await completeLoginSession(data.access_token, form.email.trim())
      } else {
        const nextAttempts = failedAttempts + 1
        if (nextAttempts >= 3) {
          setFailedAttempts(0)
          setLockoutSeconds(30)
          setError('3 failed login attempts. Account sign-in locked for 30 seconds.')
        } else {
          setFailedAttempts(nextAttempts)
          setError(`${data.detail || 'Invalid email or password'} (${3 - nextAttempts} attempt(s) remaining)`)
        }
      }
    } catch {
      setError('Cannot reach the NeuroShield API. Ensure the backend server is running.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoogleLogin = async () => {
    setError('')
    setGoogleLoading(true)

    try {
      const googleApi = (window as unknown as { google?: { accounts?: { oauth2?: any; id?: any } } }).google
      const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID

      if (clientId) {
        if (!googleApi?.accounts?.oauth2) {
          setError('Google Sign-In SDK is still loading. Please refresh and try again.')
          setGoogleLoading(false)
          return
        }
        const tokenClient = googleApi.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: 'openid email profile',
          callback: async (tokenResponse: { access_token?: string; error?: string }) => {
            if (!tokenResponse?.access_token) {
              setError(tokenResponse?.error || 'Google sign-in was cancelled.')
              setGoogleLoading(false)
              return
            }
            try {
              const res = await fetch(`${API_BASE}/api/auth/google/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ accessToken: tokenResponse.access_token }),
              })
              const data = await res.json()
              if (res.ok && data.access_token) {
                await completeLoginSession(data.access_token, data.user_email, data.role || 'user')
              } else {
                setError(data.detail || 'Google authentication failed')
                setGoogleLoading(false)
              }
            } catch {
              setError('Network error during Google authentication')
              setGoogleLoading(false)
            }
          },
        })
        tokenClient.requestAccessToken({ prompt: 'select_account' })
        return
      }

      // Demo fallback when Google Identity Services SDK / Client ID is not configured
      const res = await fetch(`${API_BASE}/api/auth/google/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demo_mode: true }),
      })
      const data = await res.json()

      if (res.ok && data.access_token) {
        await completeLoginSession(
          data.access_token,
          data.user_email || 'demo@neuroshield.test',
          data.role || 'user',
        )
      } else {
        setError(data.detail || 'Google login failed')
      }
    } catch {
      setError('Cannot reach the NeuroShield API for Google sign-in.')
    } finally {
      setGoogleLoading(false)
    }
  }

  const handleDemoLogin = async () => {
    setError('')
    setDemoLoading(true)
    const demoEmail = 'demo@neuroshield.test'
    const demoPassword = 'password123'
    setForm({ email: demoEmail, password: demoPassword })

    try {
      let res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: demoEmail, password: demoPassword }),
      })

      if (res.status === 401) {
        res = await fetch(`${API_BASE}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: demoEmail, password: demoPassword }),
        })
      }

      const data = await res.json()
      if (res.ok && data.access_token) {
        await completeLoginSession(data.access_token, demoEmail)
      } else {
        setError(data.detail || 'Demo login failed')
      }
    } catch {
      setError('Cannot reach the NeuroShield API. Ensure the backend server is running.')
    } finally {
      setDemoLoading(false)
    }
  }

  return (
    <div className="relative min-h-screen bg-background text-foreground lg:grid lg:grid-cols-12">
      {/* Subtle Background Grid */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="bg-cyber-grid absolute inset-0 opacity-35 [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_80%)]" />
        <div className="absolute -top-40 right-1/4 h-[380px] w-[380px] rounded-full bg-primary/[0.06] blur-[140px]" />
      </div>

      {/* Left Briefing Panel (Desktop) */}
      <aside className="relative z-10 hidden flex-col justify-between overflow-hidden border-r border-white/[0.08] bg-[#0A0A0E] p-10 lg:col-span-5 lg:flex xl:p-14">
        <motion.span
          aria-hidden="true"
          initial={{ y: '-20%' }}
          animate={{ y: '120%' }}
          transition={{
            duration: 3.6,
            repeat: Infinity,
            repeatType: 'reverse',
            ease: 'easeInOut',
          }}
          className="pointer-events-none absolute right-0 top-0 h-44 w-px bg-gradient-to-b from-transparent via-violet-400/90 to-transparent shadow-[0_0_12px_rgba(139,92,246,0.65)]"
        />
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to overview
          </Link>

          <div className="mt-8">
            <NeuroShieldLogo size="lg" subtitle="Cyber Defense Console" />
          </div>

          <h2 className="mt-8 font-sans text-3xl font-bold leading-tight tracking-tight text-white">
            Detect.{' '}
            <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
              Explain.
            </span>
            <br />
            Investigate. Respond.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
            Sign in to analyze network flows, inspect SHAP feature attributions, run seven-agent
            LangGraph investigations, and govern simulated defensive actions.
          </p>

          <div className="mt-8 space-y-3.5">
            {[
              {
                icon: Sliders,
                title: 'On-Demand SHAP Explainability',
                desc: 'Verify positive and negative feature drivers behind every classification.',
              },
              {
                icon: Bot,
                title: '7-Agent LangGraph Pipeline',
                desc: 'Detection, risk scoring, MITRE mapping, and supervised incident synthesis.',
              },
              {
                icon: ShieldCheck,
                title: 'Human-Approved Response Controls',
                desc: 'All defensive simulations require authenticated analyst sign-off.',
              },
            ].map((item, idx) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35, delay: idx * 0.08 }}
                whileHover={{ x: 4 }}
                className="relative flex items-start gap-3.5 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D0D12] p-4 transition-colors hover:border-violet-500/30"
              >
                <motion.span
                  aria-hidden="true"
                  initial={{ x: '-100%' }}
                  animate={{ x: '200%' }}
                  transition={{
                    duration: 3.2,
                    repeat: Infinity,
                    repeatDelay: 1.5,
                    delay: idx * 0.9,
                    ease: 'easeInOut',
                  }}
                  className="pointer-events-none absolute inset-x-0 top-0 h-px w-1/2 bg-gradient-to-r from-transparent via-violet-400/70 to-transparent"
                />
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-violet-500/25 bg-violet-500/10 text-violet-300">
                  <item.icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">{item.title}</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-zinc-400">{item.desc}</div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border pt-6 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-success" />
            JWT · RBAC Protected Session
          </span>
          <span className="font-mono">v1.0.0</span>
        </div>
      </aside>

      {/* Right Authentication Form */}
      <main className="relative z-10 flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-6 lg:col-span-7">
        <div className="mb-6 flex w-full max-w-md items-center justify-between lg:hidden">
          <NeuroShieldLogo size="sm" subtitle="Cyber Defense" />
          <Link to="/" className="text-xs font-medium text-muted-foreground hover:text-primary">
            ← Home
          </Link>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114] shadow-2xl"
        >
          <div className="border-b border-border bg-sidebar/70 px-7 py-6">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-primary">
              Analyst Authentication
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-foreground">
              Sign in to NeuroShield
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter your credentials to access the SOC workspace.
            </p>
          </div>

          <div className="p-7">
            <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-critical/30 bg-critical/10 px-3.5 py-3 text-xs text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-critical" />
                  <span>{error}</span>
                </div>
              )}

              {/* Email */}
              <div className="space-y-1.5">
                <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                    autoComplete="off"
                    placeholder="analyst@neuroshield.org"
                    className={cn(
                      'w-full rounded-xl border border-border bg-sidebar py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-slate-500',
                      'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all',
                      error && 'border-critical/60',
                    )}
                  />
                </div>
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Password
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(form.email)
                        setForgotCode('')
                        setForgotNewPw('')
                        setForgotStep('email')
                        setForgotErr('')
                        setForgotMsg('')
                        setForgotOpen(true)
                      }}
                      className="text-xs font-medium text-slate-400 hover:text-sky-400 hover:underline"
                    >
                      Forgot password?
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    required
                    autoComplete="new-password"
                    placeholder="Enter your password"
                    className={cn(
                      'w-full rounded-xl border border-border bg-sidebar py-3 pl-10 pr-11 text-sm text-foreground placeholder:text-slate-500',
                      'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all',
                      error && 'border-critical/60',
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Primary Submit */}
              <button
                type="submit"
                disabled={isLoading || googleLoading || demoLoading}
                className={cn(
                  'mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all',
                  isLoading
                    ? 'cursor-not-allowed bg-violet-600/50 text-white/70'
                    : 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-[0_0_24px_rgba(124,58,237,0.35)] hover:from-violet-500 hover:to-indigo-500',
                )}
              >
                {isLoading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-background border-t-transparent" />
                    Authenticating…
                  </>
                ) : (
                  <>
                    Sign In
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            {/* Divider */}
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-card px-3 text-muted-foreground">Or continue with</span>
              </div>
            </div>

            {/* Secondary Auth Actions */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={googleLoading || isLoading || demoLoading}
                className="flex items-center justify-center gap-2.5 rounded-xl border border-border bg-sidebar px-3.5 py-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-background disabled:cursor-not-allowed disabled:opacity-60"
              >
                <GoogleIcon />
                {googleLoading ? 'Connecting…' : 'Google'}
              </button>

              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={demoLoading || isLoading || googleLoading}
                className="flex items-center justify-center gap-2 rounded-xl border border-border bg-sidebar px-3.5 py-2.5 text-xs font-medium text-foreground transition-colors hover:border-secondary/50 hover:bg-background disabled:cursor-not-allowed disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4 text-primary" />
                {demoLoading ? 'Signing in…' : 'Demo Analyst'}
              </button>
            </div>

            {/* Footer Link */}
            <p className="mt-6 text-center text-xs text-muted-foreground">
              Need an analyst account?{' '}
              <Link to="/register" className="font-semibold text-primary hover:underline">
                Create account
              </Link>
            </p>
          </div>
        </motion.div>
      </main>
      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Reset Password</h2>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            {forgotErr && (
              <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {forgotErr}
              </div>
            )}
            {forgotMsg && (
              <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                {forgotMsg}
              </div>
            )}
            {forgotStep === 'email' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  setForgotErr('')
                  setForgotLoading(true)
                  try {
                    const res = await fetch(`${API_BASE}/api/auth/forgot-password`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ email: forgotEmail.trim() }),
                    })
                    const d = await res.json()
                    if (!res.ok) throw new Error(d.detail || 'Failed to send code')
                    setForgotMsg('6-digit reset code sent to your email.')
                    setForgotStep('code')
                  } catch (err) {
                    setForgotErr(err instanceof Error ? err.message : 'Failed to send code')
                  } finally {
                    setForgotLoading(false)
                  }
                }}
                className="mt-4 space-y-3"
              >
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="Enter your account email"
                  className="w-full rounded-xl border border-border bg-sidebar px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-primary focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="w-full rounded-xl bg-sky-500 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {forgotLoading ? 'Sending…' : 'Send Reset Code'}
                </button>
              </form>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  setForgotErr('')
                  setForgotLoading(true)
                  try {
                    const res = await fetch(`${API_BASE}/api/auth/reset-password`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        email: forgotEmail.trim(),
                        code: forgotCode.trim(),
                        new_password: forgotNewPw,
                      }),
                    })
                    const d = await res.json()
                    if (!res.ok) throw new Error(d.detail || 'Reset failed')
                    setForgotMsg('Password updated! You can now sign in.')
                    setTimeout(() => setForgotOpen(false), 1200)
                  } catch (err) {
                    setForgotErr(err instanceof Error ? err.message : 'Reset failed')
                  } finally {
                    setForgotLoading(false)
                  }
                }}
                className="mt-4 space-y-3"
              >
                <input
                  type="text"
                  required
                  value={forgotCode}
                  onChange={(e) => setForgotCode(e.target.value)}
                  placeholder="6-digit reset code"
                  className="w-full rounded-xl border border-border bg-sidebar px-3 py-2.5 font-mono text-sm text-white placeholder-slate-500 focus:border-primary focus:outline-none"
                />
                <div className="relative">
                  <input
                    type={forgotShowPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={forgotNewPw}
                    onChange={(e) => setForgotNewPw(e.target.value)}
                    placeholder="Set your new password (min 8 chars)"
                    className="w-full rounded-xl border border-border bg-sidebar py-2.5 pl-3 pr-14 text-sm text-white placeholder-slate-500 focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setForgotShowPw((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-primary hover:underline"
                  >
                    {forgotShowPw ? 'Hide' : 'Show'}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="w-full rounded-xl bg-violet-600 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  {forgotLoading ? 'Resetting…' : 'Reset Password'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
