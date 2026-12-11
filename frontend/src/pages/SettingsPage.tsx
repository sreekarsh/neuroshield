import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  Bot,
  Brain,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  Sliders,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface HealthPayload {
  status: string
  database: string
  database_backend?: string
  model_ready: boolean
  registration_enabled: boolean
  timestamp: string
}

interface AgentRow {
  name: string
  status: string
  execution_ms: number
  last_execution?: string | null
}

interface MetricsPayload {
  model_name?: string
  model_version?: string
  dataset_source?: string
}

const AGENT_ROLES: Record<string, string> = {
  DetectionAgent: 'Executes serialized ML classification & latency measurement',
  ExplainabilityAgent: 'Computes on-demand local SHAP feature attributions',
  InvestigationAgent: 'Correlates related network flows across source/destination IPs',
  RiskAssessmentAgent: 'Calculates calibrated 0–100 risk score & severity tier',
  ThreatIntelAgent: 'Maps flow indicators to local MITRE ATT&CK knowledge base',
  ResponseAgent: 'Generates human-gated simulated mitigation recommendations',
  SupervisorAgent: 'Synthesizes structured incident brief (Gemini / deterministic fallback)',
}

const GUARDRAILS = [
  { label: 'Uvicorn Worker Pool', value: '1 worker (512 MB RAM target)' },
  { label: 'Max CSV Upload Size', value: '5 MB · 250-row chunked reader' },
  { label: 'Max Prediction Batch', value: '200 flows per request' },
  { label: 'Concurrent Investigations', value: '2 max (bounded semaphore)' },
  { label: 'API Rate Limiter', value: '120 requests / min / IP' },
  { label: 'External AI Timeout', value: '12.0s + deterministic fallback' },
  { label: 'Response Governance', value: 'Simulation-only · Human approval' },
]

