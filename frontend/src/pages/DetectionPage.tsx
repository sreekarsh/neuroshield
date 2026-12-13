import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Bot,
  Brain,
  CheckCircle2,
  FileText,
  Shield,
  Sliders,
  Upload,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface PredictionItem {
  prediction_id: string
  threat_id?: string | null
  source_ip: string
  destination_ip: string
  destination_port?: number
  protocol: string
  is_malicious: boolean
  threat_category: string
  confidence_score: number
  detection_latency_ms: number
  risk_score: number
  severity: string
  model_version: string
  created_at: string
}

interface UploadResult {
  filename: string
  rows: number
  analyzed_count: number
  batch_limit: number
  preview: Array<Record<string, any>>
  predictions: PredictionItem[]
}

const PRESETS = {
  dos: {
    label: 'DoS Flood Sample',
    source_ip: '185.220.101.47',
    destination_ip: '10.0.4.18',
    destination_port: 80,
    protocol: 'TCP',
    bytes_sent: 62000,
    bytes_received: 850,
    flow_duration: 38.5,
    active_time: 34.0,
    idle_time: 4.5,
    packet_count: 720,
    syn_flag_count: 185,
  },
  brute: {
    label: 'SSH Brute Force Sample',
    source_ip: '91.203.66.14',
    destination_ip: '10.0.2.10',
    destination_port: 22,
    protocol: 'TCP',
    bytes_sent: 5400,
    bytes_received: 3800,
    flow_duration: 6.2,
    active_time: 5.1,
    idle_time: 1.1,
    packet_count: 68,
    syn_flag_count: 22,
  },
  normal: {
    label: 'Normal HTTPS Sample',
    source_ip: '10.0.1.42',
    destination_ip: '172.16.0.8',
    destination_port: 443,
    protocol: 'TCP',
    bytes_sent: 1650,
    bytes_received: 2800,
    flow_duration: 4.2,
    active_time: 2.8,
    idle_time: 1.4,
    packet_count: 18,
    syn_flag_count: 1,
  },
}

