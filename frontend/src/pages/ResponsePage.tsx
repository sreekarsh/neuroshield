import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Play, RefreshCw, Shield, ShieldAlert, XCircle } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface ResponseRow {
  id: string
  threat_id: string
  threat_category: string
  source_ip: string
  severity: string
  action_type: string
  rationale: string
  status: 'pending' | 'approved' | 'rejected' | 'simulated'
  approved_by?: string | null
  rejection_reason?: string | null
  simulation_result?: string | null
  is_simulated: boolean
  approval_timestamp?: string | null
  simulated_at?: string | null
}

const ACTION_LABELS: Record<string, string> = {
  ip_restriction: 'Simulate IP Restriction',
  rate_limiting: 'Simulate Traffic Rate Limiting',
  endpoint_isolation: 'Simulate Endpoint Isolation',
  escalate_incident: 'Escalate Incident',
  security_notification: 'Create Security Notification',
  analyst_review: 'Mark for Analyst Review',
  block_ip: 'Simulate IP Restriction',
}

export default function ResponsePage() {
  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'rejected' | 'simulated'>('pending')
  const [responses, setResponses] = useState<ResponseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [rejectTarget, setRejectTarget] = useState<ResponseRow | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const fetchResponses = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await apiFetch<ResponseRow[]>(`/api/responses?status=${activeTab}`)
      setResponses(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load response actions')
    } finally {
      setLoading(false)
    }
  }, [activeTab])

  useEffect(() => {
    fetchResponses()
  }, [fetchResponses])

  const handleApprove = async (row: ResponseRow) => {
    setError('')
    setNotice('')
    try {
      await apiFetch(`/api/responses/${row.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ action_type: row.action_type }),
      })
      setNotice(`Approved '${ACTION_LABELS[row.action_type] || row.action_type}' for ${row.source_ip}`)
      fetchResponses()
      window.dispatchEvent(new Event('neuroshield-responses-updated'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed')
    }
  }

  const handleSimulate = async (row: ResponseRow) => {
    setError('')
    setNotice('')
    try {
      const res = await apiFetch<{ result: string }>(`/api/responses/${row.id}/simulate`, {
        method: 'POST',
        body: JSON.stringify({ action_type: row.action_type }),
      })
      setNotice(res.result)
      fetchResponses()
      window.dispatchEvent(new Event('neuroshield-responses-updated'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed')
    }
  }

  const handleConfirmReject = async () => {
    if (!rejectTarget) return
    try {
      await apiFetch(`/api/responses/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({
          action_type: rejectTarget.action_type,
          reason: rejectReason.trim() || 'Rejected after analyst review',
        }),
      })
      setRejectTarget(null)
      setRejectReason('')
      window.dispatchEvent(new Event('neuroshield-responses-updated'))
      fetchResponses()
      window.dispatchEvent(new Event('neuroshield-responses-updated'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Controlled Response Center"
        subtitle="Human-approved defensive action simulations — zero real firewall or host modifications"
      >
        <button
          type="button"
          onClick={fetchResponses}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:border-primary/40"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </PageHeader>

      <div className="flex items-center gap-3 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-xs text-amber-200">
        <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
        <span>
          <strong>Simulation Mode Only:</strong> All actions require authenticated analyst approval and run inside
          NeuroShield&apos;s simulation ledger without altering external firewalls or OS network rules.
        </span>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-critical/30 bg-critical/10 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-critical" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span>{notice}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex border-b border-border bg-sidebar">
          {(['pending', 'approved', 'rejected', 'simulated'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={cn(
                'border-b-2 px-5 py-3 text-xs font-semibold capitalize transition-colors',
                activeTab === tab
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="p-5">
          {loading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">Loading actions…</div>
          ) : responses.length === 0 ? (
            <div className="py-12 text-center">
              <Shield className="mx-auto h-10 w-10 text-muted-foreground" />
              <div className="mt-2 text-sm font-semibold text-foreground">No {activeTab} actions</div>
              <p className="mt-1 text-xs text-muted-foreground">
                Run a 7-agent investigation on a threat to populate recommended defensive actions.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {responses.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-sidebar p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {ACTION_LABELS[row.action_type] || row.action_type}
                      </span>
                      <span className="rounded bg-card px-2 py-0.5 font-mono text-[11px] text-primary">
                        {row.threat_category} · {row.source_ip}
                      </span>
                      <span className="rounded bg-warning/10 px-2 py-0.5 font-mono text-[10px] uppercase text-warning">
                        SIMULATION
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{row.rationale}</p>
                    {row.simulation_result && (
                      <p className="font-mono text-[11px] text-success">{row.simulation_result}</p>
                    )}
                    {row.approved_by && (
                      <p className="text-[11px] text-muted-foreground">Reviewed by {row.approved_by}</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] bg-[#08080C] px-2.5 py-1.5 font-mono text-[10px] text-slate-300">
                      <span className="text-sky-400">Playbook:</span>
                      <span className="truncate">iptables -A INPUT -s {row.source_ip} -j DROP</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            `# Linux iptables\niptables -A INPUT -s ${row.source_ip} -j DROP\n# UFW\nufw deny from ${row.source_ip}\n# Windows netsh\nnetsh advfirewall firewall add rule name="NeuroShield Block ${row.source_ip}" dir=in action=block remoteip=${row.source_ip}`,
                          )
                          setNotice(`Copied SOAR firewall playbooks for ${row.source_ip}`)
                        }}
                        className="ml-auto rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-200 hover:bg-white/[0.08]"
                      >
                        Copy Rules
                      </button>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {row.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleApprove(row)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-success px-3 py-2 text-xs font-semibold text-background hover:bg-success/90"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectTarget(row)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-critical/30 bg-critical/10 px-3 py-2 text-xs font-semibold text-critical hover:bg-critical/20"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </>
                    )}
                    {row.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleSimulate(row)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-background hover:bg-primary/90"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Run Simulation
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Reject Confirmation Dialog */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <h3 className="font-display text-base font-bold text-foreground">Reject Recommended Action</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Provide an analyst reason for rejecting{' '}
              <span className="font-semibold text-foreground">{rejectTarget.action_type}</span>.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Authorized internal scanner IP; false alarm."
              className="mt-3 w-full rounded-xl border border-border bg-sidebar p-3 text-xs text-foreground focus:border-primary focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-border bg-sidebar px-4 py-2 text-xs font-medium text-muted-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="rounded-xl bg-critical px-4 py-2 text-xs font-semibold text-white"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
