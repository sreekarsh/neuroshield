import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Brain, Download, Sliders } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import PageHeader from '@/components/layout/PageHeader'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface PredictionSummary {
  prediction_id: string
  source_ip: string
  destination_ip: string
  destination_port?: number
  protocol?: string
  threat_category: string
  confidence_score: number
  is_malicious: boolean
  severity: string
  created_at?: string
}

interface ShapFeature {
  feature: string
  label: string
  feature_value: number
  shap_value: number
  direction: 'increases_risk' | 'reduces_risk'
}

interface LocalExplanation {
  prediction_id: string
  threat_category: string
  confidence_score: number
  explainer_type: string
  explained_class?: string
  base_value: number
  predicted_score: number
  top_features: ShapFeature[]
}

interface GlobalFeature {
  feature: string
  label: string
  importance: number
  normalized_pct: number
}

export default function ExplainableAIDashboard() {
  const [searchParams] = useSearchParams()
  const initialId = searchParams.get('predictionId')

  const [predictions, setPredictions] = useState<PredictionSummary[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(initialId)
  const [localExp, setLocalExp] = useState<LocalExplanation | null>(null)
  const [globalShap, setGlobalShap] = useState<GlobalFeature[]>([])
  const [loadingExp, setLoadingExp] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      apiFetch<PredictionSummary[]>('/api/predictions?limit=100'),
      apiFetch<{ global_shap: GlobalFeature[] }>('/api/explanations/global'),
    ])
      .then(([preds, glob]) => {
        setPredictions(preds)
        setGlobalShap(glob.global_shap || [])
        if (!initialId && preds.length > 0) {
          setSelectedId(preds[0].prediction_id)
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load predictions'))
  }, [initialId])

  useEffect(() => {
    if (!selectedId) return
    setLoadingExp(true)
    setError('')
    apiFetch<LocalExplanation>(`/api/explanations/${selectedId}`)
      .then((res) => setLocalExp(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to compute SHAP explanation'))
      .finally(() => setLoadingExp(false))
  }, [selectedId])

  const exportExplanationJson = () => {
    if (!localExp) return
    const blob = new Blob([JSON.stringify(localExp, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `shap_${localExp.prediction_id.slice(0, 8)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Explainable AI (SHAP)"
        subtitle="On-demand local SHAP feature attribution and offline-cached global importance"
      >
        {localExp && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:border-primary/40"
          >
            <Download className="h-3.5 w-3.5" />
            Export SHAP PDF
          </button>
        )}
      </PageHeader>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-critical/30 bg-critical/10 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-critical" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Prediction List */}
        <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-foreground">Predictions</h2>
            <span className="font-mono text-xs text-muted-foreground">{predictions.length}</span>
          </div>
          <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
            {predictions.map((pred) => (
              <button
                key={pred.prediction_id}
                type="button"
                onClick={() => setSelectedId(pred.prediction_id)}
                className={cn(
                  'w-full rounded-xl border p-3 text-left transition-colors',
                  selectedId === pred.prediction_id
                    ? 'border-primary/50 bg-primary/10'
                    : 'border-border bg-sidebar hover:border-border/80',
                )}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-foreground">{pred.threat_category}</span>
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                      pred.is_malicious ? 'bg-critical/15 text-critical' : 'bg-success/15 text-success',
                    )}
                  >
                    {(pred.confidence_score * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                  Port {pred.destination_port ?? 443} · {pred.protocol || 'TCP'}
                </div>
                {pred.created_at && (
                  <div className="mt-1 font-mono text-[10px] text-slate-500">
                    {new Date(pred.created_at.endsWith('Z') || pred.created_at.includes('+') ? pred.created_at : `${pred.created_at}Z`).toLocaleString()}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Local SHAP Attribution */}
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-primary" />
                <h2 className="font-display text-base font-semibold text-foreground">
                  Local SHAP Feature Contribution
                </h2>
              </div>
              {localExp && (
                <span className="rounded-full border border-border bg-sidebar px-3 py-1 font-mono text-[11px] text-muted-foreground">
                  {localExp.explainer_type} · Base {localExp.base_value} → Score {localExp.predicted_score}
                </span>
              )}
            </div>

            {loadingExp ? (
              <div className="grid h-64 place-items-center text-xs text-muted-foreground">
                Computing SHAP values on demand…
              </div>
            ) : !localExp ? (
              <div className="grid h-64 place-items-center text-xs text-muted-foreground">
                Select a prediction to inspect why the model flagged it.
              </div>
            ) : (
              <>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={localExp.top_features.slice(0, 8)}
                      layout="vertical"
                      margin={{ left: 25, right: 20 }}
                    >
                      <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                      <XAxis type="number" stroke="#94A3B8" fontSize={11} />
                      <YAxis dataKey="label" type="category" width={145} stroke="#94A3B8" fontSize={11} />
                      <ReferenceLine x={0} stroke="#64748B" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1120',
                          borderColor: '#1E293B',
                          borderRadius: '10px',
                          color: '#F1F5F9',
                        }}
                      />
                      <Bar dataKey="shap_value" radius={[0, 4, 4, 0]}>
                        {localExp.top_features.slice(0, 8).map((item) => (
                          <Cell
                            key={item.feature}
                            fill={item.shap_value >= 0 ? '#EF4444' : '#10B981'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Waterfall / Feature Value Table */}
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {localExp.top_features.slice(0, 6).map((f) => (
                    <div
                      key={f.feature}
                      className="flex items-center justify-between rounded-xl border border-border bg-sidebar px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <div className="font-medium text-foreground">{f.label}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          Value: {f.feature_value}
                        </div>
                      </div>
                      <span
                        className={cn(
                          'font-mono font-bold',
                          f.shap_value >= 0 ? 'text-critical' : 'text-success',
                        )}
                      >
                        {f.shap_value >= 0 ? `+${f.shap_value.toFixed(4)}` : f.shap_value.toFixed(4)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Global Feature Importance */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Brain className="h-4 w-4 text-secondary" />
                <h2 className="font-display text-base font-semibold text-foreground">
                  Global Model Feature Importance (Cached Offline)
                </h2>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">mean(|SHAP|)</span>
            </div>

            <div className="h-64">
              {globalShap.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={globalShap.slice(0, 8)} layout="vertical" margin={{ left: 25, right: 20 }}>
                    <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                    <XAxis type="number" stroke="#94A3B8" fontSize={11} />
                    <YAxis dataKey="label" type="category" width={145} stroke="#94A3B8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1120',
                        borderColor: '#1E293B',
                        borderRadius: '10px',
                        color: '#F1F5F9',
                      }}
                    />
                    <Bar dataKey="normalized_pct" fill="#22D3EE" radius={[0, 6, 6, 0]} name="Importance %" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-xs text-muted-foreground">
                  No global SHAP summary cached yet.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