export default function DetectionPage() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<'csv' | 'manual'>('manual')
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [latestResult, setLatestResult] = useState<PredictionItem | null>(null)
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null)
  const [history, setHistory] = useState<PredictionItem[]>([])

  const [form, setForm] = useState({
    source_ip: PRESETS.dos.source_ip,
    destination_ip: PRESETS.dos.destination_ip,
    destination_port: PRESETS.dos.destination_port,
    protocol: PRESETS.dos.protocol,
    bytes_sent: PRESETS.dos.bytes_sent,
    bytes_received: PRESETS.dos.bytes_received,
    flow_duration: PRESETS.dos.flow_duration,
    active_time: PRESETS.dos.active_time,
    idle_time: PRESETS.dos.idle_time,
    packet_count: PRESETS.dos.packet_count,
    syn_flag_count: PRESETS.dos.syn_flag_count,
  })

  const loadHistory = useCallback(async () => {
    try {
      const rows = await apiFetch<PredictionItem[]>('/api/predictions?limit=20')
      setHistory(rows)
    } catch {
      // handled in UI if needed
    }
  }, [])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  const handleManualPredict = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await apiFetch<PredictionItem>('/api/predict', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          destination_port: Number(form.destination_port),
          bytes_sent: Number(form.bytes_sent),
          bytes_received: Number(form.bytes_received),
          flow_duration: Number(form.flow_duration),
          active_time: Number(form.active_time),
          idle_time: Number(form.idle_time),
          packet_count: Number(form.packet_count),
          syn_flag_count: Number(form.syn_flag_count),
        }),
      })
      setLatestResult(res)
      loadHistory()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prediction failed')
    } finally {
      setLoading(false)
    }
  }

  const handleCsvUpload = async () => {
    if (!csvFile) return
    setError('')
    setLoading(true)
    try {
      const fd = new FormData()
      fd.append('file', csvFile)
      const res = await apiFetch<UploadResult>('/api/datasets/upload?analyze=true', {
        method: 'POST',
        body: fd,
      })
      setUploadResult(res)
      if (res.predictions?.[0]) setLatestResult(res.predictions[0])
      loadHistory()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV upload failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Threat Detection"
        subtitle="Run real ML inference on manual network flows or bounded CIC-IDS2017 CSV datasets"
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-critical/30 bg-critical/10 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-critical" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Input Controls */}
        <div className="space-y-4 lg:col-span-7">
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border bg-card p-3">
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors',
                mode === 'manual' ? 'bg-zinc-800 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200',
              )}
            >
              <Shield className="h-3.5 w-3.5" />
              Manual Flow Entry
            </button>
            <button
              type="button"
              onClick={() => setMode('csv')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-all',
                mode === 'csv'
                  ? 'border border-white/10 bg-gradient-to-b from-white/[0.1] to-white/[0.03] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                  : 'text-slate-400 hover:text-slate-200',
              )}
            >
              <FileText className="h-3.5 w-3.5" />
              CSV Dataset Upload
            </button>
          </div>

          {mode === 'manual' ? (
            <form onSubmit={handleManualPredict} className="relative space-y-4 overflow-hidden rounded-xl border border-white/[0.07] bg-[#111114] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.45)] backdrop-blur-md before:pointer-events-none before:absolute before:inset-x-8 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-white/20 before:to-transparent">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-foreground">Network Flow Features</h2>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(PRESETS).map(([key, preset]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        const { label: _l, ...rest } = preset
                        setForm(rest)
                      }}
                      className="rounded-lg border border-border bg-sidebar px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary/40 hover:text-primary"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { key: 'source_ip', label: 'Source IP', type: 'text' },
                  { key: 'destination_ip', label: 'Destination IP', type: 'text' },
                  { key: 'destination_port', label: 'Destination Port', type: 'number' },
                  { key: 'protocol', label: 'Protocol (TCP/UDP/ICMP)', type: 'text' },
                  { key: 'bytes_sent', label: 'Bytes Sent', type: 'number' },
                  { key: 'bytes_received', label: 'Bytes Received', type: 'number' },
                  { key: 'flow_duration', label: 'Flow Duration (s)', type: 'number', step: '0.01' },
                  { key: 'packet_count', label: 'Packet Count', type: 'number' },
                  { key: 'syn_flag_count', label: 'SYN Flag Count', type: 'number' },
                  { key: 'active_time', label: 'Active Time (s)', type: 'number', step: '0.01' },
                ].map((field) => (
                  <label key={field.key} className="block space-y-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {field.label}
                    </span>
                    <input
                      type={field.type}
                      step={field.step}
                      value={(form as Record<string, any>)[field.key]}
                      onChange={(e) => setForm((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      required
                      className="w-full rounded-xl border border-border bg-sidebar px-3 py-2 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
                    />
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_0_20px_rgba(14,165,233,0.3)] transition-colors hover:bg-sky-400 disabled:opacity-60"
              >
                <Brain className="h-4 w-4" />
                {loading ? 'Running ML Inference…' : 'Analyze Network Flow'}
              </button>
            </form>
          ) : (
            <div className="relative space-y-4 overflow-hidden rounded-xl border border-white/[0.07] bg-[#111114] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.45)] backdrop-blur-md before:pointer-events-none before:absolute before:inset-x-8 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-white/20 before:to-transparent">
              <div>
                <h2 className="font-display text-base font-semibold text-foreground">Upload Flow CSV</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Supports CIC-IDS2017 or NeuroShield CSV schemas. Max 250 MB file, chunk-processed up to 200 rows per batch.
                </p>
              </div>

              <label className="group flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#0C0C0E]/80 p-8 text-center transition-all hover:border-sky-400/50 hover:bg-sky-500/[0.03]">
                <div className="grid h-12 w-12 place-items-center rounded-xl border border-sky-500/25 bg-sky-500/10 text-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.15)] transition-transform group-hover:scale-105">
                  <Upload className="h-5 w-5" />
                </div>
                <span className="mt-3 text-sm font-semibold text-white">
                  {csvFile ? csvFile.name : 'Choose a .csv network-flow file'}
                </span>
                <span className="mt-1 text-xs text-slate-400">
                  {csvFile ? `${(csvFile.size / (1024 * 1024)).toFixed(2)} MB ready` : 'Click to browse local filesystem (CIC-IDS2017)'}
                </span>
                <input
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                />
              </label>

              <button
                type="button"
                onClick={handleCsvUpload}
                disabled={!csvFile || loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_0_20px_rgba(14,165,233,0.3)] transition-colors hover:bg-sky-400 disabled:opacity-50"
              >
                {loading ? 'Analyzing Batch…' : 'Upload & Run Batch Prediction'}
              </button>

              {uploadResult && uploadResult.preview.length > 0 && (
                <div className="space-y-2 border-t border-border pt-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">
                      Dataset Preview ({uploadResult.rows} rows · {uploadResult.analyzed_count} analyzed)
                    </span>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-left font-mono text-[11px]">
                      <thead className="bg-sidebar text-muted-foreground">
                        <tr>
                          {Object.keys(uploadResult.preview[0])
                            .slice(0, 6)
                            .map((col) => (
                              <th key={col} className="px-2.5 py-2">
                                {col}
                              </th>
                            ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {uploadResult.preview.slice(0, 5).map((row, idx) => (
                          <tr key={idx}>
                            {Object.keys(uploadResult.preview[0])
                              .slice(0, 6)
                              .map((col) => (
                                <td key={col} className="px-2.5 py-1.5 text-foreground">
                                  {String(row[col])}
                                </td>
                              ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Latest Prediction Result */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="font-display text-base font-semibold text-foreground">Prediction Output</h2>
            {!latestResult ? (
              <div className="py-16 text-center text-xs text-muted-foreground">
                Submit a manual flow or CSV batch to view ML classification, latency, and risk score.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div
                  className={cn(
                    'flex items-center justify-between rounded-xl border p-4',
                    latestResult.is_malicious
                      ? 'border-critical/30 bg-critical/10'
                      : 'border-success/30 bg-success/10',
                  )}
                >
                  <div className="flex items-center gap-3">
                    {latestResult.is_malicious ? (
                      <AlertTriangle className="h-6 w-6 text-critical" />
                    ) : (
                      <CheckCircle2 className="h-6 w-6 text-success" />
                    )}
                    <div>
                      <div className="text-sm font-bold text-foreground">
                        {latestResult.is_malicious ? 'Malicious Traffic Detected' : 'Normal Traffic'}
                      </div>
                      <div className="font-mono text-xs text-muted-foreground">
                        Category: {latestResult.threat_category}
                      </div>
                    </div>
                  </div>
                  <span className="rounded-lg bg-background/60 px-2.5 py-1 font-mono text-xs font-bold text-foreground">
                    {latestResult.severity}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-border bg-sidebar p-3">
                    <div className="text-muted-foreground">Model Confidence</div>
                    <div className="mt-1 font-mono text-lg font-bold text-primary">
                      {(latestResult.confidence_score * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-sidebar p-3">
                    <div className="text-muted-foreground">Risk Score</div>
                    <div className="mt-1 font-mono text-lg font-bold text-foreground">
                      {latestResult.risk_score}/100
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-sidebar p-3">
                    <div className="text-muted-foreground">Detection Latency</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-foreground">
                      {latestResult.detection_latency_ms} ms
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-sidebar p-3">
                    <div className="text-muted-foreground">Model Version</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-foreground">
                      {latestResult.model_version}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/explainable?predictionId=${latestResult.prediction_id}`)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2.5 text-xs font-semibold text-primary hover:bg-primary/20"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    Explain with SHAP
                  </button>
                  {latestResult.threat_id && (
                    <button
                      type="button"
                      onClick={() => navigate(`/investigation/${latestResult.threat_id}`)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-secondary/30 bg-secondary/10 px-3 py-2.5 text-xs font-semibold text-secondary hover:bg-secondary/20"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      Run 7-Agent Triage
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Prediction History */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h3 className="font-display text-base font-semibold text-foreground">Prediction History</h3>
          <p className="text-xs text-muted-foreground">Persisted classifications from PostgreSQL / SQLite</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-sidebar text-[11px] uppercase text-muted-foreground">
                <th className="px-4 py-3">Flow</th>
                <th className="px-4 py-3">Dest Port</th>
                <th className="px-4 py-3">Verdict</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Latency</th>
                <th className="px-4 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {history.map((item) => (
                <tr key={item.prediction_id} className="hover:bg-background/40">
                  <td className="px-4 py-3 font-mono text-foreground">
                    {item.source_ip} → {item.destination_ip}
                  </td>
                  <td className="px-4 py-3 font-mono text-sky-400">
                    {item.destination_port ?? 443}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold',
                        item.is_malicious ? 'bg-critical/15 text-critical' : 'bg-success/15 text-success',
                      )}
                    >
                      {item.is_malicious ? 'MALICIOUS' : 'NORMAL'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-foreground">{item.threat_category}</td>
                  <td className="px-4 py-3 font-mono text-foreground">{(item.confidence_score * 100).toFixed(1)}%</td>
                  <td className="px-4 py-3 font-mono text-foreground">{item.risk_score}</td>
                  <td className="px-4 py-3 font-mono text-muted-foreground">{item.detection_latency_ms} ms</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => navigate(`/explainable?predictionId=${item.prediction_id}`)}
                      className="text-primary hover:underline"
                    >
                      SHAP
                    </button>
                    {item.threat_id && (
                      <button
                        type="button"
                        onClick={() => navigate(`/investigation/${item.threat_id}`)}
                        className="ml-3 text-secondary hover:underline"
                      >
                        Investigate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
