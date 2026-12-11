import { useEffect, useState } from 'react'
import { AlertTriangle, BarChart3, Brain, CheckCircle2 } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface ModelEval {
  model_name: string
  accuracy: number
  precision: number
  recall: number
  f1_score: number
  false_positive_rate: number
  detection_latency_ms: number
  confusion_matrix: number[][]
}

interface FrameworkStage {
  stage: string
  classification_f1: number
  explainability: string
  evidence_quality: string
  prioritization: string
  recommendation_quality: string
  investigation_latency_ms: number
}

interface GlobalShapItem {
  feature: string
  label: string
  importance: number
  normalized_pct: number
}

interface MetricsPayload {
  model_name: string
  model_version: string
  dataset_source?: string
  train_samples?: number
  test_samples?: number
  classes?: string[]
  selected_metrics: Partial<ModelEval>
  model_comparison: ModelEval[]
  global_shap: GlobalShapItem[]
  framework_comparison: FrameworkStage[]
}

interface LiveTelemetry {
  total_events: number
  normal_events: number
  malicious_events: number
  active_incidents: number
  avg_detection_latency_ms: number
}

export default function MetricsPage() {
  const [data, setData] = useState<MetricsPayload | null>(null)
  const [live, setLive] = useState<LiveTelemetry | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      apiFetch<MetricsPayload>('/api/models/metrics'),
      apiFetch<LiveTelemetry>('/api/dashboard').catch(() => null),
    ])
      .then(([metricsRes, dashRes]) => {
        setData(metricsRes)
        if (dashRes) setLive(dashRes)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load model metrics'))
      .finally(() => setLoading(false))
  }, [])

  const sel = data?.selected_metrics || {}
  const classes = data?.classes || []
  const cm = sel.confusion_matrix || []

  const comparisonChartData = (data?.model_comparison || []).map((m) => ({
    name: m.model_name,
    Accuracy: Number((m.accuracy * 100).toFixed(2)),
    Precision: Number((m.precision * 100).toFixed(2)),
    Recall: Number((m.recall * 100).toFixed(2)),
    F1: Number((m.f1_score * 100).toFixed(2)),
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Model Performance & Evaluation"
        subtitle={
          data
            ? `Measured offline evaluation for ${data.model_name} (${data.model_version}) · ${data.dataset_source || 'CIC-IDS2017'}`
            : 'Actual offline ML evaluation metrics and 3-stage framework comparison'
        }
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-critical/30 bg-critical/10 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-critical" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid h-48 place-items-center text-xs text-muted-foreground">
          Loading measured model metrics…
        </div>
      ) : (
        <>
          {/* Live Runtime Telemetry Linked to Dashboard */}
          {live && (
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]" />
                  <span className="font-sans text-xs font-semibold uppercase tracking-[0.08em] text-sky-300">
                    Live Runtime Telemetry (Synced with Dashboard)
                  </span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {live.total_events} flows processed
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-white/[0.06] bg-card/80 px-3.5 py-2.5">
                  <div className="text-[11px] text-muted-foreground">Live Flows Analyzed</div>
                  <div className="mt-1 font-sans text-xl font-bold tracking-tight tabular-nums text-foreground">
                    {Number(live.total_events ?? 0)}
                  </div>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-card/80 px-3.5 py-2.5">
                  <div className="text-[11px] text-muted-foreground">Malicious Detection Rate</div>
                  <div className="mt-1 font-sans text-xl font-bold tracking-tight tabular-nums text-rose-400">
                    {Number(live.total_events ?? 0) > 0
                      ? `${((Number(live.malicious_events ?? 0) / Number(live.total_events ?? 1)) * 100).toFixed(1)}%`
                      : '0.0%'}
                  </div>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-card/80 px-3.5 py-2.5">
                  <div className="text-[11px] text-muted-foreground">Active Incidents</div>
                  <div className="mt-1 font-sans text-xl font-bold tracking-tight tabular-nums text-amber-400">
                    {Number(live.active_incidents ?? 0)}
                  </div>
                </div>
                <div className="rounded-lg border border-white/[0.06] bg-card/80 px-3.5 py-2.5">
                  <div className="text-[11px] text-muted-foreground">Live Avg Inference Latency</div>
                  <div className="mt-1 font-mono text-xl font-bold tabular-nums text-primary">
                    {Number(live.avg_detection_latency_ms ?? 0).toFixed(2)} ms
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Core Metric Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {[
              { label: 'Accuracy', value: sel.accuracy !== undefined ? `${(sel.accuracy * 100).toFixed(2)}%` : 'N/A' },
              { label: 'Precision', value: sel.precision !== undefined ? `${(sel.precision * 100).toFixed(2)}%` : 'N/A' },
              { label: 'Recall', value: sel.recall !== undefined ? `${(sel.recall * 100).toFixed(2)}%` : 'N/A' },
              { label: 'F1-Score', value: sel.f1_score !== undefined ? `${(sel.f1_score * 100).toFixed(2)}%` : 'N/A' },
              {
                label: 'False Positive Rate',
                value: sel.false_positive_rate !== undefined ? `${(sel.false_positive_rate * 100).toFixed(2)}%` : 'N/A',
              },
              {
                label: 'Detection Latency',
                value: sel.detection_latency_ms !== undefined ? `${sel.detection_latency_ms.toFixed(4)} ms` : 'N/A',
              },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl border border-border bg-card p-4">
                <div className="text-[11px] font-medium text-muted-foreground">{card.label}</div>
                <div className="mt-2 font-mono text-xl font-bold text-primary">{card.value}</div>
              </div>
            ))}
          </div>

          {/* Model Comparison & Feature Importance */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-6">
              <div className="mb-4 flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                <h2 className="font-display text-base font-semibold text-foreground">
                  Model Comparison (LR vs. Random Forest vs. XGBoost)
                </h2>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonChartData}>
                    <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                    <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1120',
                        borderColor: '#1E293B',
                        borderRadius: '10px',
                        color: '#F1F5F9',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="Accuracy" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Precision" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Recall" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="F1" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-6">
              <div className="mb-4 flex items-center gap-2">
                <Brain className="h-4 w-4 text-secondary" />
                <h2 className="font-display text-base font-semibold text-foreground">
                  Global SHAP Feature Importance
                </h2>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={(data?.global_shap || []).slice(0, 8)} layout="vertical" margin={{ left: 25 }}>
                    <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                    <XAxis type="number" stroke="#94A3B8" fontSize={11} />
                    <YAxis dataKey="label" type="category" width={140} stroke="#94A3B8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1120',
                        borderColor: '#1E293B',
                        borderRadius: '10px',
                        color: '#F1F5F9',
                      }}
                    />
                    <Bar dataKey="normalized_pct" fill="#8B5CF6" radius={[0, 4, 4, 0]} name="Contribution %" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Confusion Matrix Heatmap */}
          {cm.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-border bg-card p-5">
              <h2 className="font-display text-base font-semibold text-foreground">
                Confusion Matrix Heatmap ({data?.model_name})
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Rows represent actual labels; columns represent predicted labels on the held-out test split (
                {data?.test_samples} samples).
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="border-collapse text-center font-mono text-xs">
                  <thead>
                    <tr>
                      <th className="p-2 text-left text-muted-foreground">Actual \ Pred</th>
                      {classes.map((cls) => (
                        <th key={cls} className="p-2 text-muted-foreground">
                          {cls}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cm.map((row, rIdx) => {
                      const rowSum = row.reduce((a, b) => a + b, 0) || 1
                      return (
                        <tr key={classes[rIdx] || rIdx}>
                          <td className="p-2 text-left font-semibold text-foreground">{classes[rIdx]}</td>
                          {row.map((val, cIdx) => {
                            const ratio = val / rowSum
                            const isDiag = rIdx === cIdx
                            return (
                              <td
                                key={cIdx}
                                className={cn(
                                  'min-w-[68px] border border-border px-3 py-2',
                                  isDiag ? 'text-foreground font-bold' : 'text-muted-foreground',
                                )}
                                style={{
                                  backgroundColor: isDiag
                                    ? `rgba(34, 211, 238, ${0.12 + ratio * 0.45})`
                                    : val > 0
                                      ? `rgba(239, 68, 68, ${0.12 + ratio * 0.45})`
                                      : 'rgba(11, 17, 32, 0.7)',
                                }}
                              >
                                {val}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3-Stage Framework Comparison */}
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-success" />
                <h2 className="font-display text-base font-semibold text-foreground">
                  Ablation Comparison: Traditional ML IDS vs. ML + SHAP vs. Complete NeuroShield
                </h2>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Classification F1 remains identical across stages — SHAP and the 7-agent layer improve evidence
                quality, risk prioritization, and actionable recommendations rather than raw classifier accuracy.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-sidebar text-[11px] uppercase text-muted-foreground">
                    <th className="px-4 py-3">Framework Stage</th>
                    <th className="px-4 py-3">Classifier F1</th>
                    <th className="px-4 py-3">Evidence Quality</th>
                    <th className="px-4 py-3">Prioritization</th>
                    <th className="px-4 py-3">Recommendation Quality</th>
                    <th className="px-4 py-3">Pipeline Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.framework_comparison || []).map((row) => (
                    <tr key={row.stage} className="hover:bg-background/40">
                      <td className="px-4 py-3 font-semibold text-foreground">{row.stage}</td>
                      <td className="px-4 py-3 font-mono text-primary">
                        {(row.classification_f1 * 100).toFixed(2)}%
                      </td>
                      <td className="px-4 py-3 text-foreground">{row.evidence_quality}</td>
                      <td className="px-4 py-3 text-muted-foreground">{row.prioritization}</td>
                      <td className="px-4 py-3 text-muted-foreground">{row.recommendation_quality}</td>
                      <td className="px-4 py-3 font-mono text-foreground">{row.investigation_latency_ms} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