export default function SettingsPage() {
  const [health, setHealth] = useState<HealthPayload | null>(null)
  const [agents, setAgents] = useState<AgentRow[]>([])
  const [modelMeta, setModelMeta] = useState<MetricsPayload | null>(null)
  const [totalEvents, setTotalEvents] = useState<number>(0)
  const [pingMs, setPingMs] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [lastChecked, setLastChecked] = useState<string>('')

  const checkDiagnostics = useCallback(async () => {
    setLoading(true)
    const t0 = performance.now()
    try {
      const [h, a, m, d] = await Promise.all([
        apiFetch<HealthPayload>('/api/health'),
        apiFetch<{ agents: AgentRow[] }>('/api/agents/status'),
        apiFetch<MetricsPayload>('/api/models/metrics').catch(() => null),
        apiFetch<{ total_events?: number }>('/api/dashboard').catch(() => ({ total_events: 0 })),
      ])
      setPingMs(Math.round(performance.now() - t0))
      setHealth(h)
      setAgents(a.agents || [])
      setModelMeta(m)
      setTotalEvents(d.total_events ?? 0)
      setLastChecked(new Date().toLocaleTimeString())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    checkDiagnostics()
  }, [checkDiagnostics])

  const isHealthy = health?.status === 'healthy'
  const dbOk = health?.database === 'connected'

  const serviceChecks = [
    {
      name: 'FastAPI REST Gateway',
      detail: pingMs !== null ? `Round-trip check ${pingMs} ms` : 'Checking…',
      ok: isHealthy,
      badge: health?.status || 'checking',
      icon: Server,
    },
    {
      name: `Database (${health?.database_backend || 'SQL'})`,
      detail: `${totalEvents} flow prediction(s) stored`,
      ok: dbOk,
      badge: health?.database || 'checking',
      icon: Database,
    },
    {
      name: 'ML Inference Artifact',
      detail: `${modelMeta?.model_name || 'XGBoost'} · ${modelMeta?.model_version || 'v1.0.0'}`,
      ok: Boolean(health?.model_ready),
      badge: health?.model_ready ? 'loaded' : 'missing',
      icon: Cpu,
    },
    {
      name: 'SHAP Explainability Engine',
      detail: 'On-demand TreeExplainer + cached global summary',
      ok: Boolean(health?.model_ready),
      badge: health?.model_ready ? 'ready' : 'unavailable',
      icon: Brain,
    },
    {
      name: 'LangGraph 7-Agent Pipeline',
      detail: `${agents.filter((ag) => ag.status === 'completed').length}/${agents.length || 7} agents completed last run`,
      ok: agents.length > 0,
      badge: agents.length > 0 ? 'active' : 'idle',
      icon: Bot,
    },
    {
      name: 'Auth & Registration Policy',
      detail: health?.registration_enabled ? 'Self-registration enabled' : 'Private demo mode (locked)',
      ok: true,
      badge: 'JWT + RBAC',
      icon: Lock,
    },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="System Settings & Diagnostics"
        subtitle="Live backend health, database engine telemetry, and free-tier operational guardrails"
      >
        {lastChecked && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5 text-primary" />
            Checked {lastChecked}
          </span>
        )}
        <button
          type="button"
          onClick={checkDiagnostics}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-background transition-colors hover:bg-primary/90 disabled:opacity-60"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          {loading ? 'Running Diagnostics…' : 'Run Health Check'}
        </button>
      </PageHeader>

      {/* Top 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>API Gateway</span>
            <Server className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2.5 flex items-center gap-2 font-display text-xl font-bold text-foreground">
            <span className={cn('h-2.5 w-2.5 rounded-full', isHealthy ? 'bg-success' : 'bg-warning')} />
            <span className="capitalize">{health?.status || 'Checking'}</span>
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {pingMs !== null ? `${pingMs} ms response` : 'Measuring latency…'}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Database Engine</span>
            <Database className="h-4 w-4 text-secondary" />
          </div>
          <div className="mt-2.5 font-display text-xl font-bold text-foreground">
            {health?.database_backend || 'SQL'}
          </div>
          <div className="mt-1 text-xs text-success">
            {dbOk ? 'Connected · Pooling active' : 'Connection error'}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>ML Classifier</span>
            <Cpu className="h-4 w-4 text-success" />
          </div>
          <div className="mt-2.5 font-display text-xl font-bold text-foreground">
            {modelMeta?.model_name || 'XGBoost'}
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {modelMeta?.model_version || 'cicids2017-v1.0.0'}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Security Posture</span>
            <ShieldCheck className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2.5 font-display text-xl font-bold text-foreground">JWT + RBAC</div>
          <div className="mt-1 text-xs text-muted-foreground">
            Self-register: {health?.registration_enabled ? 'Enabled' : 'Disabled'}
          </div>
        </div>
      </div>

      {/* Services & Free-Tier Guardrails */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <h2 className="font-display text-base font-semibold text-foreground">
                Service &amp; Pipeline Diagnostics
              </h2>
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">6 checks</span>
          </div>

          <div className="divide-y divide-border">
            {serviceChecks.map((svc) => (
              <div key={svc.name} className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-sidebar text-primary">
                    <svc.icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-foreground">{svc.name}</div>
                    <div className="text-xs text-muted-foreground">{svc.detail}</div>
                  </div>
                </div>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold uppercase',
                    svc.ok
                      ? 'border-success/25 bg-success/10 text-success'
                      : 'border-warning/25 bg-warning/10 text-warning',
                  )}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {svc.badge}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-secondary" />
            <h2 className="font-display text-base font-semibold text-foreground">
              Free-Tier Runtime Guardrails
            </h2>
          </div>
          <div className="divide-y divide-border">
            {GUARDRAILS.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span className="text-muted-foreground">{item.label}</span>
                <span className="text-right font-mono font-medium text-foreground">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 7-Agent Telemetry Grid */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-semibold text-foreground">
              7-Agent LangGraph Telemetry
            </h2>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            Last recorded execution per agent
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {agents.map((ag) => (
            <div key={ag.name} className="flex flex-col justify-between rounded-xl border border-border bg-sidebar p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">{ag.name}</span>
                  <span
                    className={cn(
                      'rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase',
                      ag.status === 'completed'
                        ? 'border-success/25 bg-success/10 text-success'
                        : ag.status === 'failed'
                          ? 'border-critical/25 bg-critical/10 text-critical'
                          : 'border-border bg-card text-muted-foreground',
                    )}
                  >
                    {ag.status}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {AGENT_ROLES[ag.name] || 'Specialized LangGraph investigation node'}
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 font-mono text-[11px] text-slate-400">
                <span>Latency: {ag.execution_ms.toFixed(2)} ms</span>
                <span>
                  {ag.last_execution ? new Date(ag.last_execution).toLocaleTimeString() : '—'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
