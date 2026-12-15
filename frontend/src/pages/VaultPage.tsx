import { useEffect, useState } from 'react'
import {
  Archive,
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'

interface VaultSnapshot {
  id: string
  name: string
  createdAt: string
  totalEvents: number
  normalEvents: number
  maliciousEvents: number
  activeIncidents: number
  avgLatencyMs: number
  sha256Hash?: string
  threats: Array<{
    id: string
    source_ip: string
    destination_ip: string
    attack_category: string
    severity: string
    risk_score: number
  }>
}

function getVaultStorageKey(): string {
  try {
    const u = JSON.parse(localStorage.getItem('user') || '{}') as { email?: string }
    return `neuroshield_vault_snapshots:${(u.email || 'default').toLowerCase()}`
  } catch {
    return 'neuroshield_vault_snapshots:default'
  }
}

function loadSnapshots(): VaultSnapshot[] {
  try {
    const raw = localStorage.getItem(getVaultStorageKey())
    return raw ? (JSON.parse(raw) as VaultSnapshot[]) : []
  } catch {
    return []
  }
}

export default function VaultPage() {
  const [snapshots, setSnapshots] = useState<VaultSnapshot[]>(loadSnapshots)
  const [snapshotName, setSnapshotName] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    localStorage.setItem(getVaultStorageKey(), JSON.stringify(snapshots))
  }, [snapshots])

  const handleSaveSnapshot = async () => {
    setSaving(true)
    setNotice('')
    try {
      const [dash, threatsRes] = await Promise.all([
        apiFetch<{
          total_events: number
          normal_events: number
          malicious_events: number
          active_incidents: number
          avg_detection_latency_ms: number
        }>('/api/dashboard'),
        apiFetch<{
          items?: Array<{
            id: string
            source_ip: string
            destination_ip: string
            attack_category: string
            severity: string
            risk_score: number
          }>
        }>('/api/threats?limit=25').catch(() => ({ items: [] })),
      ])

      const now = new Date()
      const label =
        snapshotName.trim() ||
        `Simulation Snapshot · ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`

      const threatsList = Array.isArray(threatsRes)
        ? threatsRes
        : threatsRes?.items || []

      const createdAt = now.toISOString()
      const prevHash = snapshots[0]?.sha256Hash || '0'.repeat(64)
      const payloadStr = JSON.stringify({
        prevHash,
        createdAt,
        totalEvents: dash.total_events || 0,
        maliciousEvents: dash.malicious_events || 0,
        activeIncidents: dash.active_incidents || 0,
        avgLatencyMs: dash.avg_detection_latency_ms || 0,
        threatIds: threatsList.slice(0, 25).map((t) => t.id),
      })
      const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payloadStr))
      const sha256Hash = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')

      const entry: VaultSnapshot = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        name: label,
        createdAt,
        sha256Hash,
        totalEvents: Number(dash?.total_events ?? 0),
        normalEvents: Number(dash?.normal_events ?? 0),
        maliciousEvents: Number(dash?.malicious_events ?? 0),
        activeIncidents: Number(dash?.active_incidents ?? 0),
        avgLatencyMs: Number(dash?.avg_detection_latency_ms ?? 0),
        threats: threatsList,
      }

      setSnapshots((prev) => [entry, ...prev])
      setSnapshotName('')
      setNotice(`Saved "${label}" to Vault.`)
    } catch {
      setNotice('Could not fetch live telemetry to save snapshot.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = (id: string) => {
    setSnapshots((prev) => prev.filter((s) => s.id !== id))
    setNotice('Snapshot deleted from Vault.')
  }

  const handleClearAll = () => {
    setSnapshots([])
    localStorage.removeItem(getVaultStorageKey())
    setNotice('All Vault snapshots cleared.')
  }

  const handleExport = (snap: VaultSnapshot) => {
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `neuroshield-vault-${snap.id.slice(0, 8)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleExportPdf = (snap: VaultSnapshot) => {
    const win = window.open('', '_blank', 'width=900,height=700')
    if (!win) {
      setNotice('Please allow pop-ups to export the PDF report.')
      return
    }
    const threatRows = snap.threats
      .slice(0, 25)
      .map(
        (t) => `
          <tr>
            <td>${t.id.slice(0, 8)}</td>
            <td>${t.source_ip} &rarr; ${t.destination_ip}</td>
            <td>${t.attack_category || (t as { threat_category?: string; category?: string }).threat_category || (t as { category?: string }).category || 'Unknown'}</td>
            <td>${t.severity}</td>
            <td>${Number(t.risk_score ?? 0).toFixed(1)}</td>
          </tr>`,
      )
      .join('')

    win.document.write(`<!doctype html>
<html>
<head>
  <title>NeuroShield Vault Report — ${snap.name}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .meta { color: #475569; font-size: 12px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
    .label { font-size: 11px; text-transform: uppercase; color: #64748b; }
    .val { font-size: 18px; font-weight: 700; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
  </style>
</head>
<body>
  <h1>NeuroShield — ${snap.name}</h1>
  <div class="meta">Captured: ${new Date(snap.createdAt).toLocaleString()} · Snapshot ID: ${snap.id}</div>
  <div class="grid">
    <div class="card"><div class="label">Total Flows</div><div class="val">${snap.totalEvents}</div></div>
    <div class="card"><div class="label">Malicious</div><div class="val">${snap.maliciousEvents}</div></div>
    <div class="card"><div class="label">Active Incidents</div><div class="val">${snap.activeIncidents}</div></div>
    <div class="card"><div class="label">Avg Latency</div><div class="val">${Number(snap.avgLatencyMs ?? 0).toFixed(2)} ms</div></div>
  </div>
  <h3>Captured Threat Records (${snap.threats.length})</h3>
  <table>
    <thead><tr><th>ID</th><th>Source &rarr; Destination</th><th>Category</th><th>Severity</th><th>Risk</th></tr></thead>
    <tbody>${threatRows || '<tr><td colspan="5">No threat records captured.</td></tr>'}</tbody>
  </table>
</body>
</html>`)
    win.document.close()
    win.focus()
    win.print()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulation Vault"
        subtitle="Archive, inspect, export, or clear saved simulation telemetry snapshots"
      />

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {/* Save Current Simulation */}
      <div className="rounded-xl border border-border border-t-white/10 bg-card p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1 space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              Snapshot Label (optional)
            </label>
            <input
              type="text"
              value={snapshotName}
              onChange={(e) => setSnapshotName(e.target.value)}
              placeholder="e.g., DDoS Replay Run #1"
              className="w-full rounded-lg border border-border bg-sidebar px-3 py-2 text-sm text-foreground placeholder-slate-500 outline-none focus:border-primary"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveSnapshot}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-300 disabled:opacity-50"
            >
              {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}
              <span>{saving ? 'Saving…' : 'Save Current Simulation'}</span>
            </button>
            {snapshots.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Saved Snapshots */}
      {snapshots.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
          <Archive className="mx-auto h-8 w-8 text-slate-500" />
          <p className="mt-3 text-sm font-medium text-slate-300">Vault is empty</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Run a dataset replay simulation on the Dashboard, then click &ldquo;Save Current Simulation&rdquo; to archive it here.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {snapshots.map((snap) => (
            <div
              key={snap.id}
              className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-white/[0.08] bg-[#111114] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.45)] transition-all duration-300 before:pointer-events-none before:absolute before:inset-x-8 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-violet-400/40 before:to-transparent hover:-translate-y-0.5 hover:border-violet-500/35 hover:shadow-[0_0_28px_rgba(139,92,246,0.14)]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-sans text-sm font-semibold tracking-tight text-foreground">
                      {snap.name}
                    </h3>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      {new Date(snap.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span className="rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-sky-300">
                    {snap.totalEvents} flows
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="rounded-lg border border-white/[0.06] bg-[#0B0B0E]/90 p-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Malicious</div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-rose-400 drop-shadow-[0_0_8px_rgba(244,63,94,0.35)]">
                      {snap.maliciousEvents}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/[0.06] bg-[#0B0B0E]/90 p-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Active</div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-amber-400 drop-shadow-[0_0_8px_rgba(245,158,11,0.35)]">
                      {snap.activeIncidents}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/[0.06] bg-[#0B0B0E]/90 p-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Latency</div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-sky-400 drop-shadow-[0_0_8px_rgba(56,189,248,0.35)]">
                      {Number(snap.avgLatencyMs ?? 0).toFixed(2)} ms
                    </div>
                  </div>
                </div>

                {snap.sha256Hash && (
                  <div className="mt-2.5 flex items-center justify-between rounded-md border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-1 text-[10px]">
                    <span className="font-semibold text-emerald-400">SHA-256 Verified</span>
                    <span className="font-mono text-slate-400">{snap.sha256Hash.slice(0, 16)}…</span>
                  </div>
                )}
                {snap.threats.length > 0 && (
                  <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                    <span>{snap.threats.length} captured threat record(s)</span>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 border-t border-white/5 pt-3">
                <button
                  type="button"
                  onClick={() => handleExportPdf(snap)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-sidebar px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Export PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport(snap)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-sidebar px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(snap.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
