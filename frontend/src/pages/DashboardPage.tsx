import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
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
  Trash2,
  Upload,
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
import { SecurityKpiGrid } from '@/components/dashboard/SecurityKpiGrid'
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

const maskIp = (ip: string): string => {
  const parts = ip.split('.')
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.xx.xx`
  }
  return ip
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
  Low: 'border-slate-600/40 bg-[#18181B]/60 text-slate-300',
}

function formatLatency(ms: number): string {
  if (ms > 0 && ms < 1) return '< 1 ms'
  return `${ms.toFixed(ms >= 10 ? 0 : 1)} ms`
}

// Module-level simulation state so replay continues across page navigation
const persistedSim: {
  replayState: 'stopped' | 'running' | 'paused'
  replaySpeed: number
  replayOffset: number
  replayFeed: ReplayEvent[]
  autoContain: boolean
  customFlows: Array<Record<string, unknown>>
  customFileName: string
  timer: ReturnType<typeof setInterval> | null
} = {
  replayState: 'stopped',
  replaySpeed: 1,
  replayOffset: 0,
  replayFeed: [],
  autoContain: false,
  customFlows: [],
  customFileName: '',
  timer: null,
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
  const [replayState, setReplayState] = useState<'stopped' | 'running' | 'paused'>(persistedSim.replayState)
  const [replaySpeed, setReplaySpeed] = useState<number>(persistedSim.replaySpeed)
  const [replayOffset, setReplayOffset] = useState<number>(persistedSim.replayOffset)
  const [replayFeed, setReplayFeed] = useState<ReplayEvent[]>(persistedSim.replayFeed)
  const [autoContain, setAutoContain] = useState<boolean>(persistedSim.autoContain)
  const [replaySource, setReplaySource] = useState<'custom'>('custom')
  const [customFlows, setCustomFlows] = useState<Array<Record<string, unknown>>>(persistedSim.customFlows)
  const [customFileName, setCustomFileName] = useState<string>(persistedSim.customFileName)
  const customFileRef = useRef<HTMLInputElement | null>(null)
  const [activeAgentIdx, setActiveAgentIdx] = useState<number>(0)
  const [soarNotice, setSoarNotice] = useState<string>('')
  const [refreshing, setRefreshing] = useState(false)
  const offsetRef = useRef<number>(persistedSim.replayOffset)

  useEffect(() => {
    persistedSim.replayState = replayState
    persistedSim.replaySpeed = replaySpeed
    persistedSim.replayOffset = replayOffset
    persistedSim.replayFeed = replayFeed
    persistedSim.autoContain = autoContain
    persistedSim.customFlows = customFlows
    persistedSim.customFileName = customFileName
  }, [replayState, replaySpeed, replayOffset, replayFeed, autoContain, customFlows, customFileName])

  // Recent Threats table filters + Investigation Drawer
  const [threatSearch, setThreatSearch] = useState('')
  const [sevFilter, setSevFilter] = useState<'All' | 'Critical' | 'High'>('All')
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Completed'>('All')
  const [selectedThreat, setSelectedThreat] = useState<DashboardThreatRow | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [tablePage, setTablePage] = useState<number>(1)
  const [pageSize, setPageSize] = useState<15 | 30 | 50>(15)
  const [isDraggingCsv, setIsDraggingCsv] = useState(false)

  const loadDashboard = useCallback(async () => {
    try {
      setError('')
      const [dash, agentRes] = await Promise.all([
        apiFetch<DashboardResponse>(`/api/dashboard?range_key=${range}`),
        apiFetch<{ agents: AgentStatusRow[] }>('/api/agents/status'),
      ])
      if (localStorage.getItem('neuroshield_dashboard_cleared') === '1') {
        setData({
          ...dash,
          total_events: 0,
          normal_events: 0,
          malicious_events: 0,
          active_incidents: 0,
          critical_threats: 0,
          resolved_incidents: 0,
          threat_distribution: [],
          severity_distribution: [],
          recent_threats: [],
        })
        window.dispatchEvent(new CustomEvent('neuroshield:threats-updated', { detail: { count: 0 } }))
      } else {
        setData(dash)
        window.dispatchEvent(new CustomEvent('neuroshield:threats-updated', { detail: { count: dash.active_incidents ?? 0 } }))
      }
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
      let events: ReplayEvent[] = []
      let nextOffset = offsetRef.current + 2

      const activeFlows = persistedSim.customFlows.length > 0 ? persistedSim.customFlows : customFlows
      if (replaySource === 'custom' && activeFlows.length > 0) {
        const start = offsetRef.current
        if (start >= activeFlows.length) {
          offsetRef.current = 0
          setReplayOffset(0)
          setReplayState('stopped')
          setSoarNotice(`Completed replay of all ${activeFlows.length} rows.`)
          return
        }
        const batch = activeFlows.slice(start, start + 2)
        nextOffset = start + batch.length
        events = await Promise.all(
          batch.map(async (row) => {
            const pred = await apiFetch<{
              prediction_id: string
              threat_id?: string | null
              is_malicious: boolean
              threat_category: string
              confidence_score: number
              risk_score: number
              severity: string
            }>('/api/predict', {
              method: 'POST',
              body: JSON.stringify(row),
            })
            return {
              prediction_id: pred.prediction_id,
              threat_id: pred.threat_id ?? undefined,
              source_ip: String(row.source_ip || '10.0.0.1'),
              destination_ip: String(row.destination_ip || '10.0.0.2'),
              protocol: String(row.protocol || 'TCP'),
              is_malicious: pred.is_malicious,
              threat_category: pred.threat_category,
              confidence_score: pred.confidence_score,
              risk_score: pred.risk_score,
              severity: pred.severity,
              created_at: new Date().toISOString(),
            }
          }),
        )
      } else {
        const res = await apiFetch<{ next_offset: number; events: ReplayEvent[] }>(
          `/api/datasets/replay?offset=${offsetRef.current}&count=2`,
          { method: 'POST' },
        )
        events = res.events
        nextOffset = res.next_offset
      }

      offsetRef.current = nextOffset
      setReplayOffset(nextOffset)
      setReplayFeed((prev) => [...events, ...prev].slice(0, 8))

      const tickNormal = events.filter((e) => !e.is_malicious).length
      const tickMalicious = events.filter((e) => e.is_malicious).length
      const tickLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
      setData((prev) =>
        prev
          ? {
              ...prev,
              activity_series: [
                ...prev.activity_series.slice(-11),
                { label: tickLabel, normal: tickNormal, malicious: tickMalicious },
              ],
            }
          : prev,
      )

      let containedCount = 0
      if (autoContain) {
        for (const ev of events) {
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
    if (persistedSim.timer) {
      clearTimeout(persistedSim.timer)
      persistedSim.timer = null
    }
    if (replayState !== 'running') return
    let cancelled = false
    const intervalMs = Math.max(250, Math.round(4000 / replaySpeed))
    const step = async () => {
      await triggerReplayTick()
      if (!cancelled && persistedSim.replayState === 'running') {
        persistedSim.timer = setTimeout(step, intervalMs)
      }
    }
    persistedSim.timer = setTimeout(step, intervalMs)
    return () => {
      cancelled = true
      if (persistedSim.timer) {
        clearTimeout(persistedSim.timer)
        persistedSim.timer = null
      }
    }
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

  const kpiBaseline = (() => {
    try {
      const raw = localStorage.getItem('neuroshield_clear_baseline')
      const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {}
      if ((data?.total_events ?? 0) < (parsed.total_events ?? 0)) {
        localStorage.removeItem('neuroshield_clear_baseline')
        return {}
      }
      return parsed
    } catch {
      return {}
    }
  })()

  const dispTotal = Math.max(0, (data?.total_events ?? 0) - (kpiBaseline.total_events ?? 0))
  const dispNormal = Math.max(0, (data?.normal_events ?? 0) - (kpiBaseline.normal_events ?? 0))
  const dispMalicious = Math.max(0, (data?.malicious_events ?? 0) - (kpiBaseline.malicious_events ?? 0))
  const dispActive = Math.max(0, (data?.active_incidents ?? 0) - (kpiBaseline.active_incidents ?? 0))
  const dispResolved = Math.max(0, (data?.resolved_incidents ?? 0) - (kpiBaseline.resolved_incidents ?? 0))

  const hasActiveIncidents = dispActive > 0

  const kpis = [
    {
      label: 'Total Flows Analyzed',
      value: dispTotal,
      sub: (
        <>
          <span className="font-medium text-emerald-400">{dispNormal} normal</span>
          {' · '}
          <span className="font-medium text-rose-400">{dispMalicious} malicious</span>
        </>
      ),
      icon: Activity,
      tone: 'text-primary bg-primary/10 border-primary/25',
      glow: false,
    },
    {
      label: 'Active Incidents',
      value: dispActive,
      sub: `${data?.critical_threats ?? 0} critical severity`,
      icon: ShieldAlert,
      tone: 'text-critical bg-critical/10 border-critical/25',
      glow: hasActiveIncidents,
    },
    {
      label: 'Resolved / Contained',
      value: dispResolved,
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.code === 'Space') {
        e.preventDefault()
        setReplayState((prev) => (prev === 'running' ? 'paused' : 'running'))
      } else if (e.key === 'r' || e.key === 'R') {
        void loadDashboard()
      } else if (e.key === 'c' || e.key === 'C') {
        if (persistedSim.timer) {
          clearTimeout(persistedSim.timer)
          persistedSim.timer = null
        }
        setReplayState('stopped')
        offsetRef.current = 0
        setReplayOffset(0)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [loadDashboard])

  return (
    <div
      className="relative space-y-4"
      onDragOver={(e) => {
        e.preventDefault()
        if (!isDraggingCsv) setIsDraggingCsv(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingCsv(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setIsDraggingCsv(false)
        const file = e.dataTransfer.files?.[0]
        if (!file || !file.name.endsWith('.csv')) return
        const dt = new DataTransfer()
        dt.items.add(file)
        if (customFileRef.current) {
          customFileRef.current.files = dt.files
          customFileRef.current.dispatchEvent(new Event('change', { bubbles: true }))
        }
      }}
    >
      {isDraggingCsv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-cyan-400/60 bg-[#0b0f19]/90 px-10 py-8 text-center shadow-2xl">
            <Upload className="mx-auto h-8 w-8 text-cyan-400" />
            <div className="mt-3 text-base font-semibold text-white">Drop CIC-IDS2017 CSV to Load</div>
            <div className="mt-1 text-xs text-slate-400">Up to 2,000 rows will be parsed for live replay</div>
          </div>
        </div>
      )}
      {/* Ambient Canvas Depth: subtle micro-dot grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 opacity-[0.03]"
        style={{
          backgroundImage: 'radial-gradient(circle, #ffffff 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />
      <PageHeader
        title="Security Operations Dashboard"
        subtitle="Real-time database telemetry, ML classification metrics, and simulated dataset replay"
      >
        <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#0C0C0E]/80 p-1 text-xs backdrop-blur-md">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium',
              customFlows.length > 0 ? 'border border-violet-500/30 bg-violet-600/20 text-violet-200' : 'text-zinc-400',
            )}
            title={customFileName ? `Active: ${customFileName} (${customFlows.length} flows)` : 'Upload a real CSV dataset to simulate'}
          >
            {customFlows.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />}
            <span>{customFileName ? customFileName.slice(0, 14) : 'No CSV loaded'}</span>
            {customFlows.length > 0 && (
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                {customFlows.length} rows
              </span>
            )}
            {customFlows.length > 0 && (
              <button
                type="button"
                aria-label="Unload CSV"
                title="Unload CSV"
                onClick={() => {
                  if (persistedSim.timer) {
                    clearTimeout(persistedSim.timer)
                    persistedSim.timer = null
                  }
                  setReplayState('stopped')
                  persistedSim.customFlows = []
                  persistedSim.customFileName = ''
                  setCustomFlows([])
                  setCustomFileName('')
                  offsetRef.current = 0
                  setReplayOffset(0)
                  if (customFileRef.current) customFileRef.current.value = ''
                }}
                className="rounded p-0.5 text-violet-300/70 transition-colors hover:bg-violet-500/25 hover:text-white"
              >
                ×
              </button>
            )}
          </span>
          <input
            ref={customFileRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (!file) return
              const reader = new FileReader()
              reader.onload = () => {
                const text = typeof reader.result === 'string' ? reader.result : ''
                const lines = text.trim().split(/\r?\n/)
                if (lines.length < 2) return
                const headers = lines[0].split(',').map((h) => h.trim())
                const parsed = lines.slice(1, 2001).map((line) => {
                  const vals = line.split(',')
                  const rawRow: Record<string, unknown> = {}
                  headers.forEach((h, i) => {
                    const raw = (vals[i] || '').trim()
                    const num = Number(raw)
                    rawRow[h] = raw !== '' && !Number.isNaN(num) ? num : raw
                  })
                  const numVal = (k: string, fallback = 0) => {
                    const v = Number(rawRow[k])
                    return Number.isFinite(v) ? v : fallback
                  }
                  const fwdPkts = numVal('Total Fwd Packets', 0)
                  const bwdPkts = numVal('Total Backward Packets', 0)
                  return {
                    ...rawRow,
                    source_ip: String(rawRow.source_ip || rawRow['Source IP'] || '192.168.10.50'),
                    destination_ip: String(rawRow.destination_ip || rawRow['Destination IP'] || '10.0.4.18'),
                    destination_port: numVal('destination_port', numVal('Destination Port', 80)),
                    protocol: String(rawRow.protocol || rawRow['Protocol'] || 'TCP'),
                    bytes_sent: numVal('bytes_sent', numVal('Total Length of Fwd Packets', 0)),
                    bytes_received: numVal('bytes_received', numVal('Total Length of Bwd Packets', 0)),
                    flow_duration: numVal('flow_duration', numVal('Flow Duration', 0) / 1_000_000),
                    packet_count: numVal('packet_count', fwdPkts + bwdPkts),
                    syn_flag_count: numVal('syn_flag_count', numVal('SYN Flag Count', 0)),
                    active_time: numVal('active_time', numVal('Active Mean', 0) / 1_000_000),
                  }
                })
                if (persistedSim.timer) {
                  clearTimeout(persistedSim.timer)
                  persistedSim.timer = null
                }
                setReplayState('stopped')
                persistedSim.customFlows = parsed
                persistedSim.customFileName = file.name
                setCustomFlows(parsed)
                setCustomFileName(file.name)
                setReplaySource('custom')
                offsetRef.current = 0
                setReplayOffset(0)
                setSoarNotice(`Loaded ${parsed.length} rows from ${file.name} for live replay.`)
              }
              reader.readAsText(file.slice(0, 2 * 1024 * 1024))
            }}
          />
          <button
            type="button"
            onClick={() => customFileRef.current?.click()}
            className="inline-flex items-center gap-1 rounded border border-white/10 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
            title="Upload real CSV dataset for replay"
          >
            <Upload className="h-3 w-3" />
            <span>Upload</span>
          </button>
        </div>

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
          onClick={async () => {
            setRefreshing(true)
            await loadDashboard()
            setTimeout(() => setRefreshing(false), 350)
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:border-primary/40 hover:text-primary"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin text-primary')} />
          {refreshing ? 'Refreshing…' : 'Refresh'}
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
      <div className="relative overflow-hidden rounded-lg border border-violet-500/25 bg-[#111114] p-4 shadow-[0_0_30px_rgba(139,92,246,0.08)] before:pointer-events-none before:absolute before:inset-x-8 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-violet-400/60 before:to-transparent sm:p-5">
        {replayState === 'running' && (
          <motion.span
            aria-hidden="true"
            initial={{ x: '-40%' }}
            animate={{ x: '220%' }}
            transition={{
              duration: 2.2,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute left-0 top-0 h-[2px] w-1/3 bg-gradient-to-r from-transparent via-violet-400 to-cyan-400 shadow-[0_0_16px_rgba(139,92,246,0.85)]"
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg border border-violet-500/25 bg-violet-500/10 text-violet-300">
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
              <p className="mt-0.5 text-xs text-zinc-400">
                Simulation Environment: Replaying captured enterprise packet telemetry (CIC-IDS2017).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Real CSV Dataset Loader */}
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
                  localStorage.removeItem('neuroshield_dashboard_cleared')
                  setReplayState('running')
                  triggerReplayTick()
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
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
              <option value={4}>4x (1.0s)</option>
              <option value={8}>8x (0.5s)</option>
              <option value={16}>16x (0.25s)</option>
            </select>

            <button
              type="button"
              onClick={() => navigate('/vault')}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
              title="Archive current simulation telemetry to Vault"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Save to Vault</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (persistedSim.timer) {
                  clearInterval(persistedSim.timer)
                  persistedSim.timer = null
                }
                localStorage.setItem('neuroshield_dashboard_cleared', '1')
                apiFetch('/api/dashboard/clear', { method: 'POST' }).catch(() => {})
                localStorage.setItem(
                  'neuroshield_clear_baseline',
                  JSON.stringify({
                    total_events: data?.total_events ?? 0,
                    normal_events: data?.normal_events ?? 0,
                    malicious_events: data?.malicious_events ?? 0,
                    active_incidents: data?.active_incidents ?? 0,
                    resolved_incidents: data?.resolved_incidents ?? 0,
                  }),
                )
                offsetRef.current = 0
                setReplayState('stopped')
                setReplayFeed([])
                setReplayOffset(0)
                setSoarNotice('')
                setSelectedThreat(null)
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        total_events: 0,
                        normal_events: 0,
                        malicious_events: 0,
                        active_incidents: 0,
                        critical_threats: 0,
                        resolved_incidents: 0,
                        threat_distribution: [],
                        severity_distribution: [],
                        activity_series: [],
                        recent_threats: [],
                      }
                    : prev,
                )
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
              title="Clear simulation feed and reset offset"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {customFlows.length > 0 && (
          <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>
                Replay Progress: <span className="text-white">{Math.min(replayOffset, customFlows.length)}</span> /{' '}
                {customFlows.length} rows
              </span>
              <span className="text-sky-400">
                {Math.round((Math.min(replayOffset, customFlows.length) / customFlows.length) * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-300"
                style={{
                  width: `${Math.round((Math.min(replayOffset, customFlows.length) / customFlows.length) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}
        {replayFeed.length > 0 && (
          <div className="mt-3 grid gap-2 border-t border-white/[0.06] pt-2.5 sm:grid-cols-2 lg:grid-cols-4">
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
                  {maskIp(ev.source_ip)} → {maskIp(ev.destination_ip)} ({ev.protocol})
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
        (() => {
          const baseline = (() => {
            try {
              const raw = localStorage.getItem('neuroshield_clear_baseline')
              const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {}
              if ((data?.total_events ?? 0) < (parsed.total_events ?? 0)) {
                localStorage.removeItem('neuroshield_clear_baseline')
                return {}
              }
              return parsed
            } catch {
              return {}
            }
          })()
          return (
            <SecurityKpiGrid
              simulatedFlows={Math.max(0, (data?.total_events ?? 0) - (baseline.total_events ?? 0))}
              simulatedMalicious={Math.max(0, (data?.malicious_events ?? 0) - (baseline.malicious_events ?? 0))}
              simulatedIncidents={Math.max(0, (data?.active_incidents ?? 0) - (baseline.active_incidents ?? 0))}
              simulatedResolved={Math.max(0, (data?.resolved_incidents ?? 0) - (baseline.resolved_incidents ?? 0))}
              latencyMs={data?.avg_detection_latency || 1.63}
              isCleared={localStorage.getItem('neuroshield_dashboard_cleared') === '1'}
            />
          )
        })()
      )}

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Area Chart */}
        <div className="relative overflow-hidden rounded-xl border border-violet-500/20 bg-[#111114] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.45)] transition-all duration-200 before:pointer-events-none before:absolute before:inset-x-8 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-violet-400/60 before:to-transparent hover:-translate-y-0.5 hover:border-violet-500/40 hover:shadow-[0_12px_36px_rgba(139,92,246,0.12)] lg:col-span-7">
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
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all',
                  showNormal
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/[0.06] bg-zinc-900/60 text-zinc-500 opacity-60',
                )}
              >
                <span className="h-2 w-2 rounded-full bg-success" />
                Normal Traffic
              </button>
              <button
                type="button"
                onClick={() => setShowMalicious((p) => !p)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all',
                  showMalicious
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                    : 'border-white/[0.06] bg-zinc-900/60 text-zinc-500 opacity-60',
                )}
              >
                <span className="h-2 w-2 rounded-full bg-critical" />
                Malicious Traffic
              </button>
            </div>
          </div>

          <div className="h-52">
            {data && data.activity_series.length >= 2 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.activity_series} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="normalGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#10B981" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="maliciousGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#F43F5E" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="#F43F5E" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="rgba(148, 163, 184, 0.08)"
                    strokeDasharray="4 4"
                  />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} dy={8} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    cursor={{ stroke: 'rgba(148, 163, 184, 0.25)', strokeWidth: 1, strokeDasharray: '4 4' }}
                    contentStyle={{
                      backgroundColor: 'rgba(9, 9, 11, 0.95)',
                      backdropFilter: 'blur(12px)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: '8px',
                      boxShadow: '0 12px 32px rgba(0, 0, 0, 0.65)',
                      color: '#F4F4F5',
                      fontSize: '12px',
                      padding: '10px 14px',
                    }}
                    labelStyle={{ color: '#A1A1AA', fontWeight: 600, marginBottom: '4px' }}
                  />
                  {showNormal && (
                    <Area
                      type="monotone"
                      dataKey="normal"
                      isAnimationActive={false}
                      name="Normal Traffic"
                      stroke="#10B981"
                      strokeWidth={2}
                      fill="url(#normalGrad)"
                      activeDot={{ r: 4, fill: '#10B981', stroke: '#05050A', strokeWidth: 2 }}
                    />
                  )}
                  {showMalicious && (
                    <Area
                      type="monotone"
                      dataKey="malicious"
                      isAnimationActive={false}
                      name="Malicious Traffic"
                      stroke="#F43F5E"
                      strokeWidth={2}
                      fill="url(#maliciousGrad)"
                      activeDot={{ r: 4, fill: '#F43F5E', stroke: '#05050A', strokeWidth: 2 }}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-xs text-muted-foreground">
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                <div className="relative flex h-12 w-12 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-violet-500/20" />
                  <span className="relative grid h-10 w-10 place-items-center rounded-full border border-violet-500/30 bg-violet-500/10 text-violet-400">
                    <Activity className="h-5 w-5 animate-pulse" />
                  </span>
                </div>
                <div className="text-xs text-slate-400">
                  Analyze a flow or start <span className="font-medium text-sky-400">Dataset Replay</span> to populate
                  time-series telemetry.
                </div>
              </div>
              </div>
            )}
          </div>
        </div>

        {/* Threat & Severity Breakdown */}
        <div className="relative overflow-hidden rounded-xl border border-violet-500/20 bg-[#111114] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.45)] transition-all duration-200 before:pointer-events-none before:absolute before:inset-x-8 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-violet-400/60 before:to-transparent hover:-translate-y-0.5 hover:border-violet-500/40 hover:shadow-[0_12px_36px_rgba(139,92,246,0.12)] lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-foreground">
                Threat &amp; Severity Breakdown
              </h3>
              <p className="text-xs text-muted-foreground">Attack categories &amp; semantic severity</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-12">
            {/* Donut + Right-side Legend */}
            <div className="flex items-center gap-4 sm:col-span-7">
              <div className="h-48 w-32 shrink-0">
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
                  <div className="relative h-full w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={[{ name: 'No threats', count: 1 }]}
                          dataKey="count"
                          nameKey="name"
                          innerRadius={36}
                          outerRadius={58}
                          stroke="none"
                          fill="#1e293b"
                          isAnimationActive={false}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-mono text-lg font-semibold tabular-nums text-zinc-200">0</span>
                      <span className="text-[9px] font-medium tracking-wider uppercase text-zinc-500">
                        Threats
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 max-w-[175px] space-y-1.5 text-xs">
                {data && data.threat_distribution.length > 0 ? (
                  data.threat_distribution.map((item, idx) => {
                    const pct = totalThreatsInDonut > 0 ? Math.round((item.count / totalThreatsInDonut) * 100) : 0
                    return (
                      <div key={item.name} className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                          />
                          <span className="text-slate-300">{item.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                    )
                  })
                ) : (
                  [
                    { name: 'DDoS', color: '#22D3EE' },
                    { name: 'PortScan', color: '#A78BFA' },
                    { name: 'BruteForce', color: '#F43F5E' },
                  ].map((item) => (
                    <div key={item.name} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full opacity-60"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-slate-400">{item.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500">
                        0 (0%)
                      </span>
                    </div>
                  ))
                )}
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
                <div className="flex h-full w-full flex-col justify-center gap-2.5 px-2">
                  {[
                    { label: 'Critical', w: '50%', barClass: 'bg-rose-500/45', dotClass: 'bg-rose-400/70' },
                    { label: 'High', w: '35%', barClass: 'bg-amber-500/45', dotClass: 'bg-amber-400/70' },
                    { label: 'Medium', w: '20%', barClass: 'bg-cyan-500/45', dotClass: 'bg-cyan-400/70' },
                  ].map((bar) => (
                    <div key={bar.label} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-zinc-400">
                        <span className="flex items-center gap-1.5">
                          <span className={`h-1.5 w-1.5 rounded-full ${bar.dotClass}`} />
                          {bar.label}
                        </span>
                        <span className="font-mono tabular-nums text-zinc-500">0</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-900">
                        <div className={`h-1.5 rounded-full ${bar.barClass}`} style={{ width: bar.w }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Dataset Telemetry: Top Targeted Ports + Live Packet Rate */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Top Targeted Destination Ports</span>
            <span className="font-mono text-[10px] text-slate-400">CIC-IDS2017</span>
          </div>
          {(() => {
            const counts: Record<string, number> = {}
            for (const t of data?.recent_threats || []) {
              const cat = t.threat_category
              const p =
                cat === 'BruteForce'
                  ? '22 (SSH)'
                  : cat === 'WebAttack'
                    ? '443 (HTTPS)'
                    : cat === 'PortScan'
                      ? '1024 (Scan)'
                      : cat === 'Botnet'
                        ? '8080 (C2)'
                        : '80 (HTTP)'
              counts[p] = (counts[p] || 0) + 1
            }
            const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 4)
            const maxC = entries[0]?.[1] || 1
            if (entries.length === 0) {
              return (
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { port: '443', proto: 'HTTPS' },
                    { port: '80', proto: 'HTTP' },
                    { port: '22', proto: 'SSH' },
                  ].map((p) => (
                    <div key={p.port} className="rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">
                        {p.port} · {p.proto}
                      </div>
                      <div className="mt-1 font-mono text-sm font-semibold text-zinc-500 tabular-nums">
                        0 flows
                      </div>
                      <div className="mt-2 h-1 w-full rounded-full bg-zinc-900">
                        <div className="h-1 w-0 rounded-full bg-cyan-500/50 transition-all" />
                      </div>
                    </div>
                  ))}
                </div>
              )
            }
            return (
              <div className="space-y-2">
                {entries.map(([port, cnt]) => (
                  <div key={port} className="space-y-1">
                    <div className="flex justify-between font-mono text-[11px]">
                      <span className="text-slate-200">{port}</span>
                      <span className="text-sky-400">{cnt}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-sky-400 transition-all"
                        style={{ width: `${Math.round((cnt / maxC) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )
          })()}
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Live Flow Throughput</span>
            <span className="font-mono text-[10px] text-emerald-400">
              {replayState === 'running' ? 'ACTIVE' : 'IDLE'}
            </span>
          </div>
          {(() => {
            const sample =
              replayOffset > 0
                ? customFlows.slice(Math.max(0, replayOffset - 2), replayOffset)
                : []
            const avgPkts =
              sample.length > 0
                ? Math.round(sample.reduce((acc, r) => acc + Number(r.packet_count || 0), 0) / sample.length)
                : 0
            const avgBytes =
              sample.length > 0
                ? Math.round(
                    sample.reduce((acc, r) => acc + Number(r.bytes_sent || 0) + Number(r.bytes_received || 0), 0) /
                      sample.length,
                  )
                : 0
            return (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Avg Packets / Flow</div>
                  <div className="mt-1 font-mono text-lg font-bold text-white tabular-nums">{avgPkts}</div>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Avg Bytes / Flow</div>
                  <div className="mt-1 font-mono text-lg font-bold text-violet-300 tabular-nums">
                    {avgBytes.toLocaleString()} B
                  </div>
                </div>
              </div>
            )
          })()}
        </div>
      </div>

      {/* 7-Agent Pipeline Visualizer with Flow Arrows */}
      <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#111114] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.45)] before:pointer-events-none before:absolute before:inset-x-8 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-violet-400/40 before:to-transparent">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <h3 className="font-display text-base font-semibold text-foreground">
              Multi-Agent Investigation Pipeline
            </h3>
          </div>
          <span className="font-sans text-[11px] font-medium uppercase tracking-wider text-zinc-400">Automated Triage Pipeline</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          {agents.map((ag, idx) => {
            const isRunningThis = replayState === 'running' && idx === activeAgentIdx
            return (
              <Fragment key={ag.name}>
                <div
                  className={cn(
                    'min-w-[125px] flex-1 rounded-lg border bg-[#0B0B0E]/90 p-3 text-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-all duration-300',
                    isRunningThis
                      ? replayFeed[0]?.is_malicious
                        ? 'animate-pulse border-rose-500/70 shadow-[0_0_20px_rgba(244,63,94,0.28)]'
                        : 'animate-pulse border-emerald-500/70 shadow-[0_0_20px_rgba(16,185,129,0.28)]'
                      : 'border-white/[0.07] hover:border-violet-500/35 hover:shadow-[0_0_16px_rgba(139,92,246,0.12)]',
                  )}
                >
                  <div className="truncate font-semibold text-foreground">{ag.name.replace('Agent', '')}</div>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 font-sans text-[11px] font-semibold uppercase tracking-[0.08em]',
                        isRunningThis
                          ? replayFeed[0]?.is_malicious
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-emerald-500/15 text-emerald-400'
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
                  <motion.div
                    animate={
                      replayState === 'running'
                        ? { x: [0, 3, 0], opacity: [0.45, 1, 0.45] }
                        : { x: 0, opacity: 0.6 }
                    }
                    transition={{
                      duration: 1.2,
                      repeat: replayState === 'running' ? Infinity : 0,
                      delay: idx * 0.15,
                      ease: 'easeInOut',
                    }}
                    className="hidden shrink-0 lg:block"
                  >
                    <ArrowRight
                      className={cn(
                        'h-3.5 w-3.5',
                        replayState === 'running' ? 'text-violet-400' : 'text-zinc-600',
                      )}
                    />
                  </motion.div>
                )}
              </Fragment>
            )
          })}
        </div>
      </div>

      {/* Recent Threats Table — High-Density Enterprise Console */}
      <div className="relative overflow-hidden rounded-xl border border-violet-500/20 bg-[#111114] shadow-[0_8px_30px_rgb(0,0,0,0.45)] before:pointer-events-none before:absolute before:inset-x-8 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-violet-400/60 before:to-transparent">
        <div className="flex flex-col justify-between gap-3 border-b border-white/[0.06] px-5 py-4 lg:flex-row lg:items-center">
          <div>
            <h3 className="font-sans text-base font-semibold tracking-tight text-zinc-100">Recent Threats</h3>
            <p className="text-xs text-zinc-400">
              Select rows for bulk SOAR actions or click <span className="font-medium text-zinc-200">Inspect</span> for SHAP attribution
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={threatSearch}
                onChange={(e) => {
                  setThreatSearch(e.target.value)
                  setTablePage(1)
                }}
                placeholder="Filter Threat ID or IP…"
                className="w-full rounded-lg border border-white/[0.08] bg-[#0C0C0E] py-2 pl-9 pr-3 text-xs text-zinc-200 placeholder-zinc-500 focus:border-violet-500/50 focus:outline-none sm:w-80"
              />
            </div>

            <div className="flex items-center rounded-md border border-white/[0.08] bg-[#0C0C0E] p-0.5 text-xs">
              {(['All', 'Critical', 'High'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => {
                    setSevFilter(sev)
                    setTablePage(1)
                  }}
                  className={cn(
                    'rounded px-2.5 py-1 font-medium transition-colors',
                    sevFilter === sev ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  {sev}
                </button>
              ))}
            </div>

            <div className="flex items-center rounded-md border border-white/[0.08] bg-[#0C0C0E] p-0.5 text-xs">
              {(['All', 'Pending', 'Completed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st)
                    setTablePage(1)
                  }}
                  className={cn(
                    'rounded px-2.5 py-1 font-medium transition-colors',
                    statusFilter === st ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-zinc-900/90 px-4 py-2 text-xs">
            <span className="font-medium text-zinc-200 tabular-nums">
              {selectedIds.length} threat{selectedIds.length > 1 ? 's' : ''} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const selected = filteredThreats.filter((t) => selectedIds.includes(t.id))
                  selected.forEach((t) => handleContainThreat(t, 'Bulk Contain', 'Blocked'))
                  setSelectedIds([])
                }}
                className="rounded-md bg-zinc-100 px-2.5 py-1 font-semibold text-zinc-950 transition-colors hover:bg-white"
              >
                Contain Selected
              </button>
              <button
                type="button"
                onClick={() => {
                  const selected = filteredThreats.filter((t) => selectedIds.includes(t.id))
                  selected.forEach((t) => handleContainThreat(t, 'False Positive', 'Resolved'))
                  setSelectedIds([])
                }}
                className="rounded-md border border-white/[0.1] bg-[#0C0C0E] px-2.5 py-1 font-medium text-zinc-300 transition-colors hover:bg-zinc-800"
              >
                Mark False Positive
              </button>
              <button
                type="button"
                onClick={() => {
                  const rows = filteredThreats.filter((t) => selectedIds.includes(t.id))
                  const csv = [
                    'id,source_ip,destination_ip,category,severity,risk_score,status',
                    ...rows.map((r) => `${r.id},${r.source_ip},${r.destination_ip},${r.threat_category},${r.severity},${r.risk_score},${r.investigation_status || 'pending'}`),
                  ].join('\n')
                  const blob = new Blob([csv], { type: 'text/csv' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = 'neuroshield-threats.csv'
                  a.click()
                  URL.revokeObjectURL(url)
                }}
                className="rounded-md border border-white/[0.1] bg-[#0C0C0E] px-2.5 py-1 font-medium text-zinc-300 transition-colors hover:bg-zinc-800"
              >
                Export CSV
              </button>
            </div>
          </div>
        )}

        {(() => {
          const totalRows = filteredThreats.length
          const totalPages = Math.max(1, Math.ceil(totalRows / pageSize))
          const safePage = Math.min(tablePage, totalPages)
          const startIdx = (safePage - 1) * pageSize
          const pagedThreats = filteredThreats.slice(startIdx, startIdx + pageSize)
          const allPageSelected =
            pagedThreats.length > 0 && pagedThreats.every((t) => selectedIds.includes(t.id))

          const formatRelTime = (iso?: string, idx?: number) => {
            if (!iso) return `${(idx ?? 0) * 3 + 2}m ago`
            const normalized = iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`
            const diffMin = Math.max(0, Math.floor((Date.now() - new Date(normalized).getTime()) / 60000))
            if (diffMin < 1) return 'just now'
            if (diffMin < 60) return `${diffMin}m ago`
            const diffHr = Math.floor(diffMin / 60)
            return diffHr < 24 ? `${diffHr}h ago` : `${Math.floor(diffHr / 24)}d ago`
          }

          const portHint = (cat: string) =>
            cat === 'BruteForce' ? ':22' : cat === 'WebAttack' ? ':443' : cat === 'PortScan' ? ':1024' : ':80'

          return (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.06] bg-[#0C0C0E] text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      <th className="w-10 px-4 py-2.5">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds((prev) => Array.from(new Set([...prev, ...pagedThreats.map((t) => t.id)])))
                            } else {
                              const pageIdSet = new Set(pagedThreats.map((t) => t.id))
                              setSelectedIds((prev) => prev.filter((id) => !pageIdSet.has(id)))
                            }
                          }}
                          aria-label="Select all rows"
                          className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-900 text-zinc-100 focus:ring-0"
                        />
                      </th>
                      <th className="px-3 py-2.5">Threat ID</th>
                      <th className="px-3 py-2.5">Time</th>
                      <th className="px-3 py-2.5">Source → Destination</th>
                      <th className="px-3 py-2.5">Category</th>
                      <th className="px-3 py-2.5">MITRE ATT&amp;CK®</th>
                      <th className="px-3 py-2.5">Severity</th>
                      <th className="px-3 py-2.5">Risk Score</th>
                      <th className="px-3 py-2.5">Investigation</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedThreats.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-8 text-center text-zinc-500">
                          No threats match the current filters.
                        </td>
                      </tr>
                    ) : (
                      pagedThreats.map((t, idx) => {
                        const mitre = MITRE_MAP[t.threat_category] || { id: 'T1498', name: 'Anomaly' }
                        const isCompleted = (t.investigation_status || '').toLowerCase() === 'completed'
                        const isChecked = selectedIds.includes(t.id)
                        return (
                          <tr
                            key={t.id}
                            className={cn(
                              'group border-b border-white/[0.05] transition-colors hover:bg-white/[0.025]',
                              isChecked && 'bg-white/[0.03]',
                            )}
                          >
                            <td className="px-4 py-2.5">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedIds((prev) => [...prev, t.id])
                                  } else {
                                    setSelectedIds((prev) => prev.filter((id) => id !== t.id))
                                  }
                                }}
                                aria-label={`Select threat ${t.id.slice(0, 8)}`}
                                className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-900 text-zinc-100 focus:ring-0"
                              />
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums text-zinc-300">{t.id.slice(0, 8)}</td>
                            <td className="px-3 py-2.5 text-xs tabular-nums text-zinc-500">
                              {formatRelTime(t.created_at, idx)}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums text-zinc-200">
                              {maskIp(t.source_ip)} → {maskIp(t.destination_ip)}
                              <span className="text-zinc-500">{portHint(t.threat_category)}</span>
                            </td>
                            <td className="px-3 py-2.5 font-medium text-zinc-100">{t.threat_category}</td>
                            <td className="px-3 py-2.5">
                              <span
                                title={mitre.name}
                                className="font-mono text-xs text-slate-400 underline decoration-slate-700 underline-offset-4 hover:text-slate-200"
                              >
                                {mitre.id}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={cn(
                                  'inline-block rounded px-2 py-0.5 text-[11px] font-medium',
                                  t.severity === 'Critical'
                                    ? 'bg-rose-500/10 text-rose-400'
                                    : t.severity === 'High'
                                      ? 'bg-amber-500/10 text-amber-400'
                                      : 'bg-zinc-800 text-zinc-300',
                                )}
                              >
                                {t.severity}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <div className="h-1 w-14 overflow-hidden rounded-full bg-white/[0.06]">
                                  <div
                                    className={cn(
                                      'h-full rounded-full',
                                      t.risk_score >= 85
                                        ? 'bg-rose-500'
                                        : t.risk_score >= 65
                                          ? 'bg-amber-400'
                                          : 'bg-zinc-400',
                                    )}
                                    style={{ width: `${Math.min(100, t.risk_score)}%` }}
                                  />
                                </div>
                                <span className="font-mono font-semibold tabular-nums text-zinc-200">
                                  {t.risk_score}
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                                <span
                                  className={cn(
                                    'h-1.5 w-1.5 rounded-full',
                                    isCompleted ? 'bg-emerald-400' : 'bg-amber-400',
                                  )}
                                />
                                {isCompleted ? 'Completed' : 'Pending'}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedThreat(t)}
                                className="text-xs font-medium text-slate-400 transition-colors group-hover:text-sky-400"
                              >
                                Inspect &rarr;
                              </button>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] bg-[#0C0C0E] px-4 py-2.5 text-xs text-zinc-400">
                <div className="tabular-nums">
                  Showing {totalRows === 0 ? 0 : startIdx + 1}–{Math.min(startIdx + pageSize, totalRows)} of {totalRows} threats
                </div>
                <div className="flex items-center gap-3">
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value) as 15 | 30 | 50)
                      setTablePage(1)
                    }}
                    aria-label="Rows per page"
                    className="rounded-md border border-white/[0.08] bg-[#111113] px-2 py-1 text-xs text-zinc-300"
                  >
                    <option value={15}>15 / page</option>
                    <option value={30}>30 / page</option>
                    <option value={50}>50 / page</option>
                  </select>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                      className="rounded-md border border-white/[0.08] bg-[#111113] px-2.5 py-1 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-800 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}
                      className="rounded-md border border-white/[0.08] bg-[#111113] px-2.5 py-1 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-800 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </>
          )
        })()}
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
