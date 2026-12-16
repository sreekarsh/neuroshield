import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Download, FileSpreadsheet, FileText, RefreshCw } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { apiDownload, apiFetch } from '@/lib/api'

interface ReportItem {
  id: string
  threat_id?: string | null
  report_name: string
  report_type: 'pdf' | 'csv'
  generated_at: string
  created_by?: string
  download_url: string
}

export default function ReportsPage() {
  const [reports, setReports] = useState<ReportItem[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState<'pdf' | 'csv' | null>(null)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | 'pdf' | 'csv'>('all')
  const [error, setError] = useState('')

  const fetchReports = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await apiFetch<ReportItem[]>('/api/reports')
      setReports(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchReports()
  }, [fetchReports])

  const generateReport = async (reportType: 'pdf' | 'csv') => {
    setGenerating(reportType)
    setError('')
    try {
      const res = await apiFetch<{ report_id: string; report_name: string; download_url: string }>(
        '/api/reports/generate',
        {
          method: 'POST',
          body: JSON.stringify({ report_type: reportType }),
        },
      )
      await fetchReports()
      await apiDownload(res.download_url, res.report_name)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate report')
    } finally {
      setGenerating(null)
    }
  }

  const filtered = reports.filter((r) => {
    const matchesSearch = !search.trim() || r.report_name.toLowerCase().includes(search.toLowerCase())
    const matchesType = typeFilter === 'all' || r.report_type === typeFilter
    return matchesSearch && matchesType
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Investigation Reports"
        subtitle="Generate and download database-backed PDF and CSV security reports"
      >
        <button
          type="button"
          onClick={() => generateReport('csv')}
          disabled={generating !== null}
          className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:border-primary/40 disabled:opacity-50"
        >
          <FileSpreadsheet className="h-4 w-4 text-success" />
          {generating === 'csv' ? 'Generating CSV…' : 'Export CSV Report'}
        </button>
        <button
          type="button"
          onClick={() => generateReport('pdf')}
          disabled={generating !== null}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-background hover:bg-primary/90 disabled:opacity-50"
        >
          <FileText className="h-4 w-4" />
          {generating === 'pdf' ? 'Generating PDF…' : 'Generate PDF Report'}
        </button>
      </PageHeader>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-critical/30 bg-critical/10 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-critical" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Total Reports</div>
          <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">{reports.length}</div>
        </div>
        <div className="rounded-xl border border-cyan-500/20 bg-[#111114] p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-cyan-300/80">PDF Forensic Reports</div>
          <div className="mt-1 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
            {reports.filter((r) => r.report_type === 'pdf').length}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-500/20 bg-[#111114] p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-emerald-300/80">CSV Data Exports</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-300 tabular-nums">
            {reports.filter((r) => r.report_type === 'csv').length}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-sidebar px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Search reports…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs text-foreground"
            />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | 'pdf' | 'csv')}
              className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs text-foreground"
            >
              <option value="all">All Types</option>
              <option value="pdf">PDF</option>
              <option value="csv">CSV</option>
            </select>
          </div>
          <button
            type="button"
            onClick={fetchReports}
            className="rounded-lg border border-border bg-card p-2 text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="divide-y divide-border">
          {loading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">Loading reports…</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              No reports generated yet. Click &ldquo;Generate PDF Report&rdquo; or &ldquo;Export CSV Report&rdquo;.
            </div>
          ) : (
            filtered.map((rep) => (
              <div
                key={rep.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-background/40"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-foreground">{rep.report_name}</span>
                    <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-primary">
                      {rep.report_type}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Generated {new Date(rep.generated_at).toLocaleString()} · by {rep.created_by || 'analyst'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => apiDownload(rep.download_url, rep.report_name)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-sidebar px-3.5 py-2 text-xs font-semibold text-primary hover:border-primary/40"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
