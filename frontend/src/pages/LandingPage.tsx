import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  FileText,
  Lightbulb,
  Lock,
  Menu,
  Pause,
  Play,
  Radio,
  Shield,
  X,
} from 'lucide-react'
import NeuroShieldLogo from '@/components/brand/NeuroShieldLogo'

interface Scenario {
  id: string
  label: string
  protocol: string
  flow: string
  verdict: string
  malicious: boolean
  risk: number
  severity: string
  mitre: string
  shap: Array<{ feature: string; value: number; pct: number }>
  action: string
}

const SCENARIOS: Scenario[] = [
  {
    id: 'dos',
    label: 'DoS Flood',
    protocol: 'TCP · SYN',
    flow: '185.220.101.47:49210 → 10.0.4.18:443',
    verdict: 'MALICIOUS · DoS Hulk',
    malicious: true,
    risk: 91,
    severity: 'Critical',
    mitre: 'T1498 · Network Denial of Service',
    shap: [
      { feature: 'fwd_packet_rate', value: 0.42, pct: 84 },
      { feature: 'syn_flag_count', value: 0.31, pct: 62 },
      { feature: 'flow_iat_mean', value: -0.18, pct: 36 },
      { feature: 'pkt_len_variance', value: 0.14, pct: 28 },
    ],
    action: 'Simulate source IP rate-limit + escalate to SOC analyst',
  },
  {
    id: 'brute',
    label: 'Brute Force',
    protocol: 'TCP · SSH',
    flow: '91.203.66.19:51842 → 10.0.2.10:22',
    verdict: 'MALICIOUS · SSH-Patator',
    malicious: true,
    risk: 84,
    severity: 'High',
    mitre: 'T1110 · Brute Force',
    shap: [
      { feature: 'dst_port_22', value: 0.39, pct: 78 },
      { feature: 'failed_auth_burst', value: 0.29, pct: 58 },
      { feature: 'flow_duration', value: -0.12, pct: 24 },
      { feature: 'bwd_bytes_ratio', value: 0.11, pct: 22 },
    ],
    action: 'Simulate temporary SSH lockout + rotate host credentials',
  },
  {
    id: 'scan',
    label: 'Port Scan',
    protocol: 'TCP · SYN',
    flow: '103.75.190.22:60114 → 10.0.1.0/24:1-1024',
    verdict: 'MALICIOUS · PortScan',
    malicious: true,
    risk: 76,
    severity: 'High',
    mitre: 'T1046 · Network Service Discovery',
    shap: [
      { feature: 'unique_dst_ports', value: 0.44, pct: 88 },
      { feature: 'syn_ack_ratio', value: 0.27, pct: 54 },
      { feature: 'bytes_per_pkt', value: -0.21, pct: 42 },
      { feature: 'flow_iat_std', value: 0.12, pct: 24 },
    ],
    action: 'Simulate perimeter scan drop rule + log source ASN',
  },
  {
    id: 'benign',
    label: 'Benign TLS',
    protocol: 'TCP · TLS 1.3',
    flow: '10.0.3.14:54320 → 172.16.0.44:443',
    verdict: 'NORMAL · Benign Traffic',
    malicious: false,
    risk: 6,
    severity: 'Low',
    mitre: 'No ATT&CK Technique Mapped',
    shap: [
      { feature: 'tls_handshake_ok', value: -0.36, pct: 72 },
      { feature: 'bwd_pkt_symmetry', value: -0.24, pct: 48 },
      { feature: 'syn_flag_count', value: -0.15, pct: 30 },
      { feature: 'flow_iat_mean', value: 0.05, pct: 10 },
    ],
    action: 'No containment required · flow cleared by DetectionAgent',
  },
]

const AGENTS = ['Detection', 'SHAP', 'Correlation', 'Risk', 'MITRE', 'Response', 'Supervisor']

