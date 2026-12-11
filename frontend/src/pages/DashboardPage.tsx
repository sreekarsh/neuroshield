import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Square,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import DashboardThreatDrawer, {
  MITRE_MAP,
  type DashboardThreatRow,
} from '@/components/dashboard/DashboardThreatDrawer'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface DashboardResponse {
  range: string
  total_events: number
  normal_events: number
  malicious_events: number
  active_incidents: number
  critical_threats: number
  resolved_incidents: number
  avg_detection_latency: number
  model_performance: {
    model_name: string
    model_version: string
    accuracy?: number
    f1_score?: number
    false_positive_rate?: number
  }
  threat_distribution: Array<{ name: string; count: number }>
  severity_distribution: Array<{ name: string; count: number }>
  activity_series: Array<{ label: string; normal: number; malicious: number }>
  recent_threats: DashboardThreatRow[]
}

interface AgentStatusRow {
  name: string
  status: string
  execution_ms: number
  last_execution: string | null
}

interface ReplayEvent {
  prediction_id: string
  threat_id?: string | null
  source_ip: string
  destination_ip: string
  protocol: string
  threat_category: string
  is_malicious: boolean
  severity: string
  risk_score: number
  created_at: string
}

const PIE_COLORS = ['#38BDF8', '#818CF8', '#F59E0B', '#EF4444', '#10B981', '#64748B']

const SEVERITY_COLORS: Record<string, string> = {
  Critical: '#EF4444',
  High: '#F59E0B',
  Medium: '#3B82F6',
  Low: '#64748B',
}

const SEVERITY_BADGE: Record<string, string> = {
  Critical: 'border-critical/30 bg-critical/10 text-critical',
  High: 'border-warning/30 bg-warning/10 text-warning',
  Medium: 'border-blue-500/30 bg-blue-500/10 text-blue-400',
  Low: 'border-slate-600/40 bg-slate-800/60 text-slate-300',
}

function formatLatency(ms: number): string {
  if (ms > 0 && ms < 1) return '< 1 ms'
  return `${ms.toFixed(ms >= 10 ? 0 : 1)} ms`
}

