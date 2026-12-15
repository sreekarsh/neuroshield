import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Bot,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
  Shield,
  Sliders,
  X,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface ThreatItem {
  id: string
  prediction_id: string
  threat_category: string
  source_ip: string
  destination_ip: string
  destination_port: number
  protocol: string
  risk_score: number
  confidence_score: number
  severity: string
  investigation_status: string
  status: string
  created_at: string
}

interface ThreatDetail extends ThreatItem {
  prediction?: {
    confidence_score: number
    detection_latency_ms: number
    model_version: string
    is_malicious: boolean
  }
  flow?: Record<string, any>
  latest_investigation_id?: string | null
  response_actions?: Array<{
    id: string
    action_type: string
    status: string
    rationale: string
  }>
}

const PAGE_SIZE = 10

const SEVERITY_STYLE: Record<string, string> = {
  Critical: 'border-critical/30 bg-critical/10 text-critical',
  High: 'border-warning/30 bg-warning/10 text-warning',
  Medium: 'border-primary/30 bg-primary/10 text-primary',
  Low: 'border-success/30 bg-success/10 text-success',
}

export default function ThreatsPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<ThreatItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [severity, setSeverity] = useState('all')
  const [category, setCategory] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [days, setDays] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [selectedDetail, setSelectedDetail] = useState<ThreatDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const loadThreats = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        skip: String(page * PAGE_SIZE),
        limit: String(PAGE_SIZE),
      })
      if (severity !== 'all') params.set('severity', severity)
      if (category !== 'all') params.set('category', category)
      if (statusFilter !== 'all') params.set('status', statusFilter)
      if (days !== 'all') params.set('days', days)
      if (search.trim()) params.set('search', search.trim())

      const res = await apiFetch<{ total: number; items: ThreatItem[] }>(`/api/threats?${params.toString()}`)
      const clearedRaw = localStorage.getItem('neuroshield_cleared_threat_ids')
      const clearedSet = new Set<string>(clearedRaw ? (JSON.parse(clearedRaw) as string[]) : [])
      const visible = (res.items || []).filter((t) => !clearedSet.has(t.id))
      setItems(visible)
      setTotal(visible.length > 0 ? (res.total || visible.length) : 0)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [page, severity, category, statusFilter, days, search])

  useEffect(() => {
    loadThreats()
  }, [loadThreats])

  const openDetail = async (id: string) => {
    setDetailLoading(true)
    try {
      const detail = await apiFetch<ThreatDetail>(`/api/threats/${id}`)
      setSelectedDetail(detail)
    } catch {
      setSelectedDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Threat Center"
        subtitle="Searchable threat inventory with severity, category, date, and investigation filters"
      >
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const prevRaw = localStorage.getItem('neuroshield_cleared_threat_ids')
              const prev = prevRaw ? (JSON.parse(prevRaw) as string[]) : []
              const merged = Array.from(new Set([...prev, ...items.map((t) => t.id)]))
              localStorage.setItem('neuroshield_cleared_threat_ids', JSON.stringify(merged))
              setItems([])
              setTotal(0)
              setSelectedIds(new Set())
              window.dispatchEvent(new Event('neuroshield-threats-cleared'))
            }}
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/20"
          >
            Clear All
          </button>
        )}
      </PageHeader>

      {/* Filter Bar */}
      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search IP, category, or threat ID…"
            value={search}
            onChange={(e) => {
              setPage(0)
              setSearch(e.target.value)
            }}
            className="w-full rounded-xl border border-border bg-sidebar py-2 pl-9 pr-3 text-xs text-foreground"
          />
        </div>

        <select
          value={severity}
          onChange={(e) => {
            setPage(0)
            setSeverity(e.target.value)
          }}
          className="rounded-xl border border-border bg-sidebar px-3 py-2 text-xs text-foreground"
        >
          <option value="all">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>

        <select
          value={category}
          onChange={(e) => {
            setPage(0)
            setCategory(e.target.value)
          }}
          className="rounded-xl border border-border bg-sidebar px-3 py-2 text-xs text-foreground"
        >
          <option value="all">All Categories</option>
          <option value="DoS">DoS</option>
          <option value="DDoS">DDoS</option>
          <option value="BruteForce">BruteForce</option>
          <option value="PortScan">PortScan</option>
          <option value="WebAttack">WebAttack</option>
          <option value="Botnet">Botnet</option>
        </select>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(0)
              setStatusFilter(e.target.value)
            }}
            className="rounded-xl border border-border bg-sidebar px-2.5 py-2 text-xs text-foreground"
          >
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
            <option value="Blocked">Blocked</option>
          </select>

          <select
            value={days}
            onChange={(e) => {
              setPage(0)
              setDays(e.target.value)
            }}
            className="rounded-xl border border-border bg-sidebar px-2.5 py-2 text-xs text-foreground"
          >
            <option value="all">Any Date</option>
            <option value="1">Last 24h</option>
            <option value="7">Last 7d</option>
            <option value="30">Last 30d</option>
          </select>
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={() => {
                const prevRaw = localStorage.getItem('neuroshield_cleared_threat_ids')
                const prev = prevRaw ? (JSON.parse(prevRaw) as string[]) : []
                const merged = Array.from(new Set([...prev, ...Array.from(selectedIds)]))
                localStorage.setItem('neuroshield_cleared_threat_ids', JSON.stringify(merged))
                setItems((cur) => cur.filter((t) => !selectedIds.has(t.id)))
                setSelectedIds(new Set())
              }}
              className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/25"
            >
              Clear Selected ({selectedIds.size})
            </button>
          )}
        </div>
      </div>

      {/* MITRE ATT&CK Coverage Matrix */}
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-foreground">MITRE ATT&amp;CK® Coverage Matrix</span>
          <span className="font-mono text-[10px] text-muted-foreground">Live Threat Mapping</span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { id: 'T1498', name: 'Network DoS', cat: 'DDoS', tactic: 'Impact' },
            { id: 'T1499', name: 'Endpoint DoS', cat: 'DoS', tactic: 'Impact' },
            { id: 'T1046', name: 'Service Discovery', cat: 'PortScan', tactic: 'Discovery' },
            { id: 'T1110', name: 'Brute Force', cat: 'BruteForce', tactic: 'Credential Access' },
            { id: 'T1071', name: 'App Layer C2', cat: 'Botnet', tactic: 'C2' },
            { id: 'T1190', name: 'Exploit Public App', cat: 'WebAttack', tactic: 'Initial Access' },
          ].map((tech) => {
            const count = items.filter((t) => t.threat_category === tech.cat).length
            const active = count > 0
            return (
              <div
                key={tech.id}
                className={cn(
                  'rounded-xl border p-3 transition-colors',
                  active
                    ? 'border-rose-500/35 bg-rose-500/10'
                    : 'border-white/[0.06] bg-sidebar/60 opacity-70',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-sky-400">{tech.id}</span>
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                      active ? 'bg-rose-500/20 text-rose-300' : 'bg-white/[0.05] text-slate-400',
                    )}
                  >
                    {count}
                  </span>
                </div>
                <div className="mt-1 truncate text-xs font-medium text-foreground">{tech.name}</div>
                <div className="mt-0.5 text-[10px] text-muted-foreground">{tech.tactic}</div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Threats Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-sidebar text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all threats"
                    checked={items.length > 0 && items.every((t) => selectedIds.has(t.id))}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(new Set(items.map((t) => t.id)))
                      } else {
                        setSelectedIds(new Set())
                      }
                    }}
                    className="h-3.5 w-3.5 rounded border-border bg-background accent-primary"
                  />
                </th>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Source → Destination</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Risk / Score</th>
                <th className="px-4 py-3">Investigation</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    Loading threats…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    No threats match the current filters.
                  </td>
                </tr>
              ) : (
                items.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => openDetail(t.id)}
                    className="cursor-pointer hover:bg-background/40"
                  >
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select threat ${t.id.slice(0, 8)}`}
                        checked={selectedIds.has(t.id)}
                        onChange={(e) => {
                          setSelectedIds((prev) => {
                            const next = new Set(prev)
                            if (e.target.checked) next.add(t.id)
                            else next.delete(t.id)
                            return next
                          })
                        }}
                        className="h-3.5 w-3.5 rounded border-border bg-background accent-primary"
                      />
                    </td>
                    <td className="px-4 py-3 font-mono text-primary">{t.id.slice(0, 8)}</td>
                    <td className="px-4 py-3 font-mono text-foreground">
                      {t.source_ip} → {t.destination_ip}:{t.destination_port}
                    </td>
                    <td className="px-4 py-3 font-semibold text-foreground">{t.threat_category}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                          SEVERITY_STYLE[t.severity] || 'border-border text-muted-foreground',
                        )}
                      >
                        {t.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-foreground">
                      {t.risk_score} · {(t.confidence_score * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 capitalize text-muted-foreground">{t.investigation_status}</td>
                    <td className="px-4 py-3 text-foreground">{t.status}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openDetail(t.id)
                        }}
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        Inspect
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-border bg-sidebar px-4 py-3 text-xs text-muted-foreground">
          <span>
            Showing {items.length} of {total} threat(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-lg border border-border bg-card p-1.5 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono">
              {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-border bg-card p-1.5 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Incident Slide-Over Drawer */}
      {(selectedDetail || detailLoading) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="h-full w-full max-w-lg overflow-y-auto border-l border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-foreground">Incident Details</h2>
                <p className="font-mono text-xs text-muted-foreground">{selectedDetail?.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="rounded-lg border border-border bg-sidebar p-1.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detailLoading || !selectedDetail ? (
              <div className="py-12 text-center text-xs text-muted-foreground">Loading details…</div>
            ) : (
              <div className="mt-5 space-y-5 text-xs">
                <div className="rounded-xl border border-border bg-sidebar p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-foreground">{selectedDetail.threat_category}</span>
                    <span
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 font-semibold',
                        SEVERITY_STYLE[selectedDetail.severity],
                      )}
                    >
                      {selectedDetail.severity} · Risk {selectedDetail.risk_score}
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-muted-foreground">
                    {selectedDetail.source_ip} → {selectedDetail.destination_ip}
                  </div>
                </div>

                {selectedDetail.flow && (
                  <div className="rounded-xl border border-border bg-sidebar p-4">
                    <div className="mb-2 font-semibold text-foreground">Network Flow Evidence</div>
                    <div className="grid grid-cols-2 gap-2 font-mono">
                      {Object.entries(selectedDetail.flow).map(([k, v]) => (
                        <div key={k} className="rounded-lg bg-card px-2.5 py-1.5">
                          <span className="block text-[10px] text-muted-foreground">{k}</span>
                          <span className="text-foreground">{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate(`/explainable?predictionId=${selectedDetail.prediction_id}`)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 py-2.5 font-semibold text-primary"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    SHAP Explanation
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/investigation/${selectedDetail.id}`)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-secondary/30 bg-secondary/10 py-2.5 font-semibold text-secondary"
                  >
                    <Bot className="h-3.5 w-3.5" />
                    7-Agent Investigation
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/response')}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 font-semibold text-background"
                >
                  <Shield className="h-4 w-4" />
                  Manage Defensive Response
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