const AGENT_PAYLOADS: Record<string, { ms: string; output: string }> = {
  Detection: { ms: '1.4 ms', output: '{ "verdict": "DoS Hulk", "confidence": 0.998, "model": "XGBoost-v2.4" }' },
  SHAP: { ms: '11.2 ms', output: '{ "top_drivers": ["fwd_packet_rate (+0.42)", "syn_flag_count (+0.31)"] }' },
  Correlation: { ms: '0.8 ms', output: '{ "related_flows": 14, "window": "120s", "src_ip": "185.220.101.47" }' },
  Risk: { ms: '0.4 ms', output: '{ "risk_score": 91, "severity": "Critical", "sla": "15m" }' },
  MITRE: { ms: '0.6 ms', output: '{ "technique": "T1498", "tactic": "Impact", "name": "Network DoS" }' },
  Response: { ms: '0.5 ms', output: '{ "recommendation": "Rate-limit 185.220.101.47", "requires_hitl": true }' },
  Supervisor: { ms: '2.1 ms', output: '{ "status": "completed", "brief_ready": true, "audit_logged": true }' },
}

const LIVE_FEED_SAMPLES = [
  { ts: '13:58:02', flow: '185.220.101.47 → 10.0.4.18:443', tag: 'DoS Hulk', crit: true },
  { ts: '13:58:04', flow: '10.0.3.14 → 172.16.0.44:443', tag: 'Benign TLS', crit: false },
  { ts: '13:58:07', flow: '91.203.66.19 → 10.0.2.10:22', tag: 'SSH-Patator', crit: true },
]

const COMPARISON_ROWS = [
  { category: 'Detection & AI', feature: 'Detection Engine', traditional: 'Static signatures & thresholds', neuroshield: 'XGBoost + CIC-IDS2017 ML' },
  { category: 'Detection & AI', feature: 'Prediction Explainability', traditional: 'Opaque alert codes', neuroshield: 'On-demand SHAP attributions' },
  { category: 'Detection & AI', feature: 'Threat Investigation', traditional: 'Manual log correlation', neuroshield: '7-Agent LangGraph pipeline' },
  { category: 'Governance & Ops', feature: 'MITRE ATT&CK® Mapping', traditional: 'Manual analyst lookup', neuroshield: 'Automated technique mapping' },
  { category: 'Governance & Ops', feature: 'Response Governance', traditional: 'Unverified auto-blocking', neuroshield: 'Human-in-the-loop simulation' },
  { category: 'Governance & Ops', feature: 'Infrastructure Footprint', traditional: 'Heavy SIEM / paid cluster', neuroshield: 'Zero-cost free-tier cloud ready' },
]