export default function DashboardPage() {
  const navigate = useNavigate()
  const [range, setRange] = useState<'24h' | '7d' | '30d'>('24h')
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [agents, setAgents] = useState<AgentStatusRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Chart interactive legend
  const [showNormal, setShowNormal] = useState(true)
  const [showMalicious, setShowMalicious] = useState(true)

  // Live Network Monitoring (Dataset Replay) + Auto-Containment
  const [replayState, setReplayState] = useState<'stopped' | 'running' | 'paused'>('stopped')
  const [replaySpeed, setReplaySpeed] = useState<number>(1)
  const [replayOffset, setReplayOffset] = useState<number>(0)
  const [replayFeed, setReplayFeed] = useState<ReplayEvent[]>([])
  const [autoContain, setAutoContain] = useState<boolean>(false)
  const [activeAgentIdx, setActiveAgentIdx] = useState<number>(0)
  const [soarNotice, setSoarNotice] = useState<string>('')
  const offsetRef = useRef<number>(0)

  // Recent Threats table filters + Investigation Drawer
  const [threatSearch, setThreatSearch] = useState('')
  const [sevFilter, setSevFilter] = useState<'All' | 'Critical' | 'High'>('All')
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Completed'>('All')
  const [selectedThreat, setSelectedThreat] = useState<DashboardThreatRow | null>(null)

  const loadDashboard = useCallback(async () => {
    try {
      setError('')
      const [dash, agentRes] = await Promise.all([
        apiFetch<DashboardResponse>(`/api/dashboard?range_key=${range}`),
        apiFetch<{ agents: AgentStatusRow[] }>('/api/agents/status'),
      ])
      setData(dash)
      setAgents(agentRes.agents || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard metrics')
    } finally {
      setLoading(false)
    }
  }, [range])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  // Animate active agent highlight during replay
  useEffect(() => {
    if (replayState !== 'running') return
    const t = setInterval(() => {
      setActiveAgentIdx((prev) => (prev + 1) % 7)
    }, 650)
    return () => clearInterval(t)
  }, [replayState])

  const triggerReplayTick = useCallback(async () => {
    try {
      const res = await apiFetch<{ next_offset: number; events: ReplayEvent[] }>(
        `/api/datasets/replay?offset=${offsetRef.current}&count=2`,
        { method: 'POST' },
      )
      offsetRef.current = res.next_offset
      setReplayOffset(res.next_offset)
      setReplayFeed((prev) => [...res.events, ...prev].slice(0, 8))

      let containedCount = 0
      if (autoContain) {
        for (const ev of res.events) {
          if (ev.is_malicious && ev.risk_score > 95 && ev.threat_id) {
            try {
              const app = await apiFetch<{ action_id: string }>(`/api/responses/${ev.threat_id}/approve`, {
                method: 'POST',
                body: JSON.stringify({ action_type: 'ip_restriction' }),
              })
              await apiFetch(`/api/responses/${app.action_id}/simulate`, {
                method: 'POST',
                body: JSON.stringify({ action_type: 'ip_restriction' }),
              })
              containedCount += 1
            } catch {
              // ignore individual auto-contain error
            }
          }
        }
      }

      await loadDashboard()
      if (containedCount > 0) {
        setSoarNotice(`Auto-Contained ${containedCount} high-risk (>95) threat(s)`)
        setTimeout(() => setSoarNotice(''), 4000)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dataset replay tick failed')
      setReplayState('paused')
    }
  }, [autoContain, loadDashboard])

  useEffect(() => {
    if (replayState !== 'running') return
    const intervalMs = Math.max(1200, Math.round(4000 / replaySpeed))
    const timer = setInterval(() => {
      triggerReplayTick()
    }, intervalMs)
    return () => clearInterval(timer)
  }, [replayState, replaySpeed, triggerReplayTick])

  const handleContainThreat = (
    threat: DashboardThreatRow,
    actionLabel: string,
    nextStatus: 'Blocked' | 'Resolved',
  ) => {
    setData((prev) => {
      if (!prev) return prev
      const wasActive = prev.recent_threats.some(
        (t) => t.id === threat.id && t.investigation_status !== 'completed',
      )
      return {
        ...prev,
        active_incidents: Math.max(0, prev.active_incidents - (wasActive ? 1 : 0)),
        resolved_incidents: prev.resolved_incidents + 1,
        recent_threats: prev.recent_threats.map((t) =>
          t.id === threat.id
            ? { ...t, investigation_status: 'completed', status: nextStatus }
            : t,
        ),
      }
    })
    setSelectedThreat((prev) =>
      prev && prev.id === threat.id
        ? { ...prev, investigation_status: 'completed', status: nextStatus }
        : prev,
    )
    setSoarNotice(`${actionLabel} applied to ${threat.source_ip} · Incident marked Completed`)
    setTimeout(() => setSoarNotice(''), 4500)
  }

  const totalThreatsInDonut = useMemo(
    () => (data?.threat_distribution || []).reduce((sum, item) => sum + item.count, 0),
    [data],
  )

  const filteredThreats = useMemo(() => {
    const rows = data?.recent_threats || []
    const q = threatSearch.trim().toLowerCase()
    return rows.filter((t) => {
      const matchesQuery =
        !q ||
        t.id.toLowerCase().includes(q) ||
        t.source_ip.toLowerCase().includes(q) ||
        t.destination_ip.toLowerCase().includes(q) ||
        t.threat_category.toLowerCase().includes(q)
      const matchesSev = sevFilter === 'All' || t.severity === sevFilter
      const invNorm = (t.investigation_status || '').toLowerCase()
      const matchesStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Pending' && invNorm !== 'completed') ||
        (statusFilter === 'Completed' && invNorm === 'completed')
      return matchesQuery && matchesSev && matchesStatus
    })
  }, [data, threatSearch, sevFilter, statusFilter])

  const hasActiveIncidents = (data?.active_incidents ?? 0) > 0

  const kpis = [
    {
      label: 'Total Flows Analyzed',
      value: data?.total_events ?? 0,
      sub: `${data?.normal_events ?? 0} normal · ${data?.malicious_events ?? 0} malicious`,
      icon: Activity,
      tone: 'text-primary bg-primary/10 border-primary/25',
      glow: false,
    },
    {
      label: 'Active Incidents',
      value: data?.active_incidents ?? 0,
      sub: `${data?.critical_threats ?? 0} critical severity`,
      icon: ShieldAlert,
      tone: 'text-critical bg-critical/10 border-critical/25',
      glow: hasActiveIncidents,
    },
    {
      label: 'Resolved / Contained',
      value: data?.resolved_incidents ?? 0,
      sub: 'Human-verified workflow',
      icon: CheckCircle2,
      tone: 'text-success bg-success/10 border-success/25',
      glow: false,
    },
    {
      label: 'Avg Detection Latency',
      value: `${(data?.avg_detection_latency ?? 0).toFixed(2)} ms`,
      sub: `${data?.model_performance.model_name || 'ML'} · F1 ${
        data?.model_performance.f1_score ? (data.model_performance.f1_score * 100).toFixed(1) + '%' : 'N/A'
      }`,
      icon: Clock,
      tone: 'text-secondary bg-secondary/10 border-secondary/25',
      glow: false,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security Operations Dashboard"
        subtitle="Real-time database telemetry, ML classification metrics, and simulated dataset replay"
      >
        <select
          value={range}
          onChange={(e) => setRange(e.target.value as '24h' | '7d' | '30d')}
          className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground"
        >
          <option value="24h">Last 24 Hours</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>

        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </PageHeader>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-critical/30 bg-critical/10 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-critical" />
          <span>{error}</span>
        </div>
      )}

      {soarNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-4 py-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span>{soarNotice}</span>
        </div>
      )}

      {/* Dataset Replay Control Bar + Auto-Containment Toggle */}
      <div className="rounded-xl border border-border border-t-white/10 bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
              <Radio className={cn('h-5 w-5', replayState === 'running' && 'animate-pulse')} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-sans text-sm font-semibold tracking-tight text-foreground">
                  Live Network Monitoring
                </h2>
                <span className="rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-warning">
                  Dataset Replay · Simulation
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Replaying bounded rows from <span className="font-mono">demo_flows.csv</span> (offset{' '}
                <span className="font-mono tabular-nums">{replayOffset}</span>). Not sniffing external interfaces.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Auto-Contain SOAR-Lite Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={autoContain}
              onClick={() => setAutoContain((prev) => !prev)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                autoContain
                  ? 'border-success/40 bg-success/10 text-success'
                  : 'border-border bg-sidebar text-muted-foreground hover:text-foreground',
              )}
            >
              <span
                className={cn(
                  'relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors',
                  autoContain ? 'bg-success' : 'bg-slate-700',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 h-3 w-3 rounded-full bg-white transition-transform',
                    autoContain ? 'translate-x-3.5' : 'translate-x-0.5',
                  )}
                />
              </span>
              <span>Auto-Contain High Risk (&gt; 95)</span>
            </button>

            {replayState !== 'running' ? (
              <button
                type="button"
                onClick={() => {
                  setReplayState('running')
                  triggerReplayTick()
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-background hover:bg-primary/90"
              >
                <Play className="h-3.5 w-3.5" />
                {replayState === 'paused' ? 'Resume' : 'Start Simulation'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setReplayState('paused')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-warning/40 bg-warning/15 px-3.5 py-2 text-xs font-semibold text-warning"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </button>
            )}

            {replayState !== 'stopped' && (
              <button
                type="button"
                onClick={() => setReplayState('stopped')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-sidebar px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
            )}

            <select
              value={replaySpeed}
              onChange={(e) => setReplaySpeed(Number(e.target.value))}
              aria-label="Replay speed"
              className="rounded-lg border border-border bg-sidebar px-2.5 py-2 font-mono text-xs text-foreground"
            >
              <option value={1}>1x (4s)</option>
              <option value={2}>2x (2s)</option>
              <option value={3}>3x (1.3s)</option>
            </select>

            <button
              type="button"
              onClick={() => navigate('/vault')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/20"
              title="Archive current simulation telemetry to Vault"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Save to Vault</span>
            </button>
          </div>
        </div>

        {replayFeed.length > 0 && (
          <div className="mt-4 grid gap-2 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-4">
            {replayFeed.slice(0, 4).map((ev) => (
              <div
                key={ev.prediction_id}
                className="rounded-lg border border-border bg-sidebar/80 px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-foreground">{ev.threat_category}</span>
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                      ev.is_malicious ? 'bg-critical/15 text-critical' : 'bg-success/15 text-success',
                    )}
                  >
                    {ev.severity}
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[11px] tabular-nums text-muted-foreground">
                  {ev.source_ip} → {ev.destination_ip} ({ev.protocol})
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* KPI Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-xl border border-border bg-card" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((card) => (
            <div
              key={card.label}
              className={cn(
                'rounded-xl border border-border border-t-white/10 bg-card p-5 transition-shadow',
                card.glow && 'border-critical/40 shadow-[0_0_24px_rgba(239,68,68,0.12)]',
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{card.label}</span>
                <div className={cn('grid h-9 w-9 place-items-center rounded-lg border', card.tone)}>
                  <card.icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 font-sans text-2xl font-bold tracking-tight tabular-nums text-foreground">
                {card.value}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">{card.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Area Chart */}
        <div className="rounded-xl border border-border border-t-white/10 bg-card p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-foreground">
                Normal vs. Malicious Network Activity
              </h3>
              <p className="text-xs text-muted-foreground">Aggregated from persisted flow predictions</p>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowNormal((p) => !p)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 transition-opacity',
                  showNormal ? 'border-border bg-sidebar text-slate-200' : 'border-border/40 opacity-45',
                )}
              >
                <span className="h-2 w-2 rounded-full bg-success" />
                Normal Traffic
              </button>
              <button
                type="button"
                onClick={() => setShowMalicious((p) => !p)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 transition-opacity',
                  showMalicious ? 'border-border bg-sidebar text-slate-200' : 'border-border/40 opacity-45',
                )}
              >
                <span className="h-2 w-2 rounded-full bg-critical" />
                Malicious Traffic
              </button>
              <Cpu className="ml-1 hidden h-4 w-4 text-primary sm:block" />
            </div>
          </div>

          <div className="h-64">
            {data && data.activity_series.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.activity_series}>
                  <CartesianGrid
                    vertical={false}
                    stroke="rgba(148, 163, 184, 0.1)"
                    strokeDasharray="3 3"
                  />
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(11, 17, 32, 0.9)',
                      backdropFilter: 'blur(8px)',
                      borderColor: '#1E293B',
                      borderRadius: '10px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                  />
                  {showNormal && (
                    <Area
                      type="monotone"
                      dataKey="normal"
                      name="Normal Traffic"
                      stroke="#10B981"
                      strokeWidth={2}
                      fill="#10B981"
                      fillOpacity={0.15}
                    />
                  )}
                  {showMalicious && (
                    <Area
                      type="monotone"
                      dataKey="malicious"
                      name="Malicious Traffic"
                      stroke="#EF4444"
                      strokeWidth={2}
                      fill="#EF4444"
                      fillOpacity={0.15}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-xs text-muted-foreground">
                Analyze a flow or start Dataset Replay to populate time-series telemetry.
              </div>
            )}
          </div>
        </div>

        {/* Threat & Severity Breakdown */}
        <div className="rounded-xl border border-border border-t-white/10 bg-card p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-foreground">
                Threat &amp; Severity Breakdown
              </h3>
              <p className="text-xs text-muted-foreground">Attack categories &amp; semantic severity</p>
            </div>
            <Shield className="h-4 w-4 text-secondary" />
          </div>

          <div className="grid gap-4 sm:grid-cols-12">
            {/* Donut + Right-side Legend */}
            <div className="flex items-center gap-3 sm:col-span-7">
              <div className="h-48 w-36 shrink-0">
                {data && data.threat_distribution.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.threat_distribution}
                        dataKey="count"
                        nameKey="name"
                        innerRadius={36}
                        outerRadius={58}
                        paddingAngle={3}
                      >
                        {data.threat_distribution.map((entry, idx) => (
                          <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'rgba(11, 17, 32, 0.92)',
                          borderColor: '#1E293B',
                          borderRadius: '8px',
                          color: '#F1F5F9',
                          fontSize: '11px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="grid h-full place-items-center text-xs text-muted-foreground">No threats</div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                {(data?.threat_distribution || []).map((item, idx) => {
                  const pct = totalThreatsInDonut > 0 ? Math.round((item.count / totalThreatsInDonut) * 100) : 0
                  return (
                    <div key={item.name} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        <span className="truncate text-slate-300">{item.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Semantic Severity Bar Chart */}
            <div className="h-48 sm:col-span-5">
              {data && data.severity_distribution.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.severity_distribution}>
                    <CartesianGrid
                      vertical={false}
                      stroke="rgba(148, 163, 184, 0.1)"
                      strokeDasharray="3 3"
                    />
                    <XAxis dataKey="name" stroke="#94A3B8" fontSize={10} />
                    <YAxis stroke="#94A3B8" fontSize={10} allowDecimals={false} width={26} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(11, 17, 32, 0.92)',
                        borderColor: '#1E293B',
                        borderRadius: '8px',
                        color: '#F1F5F9',
                        fontSize: '11px',
                      }}
                    />
                    <Bar dataKey="count" radius={[5, 5, 0, 0]}>
                      {data.severity_distribution.map((entry) => (
                        <Cell key={entry.name} fill={SEVERITY_COLORS[entry.name] || '#38BDF8'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-xs text-muted-foreground">No severity</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 7-Agent Pipeline Visualizer with Flow Arrows */}
      <div className="rounded-xl border border-border border-t-white/10 bg-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <h3 className="font-display text-base font-semibold text-foreground">
              Multi-Agent Investigation Pipeline
            </h3>
          </div>
          <span className="font-mono text-xs text-muted-foreground">LangGraph Orchestration</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          {agents.map((ag, idx) => {
            const isRunningThis = replayState === 'running' && idx === activeAgentIdx
            return (
              <Fragment key={ag.name}>
                <div
                  className={cn(
                    'min-w-[125px] flex-1 rounded-lg border bg-sidebar p-3 text-xs transition-all',
                    isRunningThis
                      ? 'animate-pulse border-primary/70 shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                      : 'border-border',
                  )}
                >
                  <div className="truncate font-semibold text-foreground">{ag.name.replace('Agent', '')}</div>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 font-sans text-[11px] font-semibold uppercase tracking-[0.08em]',
                        isRunningThis
                          ? 'bg-primary/15 text-primary'
                          : ag.status === 'completed'
                            ? 'bg-success/15 text-success'
                            : ag.status === 'failed'
                              ? 'bg-critical/15 text-critical'
                              : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {isRunningThis ? 'running' : ag.status}
                    </span>
                    <span className="whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground">
                      {formatLatency(ag.execution_ms)}
                    </span>
                  </div>
                </div>
                {idx < agents.length - 1 && (
                  <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-600 lg:block" />
                )}
              </Fragment>
            )
          })}
        </div>
      </div>

      {/* Recent Threats Table with Search, Quick Filters, MITRE ATT&CK®, and Risk Bar */}
      <div className="overflow-hidden rounded-xl border border-border border-t-white/10 bg-card">
        <div className="flex flex-col justify-between gap-3 border-b border-border px-5 py-4 lg:flex-row lg:items-center">
          <div>
            <h3 className="font-display text-base font-semibold text-foreground">Recent Threats</h3>
            <p className="text-xs text-muted-foreground">
              Click <strong>View Details</strong> to inspect SHAP attribution &amp; SOAR containment
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={threatSearch}
                onChange={(e) => setThreatSearch(e.target.value)}
                placeholder="Filter ID or IP…"
                className="w-44 rounded-lg border border-border bg-sidebar py-1.5 pl-8 pr-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center rounded-lg border border-border bg-sidebar p-0.5 text-[11px]">
              {(['All', 'Critical', 'High'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSevFilter(sev)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium transition-colors',
                    sevFilter === sev ? 'bg-card text-primary' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {sev}
                </button>
              ))}
            </div>

            <div className="flex items-center rounded-lg border border-border bg-sidebar p-0.5 text-[11px]">
              {(['All', 'Pending', 'Completed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium transition-colors',
                    statusFilter === st ? 'bg-card text-primary' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-sidebar text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Threat ID</th>
                <th className="px-4 py-3">Source → Destination</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">MITRE ATT&amp;CK®</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Risk Score</th>
                <th className="px-4 py-3">Investigation</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredThreats.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    No threats match the current filters.
                  </td>
                </tr>
              ) : (
                filteredThreats.map((t) => {
                  const mitre = MITRE_MAP[t.threat_category] || { id: 'T1498', name: 'Anomaly' }
                  const isCompleted = (t.investigation_status || '').toLowerCase() === 'completed'
                  return (
                    <tr key={t.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono tabular-nums text-primary">{t.id.slice(0, 8)}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-foreground">
                        {t.source_ip} → {t.destination_ip}
                      </td>
                      <td className="px-4 py-3 font-semibold text-foreground">{t.threat_category}</td>
                      <td className="px-4 py-3">
                        <span
                          title={mitre.name}
                          className="rounded border border-secondary/30 bg-secondary/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-secondary"
                        >
                          {mitre.id}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                            SEVERITY_BADGE[t.severity] || 'border-border text-muted-foreground',
                          )}
                        >
                          {t.severity}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={cn(
                                'h-full rounded-full',
                                t.risk_score >= 85
                                  ? 'bg-critical'
                                  : t.risk_score >= 65
                                    ? 'bg-warning'
                                    : 'bg-primary',
                              )}
                              style={{ width: `${Math.min(100, t.risk_score)}%` }}
                            />
                          </div>
                          <span className="font-mono font-bold tabular-nums text-foreground">
                            {t.risk_score}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize',
                            isCompleted
                              ? 'border-success/30 bg-success/10 text-success'
                              : 'border-warning/30 bg-warning/10 text-warning',
                          )}
                        >
                          {isCompleted ? 'Completed' : 'Pending'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedThreat(t)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-sidebar px-2.5 py-1 text-xs font-medium text-primary hover:border-primary/40"
                        >
                          View Details
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Threat Investigation Drawer */}
      <DashboardThreatDrawer
        threat={selectedThreat}
        onClose={() => setSelectedThreat(null)}
        onContain={handleContainThreat}
      />
    </div>
  )
}
