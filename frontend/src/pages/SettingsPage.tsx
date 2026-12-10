import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Database, RefreshCw, Server, ShieldAlert } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'

interface HealthPayload {
  status: string
  database: string
  model_ready: boolean
  registration_enabled: boolean
  timestamp: string
}

interface AgentRow {
  name: string
  status: string
  execution_ms: number
}

export default function SettingsPage() {
  const [health, setHealth] = useState<HealthPayload | null>(null)
  const [agents, setAgents] = useState<AgentRow[]>([])
  const [loading, setLoading] = useState(true)

  const checkDiagnostics = useCallback(async () => {
    setLoading(true)
    try {
      const [h, a] = await Promise.all([
        apiFetch<HealthPayload>('/api/health'),
        apiFetch<{ agents: AgentRow[] }>('/api/agents/status'),
      ])
      setHealth(h)
      setAgents(a.agents || [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    checkDiagnostics()
  }, [checkDiagnostics])

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Settings & Diagnostics"
        subtitle="Live backend health, database status, and free-tier deployment readiness"
      >
        <button
          type="button"
          onClick={checkDiagnostics}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:border-primary/40"
        >
          <RefreshCw className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
          Re-check Status
        </button>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Server className="h-4 w-4 text-primary" />
            API Status
          </div>
          <div className="mt-2 flex items-center gap-2 font-display text-lg font-bold text-foreground">
            <CheckCircle2 className="h-5 w-5 text-success" />
            {health?.status || 'Unknown'}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Database className="h-4 w-4 text-secondary" />
            Database Connection
          </div>
          <div className="mt-2 font-display text-lg font-bold text-foreground">
            {health?.database || 'Checking…'}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldAlert className="h-4 w-4 text-success" />
            ML Artifact &amp; Registration
          </div>
          <div className="mt-2 text-sm font-semibold text-foreground">
            Model: {health?.model_ready ? 'Loaded' : 'Missing'} · Self-Register:{' '}
            {health?.registration_enabled ? 'Enabled' : 'Disabled'}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-display text-base font-semibold text-foreground">Active Agent Telemetry</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {agents.map((ag) => (
            <div key={ag.name} className="rounded-xl border border-border bg-sidebar p-3 text-xs">
              <div className="font-semibold text-foreground">{ag.name}</div>
              <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                Status: {ag.status} · {ag.execution_ms} ms
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
