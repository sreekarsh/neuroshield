import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  Layers,
  Lock,
  Menu,
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Workflow,
  X,
} from 'lucide-react'
import NeuroShieldLogo from '@/components/brand/NeuroShieldLogo'
import { cn } from '@/lib/utils'

interface PreviewScenario {
  id: string
  label: string
  flow: string
  protocol: string
  verdict: 'MALICIOUS' | 'BENIGN'
  category: string
  riskScore: number
  severity: 'Critical' | 'High' | 'Low'
  mitre: string
  shap: Array<{ feature: string; value: number }>
  recommendation: string
}

const PREVIEW_SCENARIOS: PreviewScenario[] = [
  {
    id: 'dos',
    label: 'DoS Flood',
    flow: '185.220.101.47:49210 → 10.0.4.18:443',
    protocol: 'TCP · SYN',
    verdict: 'MALICIOUS',
    category: 'DoS Hulk',
    riskScore: 91,
    severity: 'Critical',
    mitre: 'T1498 · Network Denial of Service',
    shap: [
      { feature: 'fwd_packet_rate', value: 0.42 },
      { feature: 'syn_flag_count', value: 0.31 },
      { feature: 'flow_iat_mean', value: -0.18 },
      { feature: 'pkt_len_variance', value: 0.14 },
    ],
    recommendation: 'Simulate source IP rate-limit + escalate to SOC analyst',
  },
  {
    id: 'brute',
    label: 'Brute Force',
    flow: '91.203.66.14:55104 → 10.0.2.10:22',
    protocol: 'TCP · SSH',
    verdict: 'MALICIOUS',
    category: 'SSH-Patator',
    riskScore: 78,
    severity: 'High',
    mitre: 'T1110 · Brute Force',
    shap: [
      { feature: 'dst_port_22_attempts', value: 0.36 },
      { feature: 'init_win_bytes_fwd', value: 0.22 },
      { feature: 'flow_duration', value: -0.14 },
      { feature: 'ack_flag_count', value: 0.09 },
    ],
    recommendation: 'Simulate IP restriction pending analyst approval',
  },
  {
    id: 'benign',
    label: 'Benign TLS',
    flow: '10.0.1.42:51822 → 172.16.0.8:443',
    protocol: 'TCP · HTTPS',
    verdict: 'BENIGN',
    category: 'Normal Traffic',
    riskScore: 12,
    severity: 'Low',
    mitre: 'No MITRE technique matched',
    shap: [
      { feature: 'fwd_packet_rate', value: -0.29 },
      { feature: 'avg_packet_size', value: -0.21 },
      { feature: 'ack_flag_count', value: -0.12 },
      { feature: 'flow_duration', value: 0.06 },
    ],
    recommendation: 'No defensive action required; log baseline telemetry',
  },
]

const AGENTS = [
  {
    name: 'Detection Agent',
    role: 'ML Inference',
    detail: 'Scores network flows using lightweight serialized Scikit-learn / XGBoost models.',
    accent: 'text-primary border-primary/25 bg-primary/10',
  },
  {
    name: 'Explainability Agent',
    role: 'SHAP Attribution',
    detail: 'Computes on-demand feature contributions showing why an alert fired.',
    accent: 'text-secondary border-secondary/25 bg-secondary/10',
  },
  {
    name: 'Investigation Agent',
    role: 'Flow Correlation',
    detail: 'Correlates related flows, ports, and repeated host behavior into structured findings.',
    accent: 'text-primary border-primary/25 bg-primary/10',
  },
  {
    name: 'Risk Assessment Agent',
    role: '0–100 Scoring',
    detail: 'Derives calibrated severity (Low to Critical) with transparent rationale.',
    accent: 'text-warning border-warning/25 bg-warning/10',
  },
  {
    name: 'Threat Intel Agent',
    role: 'MITRE ATT&CK',
    detail: 'Maps observed flow patterns to local MITRE ATT&CK techniques with uncertainty notes.',
    accent: 'text-secondary border-secondary/25 bg-secondary/10',
  },
  {
    name: 'Response Agent',
    role: 'HitL Controls',
    detail: 'Proposes safe, simulated defensive actions gated by human approval.',
    accent: 'text-success border-success/25 bg-success/10',
  },
  {
    name: 'Supervisor Agent',
    role: 'LangGraph Orchestrator',
    detail: 'Synthesizes all agent outputs into a unified incident brief via Gemini or deterministic fallback.',
    accent: 'text-primary border-primary/25 bg-primary/10',
  },
]

