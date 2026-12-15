import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Play,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface AgentTrace {
  name: string
  step_order: number
  status: 'pending' | 'running' | 'completed' | 'failed'
  execution_ms: number
  output: Record<string, any>
  error?: string | null
}

interface InvestigationDetail {
  id: string
  threat_id: string
  status: string
  summary: string
  llm_provider: string
  total_latency_ms: number
  created_at: string
  threat?: {
    id: string
    threat_category: string
    source_ip: string
    destination_ip: string
    severity: string
    risk_score: number
  }
  findings: {
    detection?: Record<string, any>
    investigation?: {
      correlated_events?: number
      correlated_peers?: string[]
      risk_indicators?: string[]
      flow_evidence?: Record<string, any>
    }
    risk_assessment?: {
      risk_score: number
      severity: string
      reasons: string[]
    }
    threat_intel?: {
      technique_id: string
      technique_name: string
      tactic: string
      reference: string
      confidence: string
      uncertainty: string
    }
    shap_top_features?: Array<{ label: string; shap_value: number; feature_value: number }>
  }
  recommendations: Array<{ action_type: string; title: string; rationale: string; priority: string }>
  timeline: Array<{ timestamp: string; agent: string; status: string; detail: string }>
  agents: AgentTrace[]
}

interface ThreatChoice {
  id: string
  threat_category: string
  source_ip: string
  severity: string
  investigation_status: string
}

const DEFAULT_AGENT_NAMES = [
  'DetectionAgent',
  'ExplainabilityAgent',
  'InvestigationAgent',
  'RiskAssessmentAgent',
  'ThreatIntelAgent',
  'ResponseAgent',
  'SupervisorAgent',
]