export default function LandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [activeNav, setActiveNav] = useState('Platform')
  const [activeScenarioId, setActiveScenarioId] = useState('dos')
  const [activeAgentIdx, setActiveAgentIdx] = useState(6)
  const [containedMap, setContainedMap] = useState<Record<string, boolean>>({})
  const [capTab, setCapTab] = useState<'agents' | 'shap' | 'replay' | 'soar'>('agents')
  const [selectedAgentNode, setSelectedAgentNode] = useState('Detection')
  const [shapMode, setShapMode] = useState<'local' | 'global'>('local')
  const [replayPlaying, setReplayPlaying] = useState(true)
  const [replaySpeed, setReplaySpeed] = useState<'1x' | '2x' | '5x'>('2x')
  const [soarBlocked, setSoarBlocked] = useState(false)
  const [compFilter, setCompFilter] = useState<'All Capabilities' | 'Detection & AI' | 'Governance & Ops'>('All Capabilities')
  const [supportOpen, setSupportOpen] = useState(false)
  const [supportSent, setSupportSent] = useState(false)

  const scenario = SCENARIOS.find((s) => s.id === activeScenarioId) || SCENARIOS[0]
  const [flippedMetric, setFlippedMetric] = useState<string | null>(null)

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveScenarioId((prev) => {
        const idx = SCENARIOS.findIndex((s) => s.id === prev)
        return SCENARIOS[(idx + 1) % SCENARIOS.length].id
      })
    }, 3500)
    return () => clearInterval(timer)
  }, [])
  const isContained = Boolean(containedMap[scenario.id])

  // Sequential highlight across 7 agents when scenario changes
  useEffect(() => {
    setActiveAgentIdx(0)
    const timer = window.setInterval(() => {
      setActiveAgentIdx((prev) => {
        if (prev >= AGENTS.length - 1) {
          window.clearInterval(timer)
          return AGENTS.length - 1
        }
        return prev + 1
      })
    }, 140)
    return () => window.clearInterval(timer)
  }, [activeScenarioId])

  const filteredComparison = COMPARISON_ROWS.filter(
    (r) => compFilter === 'All Capabilities' || r.category === compFilter,
  )

  return (
    <div id="platform" className="min-h-screen bg-[#050507] text-zinc-100 selection:bg-violet-500/30 selection:text-white">
      {/* Top Telemetry Status Bar */}
      <div className="w-full border-b border-white/[0.06] bg-[#07070A] px-6 py-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              SYSTEM OPERATIONAL
            </span>
            <span className="hidden text-zinc-700 sm:inline">|</span>
            <span>XGBOOST F1: 99.63%</span>
            <span className="hidden text-zinc-700 md:inline">|</span>
            <span className="hidden md:inline">7 LANGGRAPH AGENTS ACTIVE</span>
          </div>
          <div className="flex items-center gap-3">
            <span>LATENCY: 1.59ms</span>
            <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-semibold text-violet-300">
              v2.4-PROD
            </span>
          </div>
        </div>
      </div>

      {/* Centered Clean Navbar */}
      <header className="sticky top-0 z-50 h-16 w-full overflow-hidden border-b border-white/[0.06] bg-[#050507]/85 backdrop-blur-md">
        <motion.span
          aria-hidden="true"
          initial={{ x: '-30%' }}
          animate={{ x: '230%' }}
          transition={{ duration: 4.5, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
          className="pointer-events-none absolute bottom-0 left-0 h-px w-1/3 bg-gradient-to-r from-transparent via-violet-400/90 to-transparent shadow-[0_0_12px_rgba(139,92,246,0.8)]"
        />
        <div className="flex h-full w-full items-center justify-between px-6 lg:px-10">
          <Link to="/" className="flex items-center gap-2.5">
            <NeuroShieldLogo size="md" showWordmark subtitle="Explainable SOC AI" />
          </Link>

          <nav className="hidden items-center gap-8 text-[15px] font-medium text-white/90 drop-shadow-[0_0_8px_rgba(255,255,255,0.22)] md:flex">
            {[
              { label: 'Capabilities', href: '#capabilities' },
              { label: 'Live Console', href: '#sandbox' },
              { label: 'Architecture', href: '#architecture' },
              { label: 'Comparison', href: '#comparison' },
            ].map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => setActiveNav(item.label)}
                className={`transition-all duration-150 ${
                  activeNav === item.label
                    ? 'text-white drop-shadow-[0_0_10px_rgba(139,92,246,0.65)]'
                    : 'hover:text-white hover:drop-shadow-[0_0_8px_rgba(139,92,246,0.45)]'
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <button
              type="button"
              onClick={() => {
                setSupportSent(false)
                setSupportOpen(true)
              }}
              className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-sm font-medium text-sky-300 transition-colors hover:bg-sky-500/20 hover:text-sky-200"
            >
              Contact Support
            </button>
            <Link
              to="/login"
              className="px-3 py-2 text-sm font-medium text-zinc-300 transition-colors hover:text-white"
            >
              Sign In
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-[0_0_20px_rgba(124,58,237,0.35)] transition-all hover:from-violet-500 hover:to-indigo-500"
            >
              Get Started
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((p) => !p)}
            className="grid h-9 w-9 place-items-center rounded-md border border-white/[0.08] bg-[#111114] text-zinc-300 md:hidden"
            aria-label="Toggle navigation"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-white/[0.06] bg-[#09090B] px-6 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm text-zinc-300">
              <a href="#sandbox" onClick={() => setMobileOpen(false)}>Live Sandbox</a>
              <a href="#capabilities" onClick={() => setMobileOpen(false)}>Capabilities</a>
              <a href="#architecture" onClick={() => setMobileOpen(false)}>Architecture</a>
              <a href="#comparison" onClick={() => setMobileOpen(false)}>Comparison</a>
              <Link
                to="/login"
                className="mt-2 rounded-md bg-zinc-100 py-2.5 text-center text-sm font-semibold text-zinc-950"
              >
                Launch Dashboard
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Centered Hero Section */}
      <main className="mx-auto w-full max-w-[1640px] px-6 lg:px-10">
        <section className="py-14 text-center lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="mx-auto max-w-4xl"
          >
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-violet-500/10 px-3.5 py-1 text-xs font-medium text-violet-300">
              <span>Explainable Multi-Agent Cyber Defense</span>
              <span className="text-zinc-600">•</span>
              <span className="text-emerald-400">CIC-IDS2017 Verified</span>
            </div>

            <h1 className="font-sans text-5xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl lg:leading-[1.06]">
              AI-Driven{' '}
              <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-cyan-400 bg-clip-text text-transparent">
                Explainable
              </span>{' '}
              Cyber Defense
            </h1>

            <p className="mx-auto mt-6 max-w-3xl text-base leading-relaxed text-zinc-400 sm:text-lg">
              Unified machine-learning intrusion detection, on-demand SHAP feature attribution,
              seven-agent LangGraph investigation, and human-approved response simulation.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-cyan-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_0_28px_rgba(124,58,237,0.35)] transition-all hover:opacity-95"
              >
                Launch Enterprise Console
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#sandbox"
                className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#111114] px-6 py-3 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/[0.04]"
              >
                &gt;_ Explore Live Demo
              </a>
            </div>
          </motion.div>

          {/* Ambient Hero Spotlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[740px] -translate-x-1/2 rounded-full bg-gradient-to-r from-violet-600/20 via-sky-500/15 to-emerald-500/10 blur-[110px]"
          />

          {/* 4-Column Interactive Flip Metric Cards */}
          <div className="relative mt-14 grid w-full grid-cols-1 gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                val: '99.63%',
                title: 'XGBoost F1-Score',
                sub: 'Held-out CIC-IDS2017',
                detail: 'Trained & evaluated on 454,910 held-out CIC-IDS2017 flows across 7 intrusion classes (0.11% FPR).',
              },
              {
                val: '1.59 ms',
                title: 'Inference Latency',
                sub: 'Real-time classification',
                detail: 'Compact local XGBoost model runs sub-2ms inference on CPU with zero external API blocking.',
              },
              {
                val: '7 Agents',
                title: 'LangGraph Pipeline',
                sub: 'Autonomous SOC triage',
                detail: 'Detection, SHAP, Investigation, Risk, MITRE ATT&CK, Response, and Supervisor agents.',
              },
              {
                val: 'SHAP XAI',
                title: 'Feature Attribution',
                sub: 'Local & global drivers',
                detail: 'TreeExplainer computes exact positive/negative feature deltas for every flagged network flow.',
              },
            ].map((m) => {
              const isFlipped = flippedMetric === m.title
              return (
                <button
                  key={m.title}
                  type="button"
                  onClick={() => setFlippedMetric(isFlipped ? null : m.title)}
                  className="group relative h-32 w-full text-left [perspective:1000px]"
                >
                  <div
                    className={`relative h-full w-full transition-transform duration-500 [transform-style:preserve-3d] ${
                      isFlipped ? '[transform:rotateY(180deg)]' : ''
                    }`}
                  >
                    {/* Front */}
                    <div className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D0D12]/90 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.45)] backdrop-blur-md [backface-visibility:hidden] before:pointer-events-none before:absolute before:inset-x-6 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-violet-400/40 before:to-transparent group-hover:border-violet-500/35">
                      <div>
                        <div className="font-mono text-2xl font-bold tracking-tight text-white">{m.val}</div>
                        <div className="mt-1 text-xs font-medium text-zinc-300">{m.title}</div>
                      </div>
                      <div className="flex items-center justify-between font-mono text-[11px] text-emerald-400">
                        <span>{m.sub}</span>
                        <span className="text-[10px] text-zinc-500 group-hover:text-violet-300">Flip ↻</span>
                      </div>
                    </div>

                    {/* Back */}
                    <div className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-xl border border-violet-500/40 bg-[#12121A] p-4 shadow-[0_0_24px_rgba(139,92,246,0.18)] [backface-visibility:hidden] [transform:rotateY(180deg)]">
                      <div className="font-mono text-[11px] font-semibold text-violet-300">{m.title}</div>
                      <p className="text-[11px] leading-relaxed text-zinc-300">{m.detail}</p>
                      <span className="font-mono text-[10px] text-sky-400">Click to flip back ↺</span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </section>

        {/* Interactive Security Console (macOS Window Frame) */}
        <section id="sandbox" className="relative overflow-hidden border-t border-white/[0.06] py-16">
          <motion.span
            aria-hidden="true"
            initial={{ x: '230%' }}
            animate={{ x: '-30%' }}
            transition={{ duration: 4.5, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
            className="pointer-events-none absolute top-0 left-0 h-px w-1/3 bg-gradient-to-r from-transparent via-cyan-400/90 to-transparent shadow-[0_0_12px_rgba(34,211,238,0.8)]"
          />
          <div className="mb-10 text-center">
            <h2 className="font-sans text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Interactive{' '}
              <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
                Security Console
              </span>
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Experience NeuroShield&apos;s real-time ML classification, SHAP attribution, and 7-agent triage.
            </p>
          </div>

          <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl border border-violet-500/20 bg-[#0D0D12] shadow-[0_0_80px_rgba(124,58,237,0.12)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#0A0A0E] px-5 py-3.5">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                </div>
                <span className="font-mono text-xs text-zinc-500">neuroshield://security-console</span>
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/[0.07] bg-[#111114] p-1">
                {SCENARIOS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveScenarioId(s.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      activeScenarioId === s.id
                        ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sequential 7-Agent Stepper */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-5 py-3">
              {AGENTS.map((ag, idx) => {
                const active = idx === activeAgentIdx
                const done = idx < activeAgentIdx
                return (
                  <div key={ag} className="flex items-center gap-1.5 text-xs">
                    <span
                      className={`h-1.5 w-1.5 rounded-full transition-colors ${
                        active
                          ? 'bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.8)]'
                          : done
                            ? 'bg-emerald-400'
                            : 'bg-zinc-700'
                      }`}
                    />
                    <span className={active ? 'font-semibold text-white' : 'text-zinc-400'}>{ag}</span>
                  </div>
                )
              })}
            </div>

            <div className="space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0A0A0E] px-4 py-3">
                <div>
                  <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                    Network Flow ({scenario.protocol})
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-zinc-100">
                    {scenario.flow}
                  </div>
                </div>
                <span
                  className={`rounded px-2.5 py-1 font-mono text-[11px] font-semibold ${
                    scenario.malicious
                      ? 'bg-rose-500/15 text-rose-400'
                      : 'bg-emerald-500/15 text-emerald-400'
                  }`}
                >
                  {scenario.verdict}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-white/[0.07] bg-[#0A0A0E] p-4">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                    Risk Assessment
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="font-mono text-2xl font-bold tabular-nums text-white">
                      {scenario.risk}
                      <span className="text-sm font-normal text-zinc-500">/100</span>
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        scenario.malicious
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-emerald-500/15 text-emerald-400'
                      }`}
                    >
                      {scenario.severity}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-[#0A0A0E] p-4">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                    MITRE ATT&amp;CK® Mapping
                  </div>
                  <div className="mt-2 font-mono text-xs font-medium text-cyan-300">
                    {scenario.mitre}
                  </div>
                </div>
              </div>

              {/* Center-Zero Diverging SHAP Chart */}
              <div className="rounded-xl border border-white/[0.07] bg-[#0A0A0E] p-4">
                <div className="mb-3 flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                  <span>SHAP Diverging Attribution</span>
                  <span>&larr; Benign · Risk &rarr;</span>
                </div>
                <div className="space-y-2.5">
                  {scenario.shap.map((row) => {
                    const isPos = row.value >= 0
                    const halfWidth = Math.min(48, row.pct / 2)
                    return (
                      <div key={row.feature} className="grid grid-cols-12 items-center gap-3 text-xs">
                        <span className="col-span-4 truncate font-mono text-zinc-300">
                          {row.feature}
                        </span>
                        <div className="relative col-span-6 h-2 rounded-full bg-zinc-900">
                          <div className="absolute bottom-0 left-1/2 top-0 w-px bg-zinc-700" />
                          <motion.div
                            key={`${scenario.id}-${row.feature}`}
                            initial={{ width: 0 }}
                            animate={{ width: `${halfWidth}%` }}
                            transition={{ duration: 0.4 }}
                            className={`absolute top-0 h-full rounded-full ${
                              isPos ? 'left-1/2 bg-rose-500' : 'right-1/2 bg-emerald-500'
                            }`}
                          />
                        </div>
                        <span
                          className={`col-span-2 text-right font-mono tabular-nums ${
                            isPos ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {isPos ? `+${row.value.toFixed(2)}` : row.value.toFixed(2)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0A0A0E] px-4 py-3">
                <div className="flex items-center gap-2 text-xs text-zinc-300">
                  <Shield className="h-4 w-4 text-emerald-400" />
                  <span>{scenario.action}</span>
                </div>
                {scenario.malicious && (
                  <button
                    type="button"
                    onClick={() =>
                      setContainedMap((prev) => ({ ...prev, [scenario.id]: !prev[scenario.id] }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      isContained
                        ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                        : 'bg-zinc-100 text-zinc-950 hover:bg-white'
                    }`}
                  >
                    {isContained ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>IP Rate-Limited (Audit Logged)</span>
                      </>
                    ) : (
                      <span>Approve Simulated Containment</span>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 4. Dynamic Interactive Capabilities Studio */}
        <section id="capabilities" className="border-b border-white/[0.06] px-6 py-16 lg:px-12">
          <div id="architecture" className="mb-10">
            <div className="text-[11px] font-medium uppercase tracking-wider text-sky-400">
              Interactive Capabilities Studio
            </div>
            <h2 className="mt-2 font-sans text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Explore the Architecture Live
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left 4 Cols — Tabs */}
            <div className="space-y-2 lg:col-span-4">
              {[
                {
                  id: 'agents' as const,
                  icon: Bot,
                  title: '7-Agent LangGraph Orchestration',
                  desc: 'Click any agent node to inspect its live JSON payload and execution time.',
                },
                {
                  id: 'shap' as const,
                  icon: Lightbulb,
                  title: 'On-Demand SHAP Explainability',
                  desc: 'Toggle between single-flow waterfall and global CIC-IDS2017 feature importance.',
                },
                {
                  id: 'replay' as const,
                  icon: Radio,
                  title: 'Live Dataset Replay Engine',
                  desc: 'Control playback speed (1x / 2x / 5x) and monitor benign-vs-malicious streams.',
                },
                {
                  id: 'soar' as const,
                  icon: FileText,
                  title: 'Human-Approved SOAR & Reports',
                  desc: 'Review executive incident briefs and test one-click simulated IP containment.',
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCapTab(tab.id)}
                  className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                    capTab === tab.id
                      ? 'border-white/[0.15] bg-[#111114]'
                      : 'border-white/[0.05] bg-[#0A0A0C] hover:border-white/[0.1]'
                  }`}
                >
                  <tab.icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      capTab === tab.id ? 'text-sky-400' : 'text-zinc-500'
                    }`}
                  />
                  <div>
                    <div className="text-sm font-semibold text-white">{tab.title}</div>
                    <div className="mt-1 text-xs leading-relaxed text-zinc-400">{tab.desc}</div>
                  </div>
                </button>
              ))}
            </div>

            {/* Right 8 Cols — Interactive Preview Canvas */}
            <div className="rounded-xl border border-violet-500/20 bg-[#0D0D12] p-6 shadow-[0_0_50px_rgba(124,58,237,0.08)] lg:col-span-8">
              {capTab === 'agents' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap gap-2">
                    {AGENTS.map((ag) => (
                      <button
                        key={ag}
                        type="button"
                        onClick={() => setSelectedAgentNode(ag)}
                        className={`rounded-md border px-3 py-1.5 font-mono text-xs transition-colors ${
                          selectedAgentNode === ag
                            ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                            : 'border-white/[0.07] bg-[#0A0A0C] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {ag}Agent
                      </button>
                    ))}
                  </div>
                  <div className="rounded-lg border border-white/[0.07] bg-[#0A0A0C] p-4">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-white">
                        {selectedAgentNode}Agent · Output Payload
                      </span>
                      <span className="font-mono text-emerald-400">
                        {AGENT_PAYLOADS[selectedAgentNode].ms}
                      </span>
                    </div>
                    <pre className="overflow-x-auto font-mono text-xs text-zinc-300">
                      {AGENT_PAYLOADS[selectedAgentNode].output}
                    </pre>
                  </div>
                </div>
              )}

              {capTab === 'shap' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      {shapMode === 'local' ? 'Local Flow Attribution' : 'Global CIC-IDS2017 Importance'}
                    </span>
                    <div className="flex rounded-md border border-white/[0.07] bg-[#0A0A0C] p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setShapMode('local')}
                        className={`rounded px-2.5 py-1 ${shapMode === 'local' ? 'bg-zinc-800 text-white' : 'text-zinc-400'}`}
                      >
                        Local Flow
                      </button>
                      <button
                        type="button"
                        onClick={() => setShapMode('global')}
                        className={`rounded px-2.5 py-1 ${shapMode === 'global' ? 'bg-zinc-800 text-white' : 'text-zinc-400'}`}
                      >
                        Global Model
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {(shapMode === 'local'
                      ? [
                          { f: 'fwd_packet_rate', v: '+0.42', w: '82%' },
                          { f: 'syn_flag_count', v: '+0.31', w: '64%' },
                          { f: 'flow_iat_mean', v: '-0.18', w: '38%' },
                        ]
                      : [
                          { f: 'Idle Time (s)', v: '15.2%', w: '88%' },
                          { f: 'SYN Flag Count', v: '13.8%', w: '78%' },
                          { f: 'Total Packets', v: '13.1%', w: '72%' },
                        ]
                    ).map((r) => (
                      <div key={r.f} className="grid grid-cols-12 items-center gap-3 text-xs">
                        <span className="col-span-4 font-mono text-zinc-300">{r.f}</span>
                        <div className="col-span-6 h-1.5 rounded-full bg-zinc-900">
                          <div className="h-full rounded-full bg-sky-400" style={{ width: r.w }} />
                        </div>
                        <span className="col-span-2 text-right font-mono text-zinc-200">{r.v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {capTab === 'replay' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setReplayPlaying((p) => !p)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950"
                      >
                        {replayPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        {replayPlaying ? 'Pause' : 'Resume'}
                      </button>
                      <span className="font-mono text-xs text-zinc-400">Offset: 142 / 500</span>
                    </div>
                    <div className="flex rounded-md border border-white/[0.07] bg-[#0A0A0C] p-0.5 text-xs">
                      {(['1x', '2x', '5x'] as const).map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          onClick={() => setReplaySpeed(sp)}
                          className={`rounded px-2.5 py-1 font-mono ${replaySpeed === sp ? 'bg-zinc-800 text-white' : 'text-zinc-400'}`}
                        >
                          {sp}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-white/[0.07] bg-[#0A0A0C] p-3">
                      <div className="text-[11px] text-zinc-500">Benign Stream</div>
                      <div className="mt-1 font-mono text-lg font-bold text-emerald-400">68.4%</div>
                    </div>
                    <div className="rounded-lg border border-white/[0.07] bg-[#0A0A0C] p-3">
                      <div className="text-[11px] text-zinc-500">Malicious Stream</div>
                      <div className="mt-1 font-mono text-lg font-bold text-rose-400">31.6%</div>
                    </div>
                  </div>
                </div>
              )}

              {capTab === 'soar' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-white/[0.07] bg-[#0A0A0C] p-4">
                    <div className="text-xs font-semibold text-white">Executive Incident Brief · INC-96B9</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                      Detected high-rate SYN flood from 185.220.101.47 targeting 10.0.4.18:443.
                      XGBoost confidence 99.8%, MITRE T1498 mapped. Recommended action: rate-limit
                      source IP and export audit brief.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSoarBlocked((p) => !p)}
                    className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                      soarBlocked
                        ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                        : 'bg-zinc-100 text-zinc-950 hover:bg-white'
                    }`}
                  >
                    <Activity className="h-3.5 w-3.5" />
                    {soarBlocked ? '✓ IP Block Simulated & Logged' : 'Simulate IP Block'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Interactive Comparison Matrix */}
        <section id="comparison" className="border-b border-white/[0.06] px-6 py-16 lg:px-12">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-sky-400">
                Architecture Comparison
              </div>
              <h2 className="mt-2 font-sans text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Traditional IDS vs. NeuroShield
              </h2>
            </div>

            <div className="flex rounded-md border border-white/[0.07] bg-[#111114] p-1 text-xs">
              {(['All Capabilities', 'Detection & AI', 'Governance & Ops'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCompFilter(tab)}
                  className={`rounded px-3 py-1 font-medium transition-colors ${
                    compFilter === tab ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#0A0A0C] text-xs uppercase tracking-wider text-zinc-400">
                  <th className="px-5 py-4">Capability</th>
                  <th className="px-5 py-4">Traditional IDS</th>
                  <th className="border-x border-violet-500/20 bg-violet-500/[0.06] px-5 py-4 text-violet-300">
                    NeuroShield Framework
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredComparison.map((row) => (
                  <tr
                    key={row.feature}
                    className="border-b border-white/[0.06] transition-colors hover:bg-white/[0.02] last:border-b-0"
                  >
                    <td className="px-5 py-3.5 font-medium text-zinc-200">{row.feature}</td>
                    <td className="px-5 py-3.5 text-zinc-400">
                      <span className="inline-flex items-center gap-2">
                        <X className="h-3.5 w-3.5 text-zinc-600" />
                        {row.traditional}
                      </span>
                    </td>
                    <td className="border-x border-white/[0.08] bg-[#111114] px-5 py-3.5 font-medium text-zinc-100">
                      <span className="inline-flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        {row.neuroshield}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Professional Footer */}
      <footer className="w-full border-t border-white/[0.06] bg-[#0A0A0C] px-6 py-10 lg:px-10">
        <div className="flex w-full flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div>
            <NeuroShieldLogo size="sm" showWordmark subtitle="Explainable Cybersecurity AI" />
            <p className="mt-2 max-w-md text-xs text-zinc-500">
              Enterprise-grade autonomous SOC triage, explainable ML intrusion detection, and
              human-in-the-loop response orchestration.
            </p>
          </div>
          <div className="text-xs text-zinc-500">
            &copy; {new Date().getFullYear()} NeuroShield · Built with React, FastAPI, SHAP &amp; LangGraph.
          </div>
        </div>
      </footer>

      {/* Contact Support Modal */}
      {supportOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
          onClick={() => setSupportOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-violet-500/25 bg-[#0D0D12] p-6 shadow-[0_0_60px_rgba(124,58,237,0.18)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-white">Contact NeuroShield Support</h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Enterprise SOC onboarding &amp; support ·{' '}
                  <a href="mailto:demoouser.987@gmail.com" className="text-sky-400 hover:underline">
                    demoouser.987@gmail.com
                  </a>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSupportOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.05] hover:text-white"
                aria-label="Close support modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {supportSent ? (
              <div className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
                <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-400" />
                <div className="mt-2 text-sm font-semibold text-white">Support Request Sent</div>
                <p className="mt-1 text-xs text-zinc-400">
                  Our security engineering team will respond to your inquiry shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setSupportOpen(false)}
                  className="mt-4 rounded-lg bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  const formEl = e.currentTarget
                  const emailInput = (formEl.querySelector('input[type="email"]') as HTMLInputElement | null)?.value || ''
                  const msgInput = (formEl.querySelector('textarea') as HTMLTextAreaElement | null)?.value || ''
                  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
                  try {
                    const res = await fetch(`${apiBase}/api/support/contact`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ email: emailInput, message: msgInput }),
                    })
                    if (!res.ok) throw new Error('Failed')
                    setSupportSent(true)
                  } catch {
                    window.location.href = `mailto:demoouser.987@gmail.com?subject=NeuroShield%20Support&body=${encodeURIComponent(
                      `From: ${emailInput}\n\n${msgInput}`,
                    )}`
                    setSupportSent(true)
                  }
                }}
                className="mt-5 space-y-3"
              >
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Work Email
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="analyst@company.com"
                    className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#07070A] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Message
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Describe your deployment or support question..."
                    className="mt-1 w-full rounded-lg border border-white/[0.08] bg-[#07070A] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[11px] text-zinc-500">support@neuroshield.ai</span>
                  <button
                    type="submit"
                    className="rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
                  >
                    Send Message
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
