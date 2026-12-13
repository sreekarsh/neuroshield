import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react'
import NeuroShieldLogo from '@/components/brand/NeuroShieldLogo'
import { API_BASE } from '@/lib/api'
import { cn } from '@/lib/utils'

interface RegisterForm {
  email: string
  password: string
  confirmPassword: string
}

export default function RegisterPage() {
  const [form, setForm] = useState<RegisterForm>({
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [showSuggestPopover, setShowSuggestPopover] = useState(false)
  const [suggestDismissed, setSuggestDismissed] = useState(false)
  const [suggestedPwd, setSuggestedPwd] = useState('')
  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*'
    const arr = new Uint32Array(14)
    crypto.getRandomValues(arr)
    return Array.from(arr, (n) => chars[n % chars.length]).join('')
  }
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match')
      return
    }

    if (form.password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }

    setIsLoading(true)

    try {
      const response = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email.trim(), password: form.password }),
      })

      const data = await response.json()

      if (response.ok) {
        setSuccess(true)
        setTimeout(() => navigate('/login'), 1500)
      } else {
        setError(data.detail || 'Registration failed')
      }
    } catch {
      setError('Cannot reach the NeuroShield API. Ensure the backend server is running.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const passwordValid = form.password.length >= 8
  const passwordsMatch = form.confirmPassword.length > 0 && form.password === form.confirmPassword

  return (
    <div className="relative min-h-screen bg-background text-foreground lg:grid lg:grid-cols-12">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="bg-cyber-grid absolute inset-0 opacity-35 [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_80%)]" />
        <div className="absolute -bottom-40 left-1/4 h-[380px] w-[380px] rounded-full bg-secondary/[0.06] blur-[140px]" />
      </div>

      {/* Left Panel */}
      <aside className="relative z-10 hidden flex-col justify-between border-r border-border bg-sidebar/90 p-10 lg:col-span-5 lg:flex xl:p-14">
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

          <h2 className="mt-8 font-display text-3xl font-bold leading-tight text-foreground">
            Provision your <span className="text-primary">SOC Analyst</span> account.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
            Registered accounts use bcrypt password hashing and signed JWT sessions with
            role-based access control for detection, investigation, and simulated response workflows.
          </p>

          <div className="mt-8 rounded-xl border border-border bg-card/60 p-4 text-xs leading-relaxed text-muted-foreground">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-success" />
              Security Note
            </div>
            <p className="mt-1.5">
              Self-registration can be disabled by administrators for private client demonstrations
              via backend configuration.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border pt-6 text-xs text-muted-foreground">
          <span>Bcrypt + JWT Session Protection</span>
          <span className="font-mono">v1.0.0</span>
        </div>
      </aside>

      {/* Right Form */}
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
          className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
        >
          <div className="border-b border-border bg-sidebar/70 px-7 py-6">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-secondary">
              Account Provisioning
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-foreground">Create Account</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Set up access to the NeuroShield threat intelligence workspace.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 p-7">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-critical/30 bg-critical/10 px-3.5 py-3 text-xs text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-critical" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="flex items-start gap-2.5 rounded-xl border border-success/30 bg-success/10 px-3.5 py-3 text-xs text-emerald-200">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>Account created successfully. Redirecting to sign in…</span>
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
                  type="email"
                  id="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                  autoComplete="email"
                  placeholder="analyst@university.edu"
                  className="w-full rounded-xl border border-border bg-sidebar py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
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
                      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*'
                      const arr = new Uint32Array(14)
                      crypto.getRandomValues(arr)
                      const pwd = Array.from(arr, (n) => chars[n % chars.length]).join('')
                      setForm((prev) => ({ ...prev, password: pwd, confirmPassword: pwd }))
                      setShowPassword(true)
                    }}
                    className="text-xs font-medium text-violet-400 hover:text-violet-300 hover:underline"
                  >
                    Suggest Strong
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                {showSuggestPopover && (
                  <div className="mt-2 rounded-xl border border-violet-500/30 bg-[#111116] p-3 shadow-2xl">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Suggested Strong Password</span>
                      <button
                        type="button"
                        onClick={() => setSuggestedPwd(generateStrongPassword())}
                        className="text-sky-400 hover:underline"
                      >
                        Regenerate
                      </button>
                    </div>
                    <div className="mt-1.5 rounded-lg border border-white/[0.08] bg-[#08080C] px-2.5 py-1.5 font-mono text-xs text-white">
                      {suggestedPwd}
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, password: suggestedPwd, confirmPassword: suggestedPwd }))
                          setShowPassword(true)
                          setShowSuggestPopover(false)
                        }}
                        className="flex-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                      >
                        Use
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSuggestDismissed(true)
                          setShowSuggestPopover(false)
                        }}
                        className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  name="password"
                  value={form.password}
                  onFocus={() => {
                    if (!form.password && !suggestDismissed) {
                      setSuggestedPwd(generateStrongPassword())
                      setShowSuggestPopover(true)
                    }
                  }}
                  onChange={(e) => {
                    setShowSuggestPopover(false)
                    handleChange(e)
                  }}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl border border-border bg-sidebar py-3 pl-10 pr-11 text-sm text-foreground placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Confirm Password */}
            <div className="space-y-1.5">
              <label htmlFor="confirmPassword" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="confirmPassword"
                  name="confirmPassword"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  className="w-full rounded-xl border border-border bg-sidebar py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
                />
              </div>
            </div>

            {/* Password Checklist */}
            <div className="flex flex-wrap gap-4 pt-1 text-xs">
              <span className={cn('inline-flex items-center gap-1.5', passwordValid ? 'text-success' : 'text-muted-foreground')}>
                <Check className="h-3.5 w-3.5" />
                8+ characters
              </span>
              <span className={cn('inline-flex items-center gap-1.5', passwordsMatch ? 'text-success' : 'text-muted-foreground')}>
                <Check className="h-3.5 w-3.5" />
                Passwords match
              </span>
            </div>

            <button
              type="submit"
              disabled={isLoading || success}
              className={cn(
                'mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all',
                isLoading || success
                  ? 'cursor-not-allowed bg-primary/60 text-background'
                  : 'bg-primary text-background shadow-[0_0_20px_rgba(34,211,238,0.18)] hover:bg-primary/90',
              )}
            >
              {isLoading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-background border-t-transparent" />
                  Creating account…
                </>
              ) : (
                <>
                  Create Account
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            <p className="pt-2 text-center text-xs text-muted-foreground">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        </motion.div>
      </main>
    </div>
  )
}
