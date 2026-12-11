import React from 'react'
import { Activity, ShieldAlert, CheckCircle2, Clock } from 'lucide-react'

interface KpiCardData {
  id: string
  label: string
  value: string
  unit?: string
  trend: string
  trendVariant: 'positive' | 'neutral'
  icon: React.ReactNode
  subtext: React.ReactNode
}

interface SecurityKpiGridProps {
  /** Optional live simulation offsets to increment baseline telemetry */
  simulatedFlows?: number
  simulatedMalicious?: number
  simulatedIncidents?: number
  simulatedResolved?: number
  latencyMs?: number
}

export function SecurityKpiGrid({
  simulatedFlows = 0,
  simulatedMalicious = 0,
  simulatedIncidents = 0,
  simulatedResolved = 0,
  latencyMs = 1.63,
}: SecurityKpiGridProps) {
  const totalFlows = 148920 + simulatedFlows
  const maliciousFlows = 508 + simulatedMalicious
  const normalFlows = totalFlows - maliciousFlows
  const activeIncidents = 3 + simulatedIncidents
  const resolvedCount = 505 + simulatedResolved

  const cards: KpiCardData[] = [
    {
      id: 'flows',
      label: 'TOTAL FLOWS ANALYZED',
      value: totalFlows.toLocaleString(),
      trend: '+12.4%',
      trendVariant: 'neutral',
      icon: <Activity className="h-4 w-4 text-zinc-500" />,
      subtext: (
        <>
          <span className="font-medium text-zinc-300 tabular-nums">
            {normalFlows.toLocaleString()}
          </span>{' '}
          normal ·{' '}
          <span className="font-medium text-zinc-300 tabular-nums">
            {maliciousFlows.toLocaleString()}
          </span>{' '}
          malicious
        </>
      ),
    },
    {
      id: 'incidents',
      label: 'ACTIVE INCIDENTS',
      value: activeIncidents.toString(),
      trend: '-2 vs 1h',
      trendVariant: 'positive',
      icon: <ShieldAlert className="h-4 w-4 text-zinc-500" />,
      subtext: (
        <>
          <span className="font-medium text-zinc-300 tabular-nums">1</span>{' '}
          critical ·{' '}
          <span className="font-medium text-zinc-300 tabular-nums">2</span>{' '}
          high severity
        </>
      ),
    },
    {
      id: 'resolved',
      label: 'RESOLVED / CONTAINED',
      value: resolvedCount.toLocaleString(),
      trend: '+18 today',
      trendVariant: 'positive',
      icon: <CheckCircle2 className="h-4 w-4 text-zinc-500" />,
      subtext: (
        <>
          <span className="font-medium text-zinc-300 tabular-nums">99.4%</span>{' '}
          containment rate
        </>
      ),
    },
    {
      id: 'latency',
      label: 'AVG DETECTION LATENCY',
      value: latencyMs.toFixed(2),
      unit: 'ms',
      trend: '-0.12 ms',
      trendVariant: 'positive',
      icon: <Clock className="h-4 w-4 text-zinc-500" />,
      subtext: (
        <>
          XGBoost · F1{' '}
          <span className="font-medium text-zinc-300 tabular-nums">99.9%</span>
        </>
      ),
    },
  ]

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <div
          key={card.id}
          className="group relative flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#111113] p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] transition-colors hover:border-zinc-700/80"
        >
          {/* Header Row */}
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              {card.label}
            </span>
            <div className="transition-colors group-hover:text-zinc-300">
              {card.icon}
            </div>
          </div>

          {/* Primary Metric + Trend Pill */}
          <div className="my-2.5 flex items-baseline gap-2.5">
            <div className="text-2xl font-semibold tracking-tight text-zinc-100 tabular-nums">
              {card.value}
              {card.unit && (
                <span className="ml-1 text-base font-normal text-zinc-400">
                  {card.unit}
                </span>
              )}
            </div>

            <span
              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
                card.trendVariant === 'positive'
                  ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                  : 'border-zinc-700/50 bg-zinc-800/80 text-zinc-400'
              }`}
            >
              {card.trend}
            </span>
          </div>

          {/* Footer Subtext */}
          <div className="text-xs text-zinc-500">{card.subtext}</div>
        </div>
      ))}
    </div>
  )
}
