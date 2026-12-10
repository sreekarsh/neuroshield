import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  Pause,
  Play,
  Radio,
  RefreshCw,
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
  recent_threats: Array<{
    id: string
    prediction_id: string
    source_ip: string
    destination_ip: string
    threat_category: string
    severity: string
    risk_score: number
    confidence_score: number
    investigation_status: string
    status: string
    created_at: string
  }>
}

interface AgentStatusRow {
  name: string
  status: string
  execution_ms: number
  last_execution: string | null
}

interface ReplayEvent {
  prediction_id: string
  source_ip: string
  destination_ip: string
  protocol: string
  threat_category: string
  is_malicious: boolean
  severity: string
  risk_score: number
  created_at: string
}

const PIE_COLORS = ['#22D3EE', '#8B5CF6', '#F59E0B', '#EF4444', '#10B981', '#60A5FA']

const SEVERITY_BADGE: Record<string, string> = {
  Critical: 'border-critical/30 bg-critical/10 text-critical',
  High: 'border-warning/30 bg-warning/10 text-warning',
  Medium: 'border-primary/30 bg-primary/10 text-primary',
  Low: 'border-success/30 bg-success/10 text-success',
}

export default function DashboardPage() {
  const navigate = useNavigate()
  const [range, setRange] = useState<'24h' | '7d' | '30d'>('24h')
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [agents, setAgents] = useState<AgentStatusRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Live Network Monitoring (Dataset Replay)
  const [replayState, setReplayState] = useState<'stopped' | 'running' | 'paused'>('stopped')
  const [replaySpeed, setReplaySpeed] = useState<number>(1)
  const [replayOffset, setReplayOffset] = useState<number>(0)
  const [replayFeed, setReplayFeed] = useState<ReplayEvent[]>([])
  const offsetRef = useRef<number>(0)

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

  const triggerReplayTick = useCallback(async () => {
    try {
      const res = await apiFetch<{ next_offset: number; events: ReplayEvent[] }>(
        `/api/datasets/replay?offset=${offsetRef.current}&count=2`,
        { method: 'POST' },
      )
      offsetRef.current = res.next_offset
      setReplayOffset(res.next_offset)
      setReplayFeed((prev) => [...res.events, ...prev].slice(0, 8))
      loadDashboard()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dataset replay tick failed')
      setReplayState('paused')
    }
  }, [loadDashboard])

  useEffect(() => {
    if (replayState !== 'running') return
    const intervalMs = Math.max(1200, Math.round(4000 / replaySpeed))
    const timer = setInterval(() => {
      triggerReplayTick()
    }, intervalMs)
    return () => clearInterval(timer)
  }, [replayState, replaySpeed, triggerReplayTick])

  const kpis = [
    {
      label: 'Total Flows Analyzed',
      value: data?.total_events ?? 0,
      sub: `${data?.normal_events ?? 0} normal · ${data?.malicious_events ?? 0} malicious`,
      icon: Activity,
      tone: 'text-primary bg-primary/10 border-primary/25',
    },
    {
      label: 'Active Incidents',
      value: data?.active_incidents ?? 0,
      sub: `${data?.critical_threats ?? 0} critical severity`,
      icon: ShieldAlert,
      tone: 'text-critical bg-critical/10 border-critical/25',
    },
    {
      label: 'Resolved / Contained',
      value: data?.resolved_incidents ?? 0,
      sub: 'Human-verified workflow',
      icon: CheckCircle2,
      tone: 'text-success bg-success/10 border-success/25',
    },
    {
      label: 'Avg Detection Latency',
      value: `${(data?.avg_detection_latency ?? 0).toFixed(2)} ms`,
      sub: `${data?.model_performance.model_name || 'ML'} · F1 ${
        data?.model_performance.f1_score ? (data.model_performance.f1_score * 100).toFixed(1) + '%' : 'N/A'
      }`,
      icon: Clock,
      tone: 'text-secondary bg-secondary/10 border-secondary/25',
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
          className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-foreground"
        >
          <option value="24h">Last 24 Hours</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>

        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </PageHeader>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-critical/30 bg-critical/10 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-critical" />
          <span>{error}</span>
        </div>
      )}

      {/* Dataset Replay Control Bar */}
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
              <Radio className={cn('h-5 w-5', replayState === 'running' && 'animate-pulse')} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-bold text-foreground">
                  Live Network Monitoring
                </h2>
                <span className="rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-warning">
                  Dataset Replay · Simulation
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Replays bounded rows from <span className="font-mono">demo_flows.csv</span> via REST polling
                (offset {replayOffset}). Not sniffing external network interfaces.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {replayState !== 'running' ? (
              <button
                type="button"
                onClick={() => {
                  setReplayState('running')
                  triggerReplayTick()
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-background hover:bg-primary/90"
              >
                <Play className="h-3.5 w-3.5" />
                {replayState === 'paused' ? 'Resume' : 'Start Simulation'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setReplayState('paused')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-warning/40 bg-warning/15 px-3.5 py-2 text-xs font-semibold text-warning"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </button>
            )}

            {replayState !== 'stopped' && (
              <button
                type="button"
                onClick={() => setReplayState('stopped')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-sidebar px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
            )}

            <select
              value={replaySpeed}
              onChange={(e) => setReplaySpeed(Number(e.target.value))}
              aria-label="Replay speed"
              className="rounded-xl border border-border bg-sidebar px-2.5 py-2 font-mono text-xs text-foreground"
            >
              <option value={1}>1x (4s)</option>
              <option value={2}>2x (2s)</option>
              <option value={3}>3x (1.3s)</option>
            </select>
          </div>
        </div>

        {replayFeed.length > 0 && (
          <div className="mt-4 grid gap-2 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-4">
            {replayFeed.slice(0, 4).map((ev) => (
              <div
                key={ev.prediction_id}
                className="rounded-xl border border-border bg-sidebar/80 px-3 py-2 text-xs"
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
                <div className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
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
            <div key={idx} className="h-28 animate-pulse rounded-2xl border border-border bg-card" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((card) => (
            <div key={card.label} className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{card.label}</span>
                <div className={cn('grid h-9 w-9 place-items-center rounded-xl border', card.tone)}>
                  <card.icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 font-display text-2xl font-bold text-foreground">{card.value}</div>
              <div className="mt-1 text-xs text-muted-foreground">{card.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-foreground">
                Normal vs. Malicious Network Activity
              </h3>
              <p className="text-xs text-muted-foreground">Aggregated from persisted flow predictions</p>
            </div>
            <Cpu className="h-4 w-4 text-primary" />
          </div>
          <div className="h-64">
            {data && data.activity_series.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.activity_series}>
                  <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1120',
                      borderColor: '#1E293B',
                      borderRadius: '10px',
                      color: '#F1F5F9',
                    }}
                  />
                  <Area type="monotone" dataKey="normal" stroke="#10B981" fill="#10B981" fillOpacity={0.18} />
                  <Area type="monotone" dataKey="malicious" stroke="#EF4444" fill="#EF4444" fillOpacity={0.22} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-xs text-muted-foreground">
                Analyze a flow or start Dataset Replay to populate time-series telemetry.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-foreground">Threat &amp; Severity Breakdown</h3>
              <p className="text-xs text-muted-foreground">Distribution across detected attack categories</p>
            </div>
            <Shield className="h-4 w-4 text-secondary" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="h-56">
              {data && data.threat_distribution.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.threat_distribution}
                      dataKey="count"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={70}
                      paddingAngle={3}
                    >
                      {data.threat_distribution.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1120',
                        borderColor: '#1E293B',
                        borderRadius: '10px',
                        color: '#F1F5F9',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-xs text-muted-foreground">No threats yet</div>
              )}
            </div>

            <div className="h-56">
              {data && data.severity_distribution.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.severity_distribution}>
                    <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                    <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                    <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1120',
                        borderColor: '#1E293B',
                        borderRadius: '10px',
                        color: '#F1F5F9',
                      }}
                    />
                    <Bar dataKey="count" fill="#22D3EE" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-xs text-muted-foreground">No severity data</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 7-Agent Status Strip */}
      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <h3 className="font-display text-base font-semibold text-foreground">
              Multi-Agent Investigation Pipeline Status
            </h3>
          </div>
          <span className="font-mono text-xs text-muted-foreground">LangGraph Orchestration</span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
          {agents.map((ag) => (
            <div key={ag.name} className="rounded-xl border border-border bg-sidebar p-3 text-xs">
              <div className="truncate font-semibold text-foreground">{ag.name.replace('Agent', '')}</div>
              <div className="mt-1.5 flex items-center justify-between">
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase',
                    ag.status === 'completed'
                      ? 'bg-success/15 text-success'
                      : ag.status === 'failed'
                        ? 'bg-critical/15 text-critical'
                        : 'bg-muted text-muted-foreground',
                  )}
                >
                  {ag.status}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">{ag.execution_ms.toFixed(1)}ms</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Threats Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="font-display text-base font-semibold text-foreground">Recent Threats</h3>
            <p className="text-xs text-muted-foreground">Latest detections stored in database</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/threats')}
            className="text-xs font-semibold text-primary hover:underline"
          >
            View all threats →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-sidebar text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Threat ID</th>
                <th className="px-4 py-3">Source → Destination</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Model Score</th>
                <th className="px-4 py-3">Investigation</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!data || data.recent_threats.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    No threats recorded yet. Analyze traffic on Detection or start Dataset Replay.
                  </td>
                </tr>
              ) : (
                data.recent_threats.map((t) => (
                  <tr key={t.id} className="hover:bg-background/40">
                    <td className="px-4 py-3 font-mono text-primary">{t.id.slice(0, 8)}</td>
                    <td className="px-4 py-3 font-mono text-foreground">
                      {t.source_ip} → {t.destination_ip}
                    </td>
                    <td className="px-4 py-3 font-semibold text-foreground">{t.threat_category}</td>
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
                    <td className="px-4 py-3 font-mono text-foreground">
                      {(t.confidence_score * 100).toFixed(1)}% (Risk {t.risk_score})
                    </td>
                    <td className="px-4 py-3 capitalize text-muted-foreground">{t.investigation_status}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/investigation/${t.id}`)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-sidebar px-2.5 py-1 text-xs font-medium text-primary hover:border-primary/40"
                      >
                        View Details
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