export default function InvestigationPage() {
  const { threatId } = useParams<{ threatId: string }>()
  const navigate = useNavigate()

  const [threats, setThreats] = useState<ThreatChoice[]>([])
  const [selectedThreatId, setSelectedThreatId] = useState<string>(threatId || '')
  const [investigation, setInvestigation] = useState<InvestigationDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState<'overview' | 'findings' | 'recommendations' | 'timeline' | 'history'>('overview')

  useEffect(() => {
    apiFetch<{ items: ThreatChoice[] }>('/api/threats?limit=25')
      .then((res) => {
        const clearedRaw = localStorage.getItem('neuroshield_cleared_investigation_ids')
        const clearedSet = new Set<string>(clearedRaw ? (JSON.parse(clearedRaw) as string[]) : [])
        const visible = (res.items || []).filter((item) => !clearedSet.has(item.id))
        setThreats(visible)
        if (!threatId && visible.length) {
          setSelectedThreatId(visible[0].id)
        }
      })
      .catch(() => {})
  }, [threatId])

  useEffect(() => {
    if (threatId) setSelectedThreatId(threatId)
  }, [threatId])

  const loadInvestigation = useCallback(async (id: string) => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const data = await apiFetch<InvestigationDetail>(`/api/investigations/${id}`)
      setInvestigation(data)
    } catch {
      setInvestigation(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedThreatId) {
      loadInvestigation(selectedThreatId)
    }
  }, [selectedThreatId, loadInvestigation])

  const runInvestigation = async () => {
    if (!selectedThreatId) return
    setRunning(true)
    setError('')
    try {
      await apiFetch(`/api/investigations/${selectedThreatId}`, { method: 'POST' })
      await loadInvestigation(selectedThreatId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Investigation failed')
    } finally {
      setRunning(false)
    }
  }

  const displayedAgents: AgentTrace[] = running
    ? DEFAULT_AGENT_NAMES.map((name, idx) => ({
        name,
        step_order: idx + 1,
        status: idx < 2 ? 'running' : 'pending',
        execution_ms: 0,
        output: {},
      }))
    : investigation?.agents?.length
      ? investigation.agents
      : DEFAULT_AGENT_NAMES.map((name, idx) => ({
          name,
          step_order: idx + 1,
          status: 'pending',
          execution_ms: 0,
          output: {},
        }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Multi-Agent Investigation"
        subtitle="Seven specialized LangGraph agents with deterministic evidence fallback"
      >
        <select
          value={selectedThreatId}
          onChange={(e) => {
            setSelectedThreatId(e.target.value)
            navigate(`/investigation/${e.target.value}`)
          }}
          className="max-w-xs rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
        >
          {threats.map((t) => (
            <option key={t.id} value={t.id}>
              {t.threat_category} · {(() => { const p = String(t.source_ip || '').split('.'); return p.length === 4 ? `${p[0]}.${p[1]}.xx.xx` : t.source_ip })()} ({t.severity})
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={runInvestigation}
          disabled={!selectedThreatId || running}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-background hover:bg-primary/90 disabled:opacity-60"
        >
          {running ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
          {running ? 'Running 7 Agents…' : investigation ? 'Re-Run Investigation' : 'Run 7-Agent Investigation'}
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          disabled={!investigation}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:border-primary/40 disabled:opacity-50"
        >
          Export Case PDF
        </button>

        <Link
          to="/threats"
          className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Threats
        </Link>
      </PageHeader>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-critical/30 bg-critical/10 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-critical" />
          <span>{error}</span>
        </div>
      )}

      {investigation && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/25 bg-[#0b0f19] px-5 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <span className="text-slate-400">Risk Score: </span>
              <span className="font-mono font-bold text-rose-400">
                {investigation.findings.risk_assessment?.risk_score ?? investigation.threat?.risk_score ?? 0}/100
              </span>
            </div>
            <div>
              <span className="text-slate-400">MITRE ATT&amp;CK: </span>
              <span className="rounded bg-violet-500/15 px-2 py-0.5 font-mono font-semibold text-violet-300">
                {investigation.findings.threat_intel?.technique_id || 'T1498'}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Category: </span>
              <span className="font-semibold text-white">
                {investigation.threat?.threat_category || 'Malicious Flow'}
              </span>
            </div>
          </div>
          <Link
            to="/response"
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Contain Threat
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* 7-Agent Workflow Rail */}
        <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-primary" />
              <h2 className="font-display text-base font-semibold text-foreground">Agent Workflow</h2>
            </div>
            {investigation && (
              <span className="font-mono text-[11px] text-muted-foreground">
                {investigation.total_latency_ms} ms
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            {displayedAgents.map((agent, idx) => (
              <motion.div
                key={agent.name}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.04 }}
                className="flex items-center justify-between rounded-xl border border-border bg-sidebar px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[10px] text-muted-foreground">0{agent.step_order}</span>
                  <span className="font-medium text-foreground">{agent.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  {agent.execution_ms > 0 && (
                    <span className="font-mono text-[10px] text-muted-foreground">{agent.execution_ms}ms</span>
                  )}
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase',
                      agent.status === 'completed' && 'bg-success/15 text-success',
                      agent.status === 'running' && 'animate-pulse bg-warning/15 text-warning',
                      agent.status === 'failed' && 'bg-critical/15 text-critical',
                      agent.status === 'pending' && 'bg-muted text-muted-foreground',
                    )}
                  >
                    {agent.status}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Investigation Details */}
        <div className="overflow-hidden rounded-2xl border border-border bg-card lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-sidebar px-4">
            <div className="flex">
              {(['overview', 'findings', 'recommendations', 'timeline', 'history'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'border-b-2 px-4 py-3 text-xs font-semibold capitalize transition-colors',
                    activeTab === tab
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
            {investigation && (
              <span className="rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[10px] text-muted-foreground">
                Synthesis: {investigation.llm_provider}
              </span>
            )}
          </div>

          <div className="p-6">
            {loading ? (
              <div className="grid h-64 place-items-center text-xs text-muted-foreground">
                Loading investigation…
              </div>
            ) : !investigation ? (
              <div className="py-16 text-center">
                <ShieldAlert className="mx-auto h-10 w-10 text-muted-foreground" />
                <h3 className="mt-3 font-display text-base font-semibold text-foreground">
                  No Investigation Run Yet
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Click &ldquo;Run 7-Agent Investigation&rdquo; above to execute SHAP attribution,
                  flow correlation, MITRE ATT&amp;CK mapping, and risk scoring.
                </p>
              </div>
            ) : activeTab === 'overview' ? (
              <div className="space-y-5">
                <div className="rounded-xl border border-border bg-sidebar p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Supervisor Incident Brief
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground">
                    {investigation.summary}
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-sidebar p-4 text-xs">
                    <div className="font-semibold text-foreground">Risk Assessment</div>
                    <div className="mt-2 font-mono text-2xl font-bold text-primary">
                      {investigation.findings.risk_assessment?.risk_score ?? 0}/100{' '}
                      <span className="text-xs font-semibold text-warning">
                        ({investigation.findings.risk_assessment?.severity})
                      </span>
                    </div>
                    <ul className="mt-2 space-y-1 text-muted-foreground">
                      {(investigation.findings.risk_assessment?.reasons || []).map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-border bg-sidebar p-4 text-xs">
                    <div className="font-semibold text-foreground">MITRE ATT&amp;CK Intelligence</div>
                    <div className="mt-2 font-mono text-sm font-bold text-secondary">
                      {investigation.findings.threat_intel?.technique_id} —{' '}
                      {investigation.findings.threat_intel?.technique_name}
                    </div>
                    <div className="mt-1 text-muted-foreground">
                      Tactic: {investigation.findings.threat_intel?.tactic} · Confidence:{' '}
                      {investigation.findings.threat_intel?.confidence}
                    </div>
                    <p className="mt-2 text-[11px] text-amber-300/90">
                      Uncertainty: {investigation.findings.threat_intel?.uncertainty}
                    </p>
                  </div>
                </div>
              </div>
            ) : activeTab === 'findings' ? (
              <div className="space-y-4 text-xs">
                <div className="rounded-xl border border-border bg-sidebar p-4">
                  <div className="font-semibold text-foreground">Correlated Risk Indicators</div>
                  <ul className="mt-2 space-y-1.5 text-muted-foreground">
                    {(investigation.findings.investigation?.risk_indicators || []).map((ind, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                        <span>{ind}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {investigation.findings.investigation?.flow_evidence && (
                  <div className="rounded-xl border border-border bg-sidebar p-4">
                    <div className="font-semibold text-foreground">Network Flow Evidence</div>
                    <div className="mt-2 grid grid-cols-2 gap-2 font-mono sm:grid-cols-4">
                      {Object.entries(investigation.findings.investigation.flow_evidence).map(([k, v]) => (
                        <div key={k} className="rounded-lg border border-border bg-card p-2">
                          <div className="text-[10px] text-muted-foreground">{k}</div>
                          <div className="mt-0.5 text-foreground">{String(v)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : activeTab === 'recommendations' ? (
              <div className="space-y-3">
                {investigation.recommendations.map((rec, i) => (
                  <div key={i} className="rounded-xl border border-border bg-sidebar p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">{rec.title}</span>
                      <span className="rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 font-mono text-[10px] uppercase text-warning">
                        {rec.priority}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{rec.rationale}</p>
                    <button
                      type="button"
                      onClick={() => navigate('/response')}
                      className="mt-3 text-xs font-semibold text-primary hover:underline"
                    >
                      Approve / Simulate in Response Center →
                    </button>
                  </div>
                ))}
              </div>
            ) : activeTab === 'timeline' ? (
              <div className="space-y-2.5">
                {investigation.timeline.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-3 rounded-xl border border-border bg-sidebar px-3.5 py-2.5 text-xs"
                  >
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <div>
                      <div className="font-semibold text-foreground">
                        {item.agent} · <span className="capitalize text-success">{item.status}</span>
                      </div>
                      <div className="text-muted-foreground">{item.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {activeTab === 'history' && (
              <div className="space-y-2.5">
                {threats.length > 0 && (
                  <div className="flex items-center justify-between pb-1">
                    <span className="text-[11px] text-muted-foreground">{threats.length} recorded threat(s)</span>
                    <button
                      type="button"
                      onClick={() => {
                        const prevRaw = localStorage.getItem('neuroshield_cleared_investigation_ids')
                        const prev = prevRaw ? (JSON.parse(prevRaw) as string[]) : []
                        const merged = Array.from(new Set([...prev, ...threats.map((t) => t.id)]))
                        localStorage.setItem('neuroshield_cleared_investigation_ids', JSON.stringify(merged))
                        setThreats([])
                      }}
                      className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-400 transition-colors hover:bg-rose-500/20"
                    >
                      Clear History
                    </button>
                  </div>
                )}
                {threats.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No investigation history yet.</p>
                ) : (
                  threats.map((t) => {
                    const createdAt = (t as { created_at?: string }).created_at
                    return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedThreatId(t.id)
                        setActiveTab('overview')
                        navigate(`/investigation/${t.id}`)
                      }}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors',
                        t.id === selectedThreatId
                          ? 'border-primary/40 bg-primary/10'
                          : 'border-border bg-sidebar hover:border-slate-600',
                      )}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground">
                          {(t as { attack_category?: string; threat_category?: string }).attack_category || (t as { threat_category?: string }).threat_category} · <span className="font-mono text-muted-foreground">{t.source_ip}</span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                          ID: {t.id.slice(0, 8)} · Severity: {t.severity}
                          {createdAt ? ` · ${new Date(createdAt).toLocaleString()}` : ''}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-slate-300">
                        View
                      </span>
                    </button>
                    )
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