const COMPARISON_ROWS = [
  {
    dimension: 'Decision Transparency',
    traditional: 'Opaque binary alerts or static signature rules with no feature context.',
    neuroshield: 'Per-prediction SHAP waterfall & bar attribution plus global feature summaries.',
  },
  {
    dimension: 'Triage & Prioritization',
    traditional: 'High alert volume with equal priority; analysts manually correlate raw logs.',
    neuroshield: 'Automated 0–100 risk scoring, severity tiers, and MITRE ATT&CK mapping.',
  },
  {
    dimension: 'Investigation Workflow',
    traditional: 'Manual pivoting across tools and spreadsheets.',
    neuroshield: '7-agent LangGraph pipeline with tracked Pending → Running → Completed states.',
  },
  {
    dimension: 'Response Governance',
    traditional: 'Either alert-only or risky unreviewed auto-blocking.',
    neuroshield: 'Controlled simulation mode with mandatory human approval and audit logs.',
  },
  {
    dimension: 'Infrastructure Cost',
    traditional: 'Heavy SIEM appliances or paid enterprise SaaS tiers.',
    neuroshield: 'Engineered for Render, Vercel, and Neon PostgreSQL free-tier limits.',
  },
]

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activeScenarioId, setActiveScenarioId] = useState<string>('dos')

  const scenario = PREVIEW_SCENARIOS.find((s) => s.id === activeScenarioId) ?? PREVIEW_SCENARIOS[0]

  const navLinks = [
    { label: 'Features', href: '#features' },
    { label: 'How It Works', href: '#how-it-works' },
    { label: 'Architecture', href: '#architecture' },
    { label: 'Comparison', href: '#comparison' },
    { label: 'Research', href: '#research' },
  ]

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-primary">
      {/* Restrained Cyber Grid & Ambient Lighting */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="bg-cyber-grid absolute inset-0 opacity-45 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_80%)]" />
        <div className="absolute -top-48 left-1/2 h-[420px] w-[760px] -translate-x-1/2 rounded-full bg-primary/[0.06] blur-[140px]" />
        <div className="absolute bottom-0 right-0 h-[360px] w-[520px] rounded-full bg-secondary/[0.05] blur-[140px]" />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" aria-label="NeuroShield Home">
            <NeuroShieldLogo size="sm" subtitle="Explainable SOC AI" />
          </Link>

          <nav className="hidden items-center gap-7 md:flex">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <Link
              to="/login"
              className="rounded-lg border border-border bg-card/70 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              Sign In
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-background shadow-sm transition-colors hover:bg-primary/90"
            >
              Launch Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="grid h-10 w-10 place-items-center rounded-lg border border-border bg-card text-foreground md:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-border bg-sidebar px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-card hover:text-foreground"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                <Link
                  to="/login"
                  className="rounded-lg border border-border bg-card py-2.5 text-center text-sm font-medium text-foreground"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-primary py-2.5 text-center text-sm font-semibold text-background"
                >
                  Get Started
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-14 sm:px-6 lg:px-8 lg:pb-28 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-6"
          >
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              EXPLAINABLE MULTI-AGENT CYBER DEFENSE
            </div>

            <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              Detect. <span className="text-primary">Explain.</span>
              <br />
              Investigate. Respond.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              NeuroShield unifies machine-learning network intrusion detection, SHAP feature attribution, and
              seven specialized LangGraph AI agents with human-approved response simulation — engineered for
              transparent SOC triage on free-tier cloud infrastructure.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3.5 text-sm font-semibold text-background shadow-[0_0_24px_rgba(34,211,238,0.2)] transition-all hover:bg-primary/90"
              >
                Launch Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#architecture"
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-5 py-3.5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
              >
                Explore Architecture
              </a>
            </div>

            {/* Grounded Architectural Pillars (no fabricated claims) */}
            <div className="mt-10 grid grid-cols-3 gap-3 border-t border-border pt-7 sm:gap-4">
              <div className="rounded-xl border border-border bg-card/70 px-3.5 py-3">
                <div className="font-mono text-xl font-bold text-primary sm:text-2xl">7 Agents</div>
                <div className="mt-0.5 text-xs text-muted-foreground">LangGraph Triage</div>
              </div>
              <div className="rounded-xl border border-border bg-card/70 px-3.5 py-3">
                <div className="font-mono text-xl font-bold text-secondary sm:text-2xl">SHAP XAI</div>
                <div className="mt-0.5 text-xs text-muted-foreground">Local &amp; Global</div>
              </div>
              <div className="rounded-xl border border-border bg-card/70 px-3.5 py-3">
                <div className="font-mono text-xl font-bold text-success sm:text-2xl">HitL Gate</div>
                <div className="mt-0.5 text-xs text-muted-foreground">Safe Simulation</div>
              </div>
            </div>
          </motion.div>

          {/* Interactive SOC Pipeline Preview */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
              {/* Preview Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-sidebar px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-success" />
                  <span className="font-mono text-xs font-medium text-foreground">
                    Interactive Pipeline Preview
                  </span>
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1">
                  {PREVIEW_SCENARIOS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveScenarioId(item.id)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                        activeScenarioId === item.id
                          ? 'bg-primary/15 text-primary'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview Body */}
              <div className="space-y-4 p-5">
                {/* Flow & Verdict */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/80 p-3.5">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Network Flow ({scenario.protocol})
                    </div>
                    <div className="mt-1 font-mono text-xs text-foreground sm:text-sm">{scenario.flow}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'rounded-full border px-2.5 py-1 font-mono text-xs font-semibold',
                        scenario.verdict === 'MALICIOUS'
                          ? 'border-critical/30 bg-critical/10 text-critical'
                          : 'border-success/30 bg-success/10 text-success',
                      )}
                    >
                      {scenario.verdict} · {scenario.category}
                    </span>
                  </div>
                </div>

                {/* Risk + MITRE */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-background/60 p-3.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Risk Assessment
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between">
                      <span className="font-mono text-2xl font-bold text-foreground">
                        {scenario.riskScore}
                        <span className="text-xs font-normal text-muted-foreground">/100</span>
                      </span>
                      <span
                        className={cn(
                          'rounded-md px-2 py-0.5 text-xs font-semibold',
                          scenario.severity === 'Critical' && 'bg-critical/15 text-critical',
                          scenario.severity === 'High' && 'bg-warning/15 text-warning',
                          scenario.severity === 'Low' && 'bg-success/15 text-success',
                        )}
                      >
                        {scenario.severity}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-background/60 p-3.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      MITRE ATT&amp;CK Mapping
                    </div>
                    <div className="mt-2 font-mono text-xs text-secondary">{scenario.mitre}</div>
                  </div>
                </div>

                {/* SHAP Feature Contributions */}
                <div className="rounded-xl border border-border bg-background/60 p-3.5">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      SHAP Feature Attribution (Sample)
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      + risk · - benign
                    </span>
                  </div>
                  <div className="space-y-2">
                    {scenario.shap.map((item) => {
                      const positive = item.value >= 0
                      const widthPct = Math.min(100, Math.round(Math.abs(item.value) * 190))
                      return (
                        <div key={item.feature} className="grid grid-cols-12 items-center gap-2 text-xs">
                          <span className="col-span-5 truncate font-mono text-muted-foreground">
                            {item.feature}
                          </span>
                          <div className="col-span-5 h-2 overflow-hidden rounded-full bg-border">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-300',
                                positive ? 'bg-critical' : 'bg-success',
                              )}
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                          <span
                            className={cn(
                              'col-span-2 text-right font-mono font-medium',
                              positive ? 'text-critical' : 'text-success',
                            )}
                          >
                            {positive ? `+${item.value.toFixed(2)}` : item.value.toFixed(2)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Controlled Response Status */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-sidebar px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
                    <span>{scenario.recommendation}</span>
                  </div>
                  <span className="shrink-0 rounded border border-border px-2 py-0.5 font-mono text-[10px] text-primary">
                    SIMULATION
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="relative z-10 border-t border-border/70 py-20 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
              Core Capabilities
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-foreground sm:text-4xl">
              End-to-End Intrusion Detection &amp; Triage
            </h2>
            <p className="mt-3 text-muted-foreground">
              Built to connect compact machine learning inference with transparent SHAP explanations,
              multi-agent investigation, and auditable response simulation.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Brain,
                title: 'ML Intrusion Classification',
                description:
                  'Compare Logistic Regression, Random Forest, and XGBoost offline; deploy a lightweight serialized artifact with leakage-free preprocessing.',
              },
              {
                icon: Sliders,
                title: 'On-Demand SHAP Explainability',
                description:
                  'Inspect local positive/negative feature contributions and cached global importance charts so analysts understand every prediction.',
              },
              {
                icon: Bot,
                title: '7-Agent LangGraph Investigation',
                description:
                  'Specialized agents coordinate detection, explainability, correlation, risk scoring, MITRE mapping, response advice, and synthesis.',
              },
              {
                icon: Radar,
                title: 'Dataset Replay Monitoring',
                description:
                  'Stream simulated real-time traffic via controlled dataset replay with start, pause, resume, stop, and speed controls.',
              },
              {
                icon: Search,
                title: 'MITRE ATT&CK Knowledge Base',
                description:
                  'Map supported intrusion behaviors to MITRE ATT&CK techniques alongside confidence context and uncertainty notes.',
              },
              {
                icon: FileText,
                title: 'Human-Approved Response & Reports',
                description:
                  'Simulate IP restriction, rate limiting, or endpoint isolation only after analyst approval, and export PDF/CSV incident reports.',
              },
            ].map((feature) => (
              <div
                key={feature.title}
                className="group rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40"
              >
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="relative z-10 border-t border-border/70 bg-sidebar/50 py-20 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 text-center">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
              Operational Workflow
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-foreground sm:text-4xl">
              From Raw Network Flow to Verified Incident Brief
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: '01',
                icon: Activity,
                title: 'Ingest & Validate',
                desc: 'Upload bounded CSV datasets, submit manual flow features, or replay labeled traffic with schema checks.',
              },
              {
                step: '02',
                icon: Cpu,
                title: 'Detect & Score',
                desc: 'Compact trained ML artifact classifies traffic and records score, latency, and risk tier in PostgreSQL.',
              },
              {
                step: '03',
                icon: BarChart3,
                title: 'Explain via SHAP',
                desc: 'Compute feature attribution on demand to isolate exact network indicators driving the prediction.',
              },
              {
                step: '04',
                icon: ShieldAlert,
                title: 'Investigate & Simulate',
                desc: 'Seven LangGraph agents correlate evidence and propose simulated mitigations awaiting analyst approval.',
              },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl border border-border bg-card p-6">
                <div className="mb-4 flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-primary">STEP {item.step}</span>
                  <item.icon className="h-5 w-5 text-secondary" />
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Multi-Agent Workflow & System Architecture */}
      <section id="architecture" className="relative z-10 border-t border-border/70 py-20 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-secondary">
                Multi-Agent Orchestration
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-foreground sm:text-4xl">
                7-Agent Investigation &amp; System Stack
              </h2>
            </div>
            <p className="max-w-md text-sm text-muted-foreground">
              Every agent executes genuine backend logic, persists structured outputs in PostgreSQL, and uses
              Gemini optionally with a deterministic evidence-based fallback.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {AGENTS.map((agent, idx) => (
              <div
                key={agent.name}
                className={cn(
                  'rounded-2xl border border-border bg-card p-5',
                  idx === AGENTS.length - 1 && 'sm:col-span-2 lg:col-span-2',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={cn('rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold', agent.accent)}>
                    {agent.role}
                  </span>
                  <Workflow className="h-4 w-4 text-muted-foreground" />
                </div>
                <h3 className="mt-3 font-display text-base font-semibold text-foreground">{agent.name}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{agent.detail}</p>
              </div>
            ))}
          </div>

          {/* Stack Strip */}
          <div className="mt-8 grid gap-4 md:grid-cols-4">
            {[
              { icon: Layers, title: 'Frontend', detail: 'React · Vite · TypeScript · Tailwind · Recharts' },
              { icon: Cpu, title: 'API & Agents', detail: 'FastAPI · Uvicorn · LangGraph · JWT Auth' },
              { icon: Brain, title: 'ML & XAI', detail: 'Scikit-learn · XGBoost · SHAP · Joblib' },
              { icon: Database, title: 'Persistence', detail: 'Neon PostgreSQL · SQLAlchemy · Free Tier' },
            ].map((layer) => (
              <div key={layer.title} className="flex items-start gap-3 rounded-xl border border-border bg-sidebar p-4">
                <layer.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div>
                  <div className="text-sm font-semibold text-foreground">{layer.title}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{layer.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Traditional IDS vs NeuroShield Comparison */}
      <section id="comparison" className="relative z-10 border-t border-border/70 bg-sidebar/50 py-20 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-10 text-center">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
              Research Evaluation Lens
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-foreground sm:text-4xl">
              Traditional IDS vs. NeuroShield
            </h2>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-sidebar text-xs uppercase tracking-wider text-muted-foreground">
                    <th className="px-6 py-4 font-semibold">Capability</th>
                    <th className="px-6 py-4 font-semibold">Traditional ML / Signature IDS</th>
                    <th className="px-6 py-4 font-semibold text-primary">NeuroShield Framework</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.dimension} className="hover:bg-background/40">
                      <td className="px-6 py-4 font-medium text-foreground">{row.dimension}</td>
                      <td className="px-6 py-4 text-muted-foreground">{row.traditional}</td>
                      <td className="px-6 py-4 text-foreground">{row.neuroshield}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Research Objectives */}
      <section id="research" className="relative z-10 border-t border-border/70 py-20 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <div className="mb-10 text-center">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-secondary">
              Academic Research Scope
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-foreground sm:text-4xl">
              Research Question &amp; Contributions
            </h2>
          </div>

          <div className="rounded-2xl border border-border bg-card p-7 sm:p-9">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Core Research Question
            </div>
            <blockquote className="mt-3 border-l-2 border-primary pl-4 font-display text-lg font-medium leading-relaxed text-foreground sm:text-xl">
              Can combining machine learning intrusion detection, SHAP explainability, and multi-agent
              investigation measurably improve analyst interpretability, incident prioritization, and
              response workflows without sacrificing lightweight deployability?
            </blockquote>

            <div className="mt-8 grid gap-3.5 sm:grid-cols-2">
              {[
                'Leakage-free offline training on CIC-IDS2017 comparing Logistic Regression, Random Forest, and XGBoost.',
                'On-demand local SHAP attribution paired with precomputed global feature importance.',
                'Evidence-grounded 7-agent LangGraph investigation with deterministic fallback.',
                'Controlled response simulations guarded by role-based JWT auth and human approval.',
              ].map((contribution) => (
                <div
                  key={contribution}
                  className="flex items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3.5 text-sm text-muted-foreground"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <span>{contribution}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-border bg-sidebar py-10 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <NeuroShieldLogo size="sm" subtitle="Explainable Cybersecurity AI" />
            <p className="mt-2 text-xs text-muted-foreground">
              Final-year cybersecurity research platform · React, FastAPI, Scikit-learn, SHAP &amp; LangGraph.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-muted-foreground">
            <a href="#features" className="hover:text-primary">Features</a>
            <a href="#architecture" className="hover:text-primary">Architecture</a>
            <Link to="/login" className="hover:text-primary">Sign In</Link>
            <Link to="/register" className="inline-flex items-center gap-1.5 text-primary hover:underline">
              <Lock className="h-3.5 w-3.5" />
              Create Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
