import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { formatNum, mulberry, type RangeData } from '@/lib/dashboardData'
import { cn } from '@/lib/utils'

const icons = {
  activity: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5" />
    </svg>
  ),
  alert: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  ),
  shield: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z" />
      <path d="M9 11.5l2 2 4-4.5" stroke="#A78BFA" />
    </svg>
  ),
  flame: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22c4.4 0 7-2.8 7-6.5 0-3-2-5.3-3.5-7C14 6.8 13 5 13 2c-3 2-5 4.6-5 7.5 0 .8.2 1.6.5 2.3C7.7 11 7 10.2 7 8.9 5.8 10.4 5 12.4 5 14.5 5 19.2 7.6 22 12 22z" />
    </svg>
  ),
  checkCircle: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.1V12a10 10 0 11-5.9-9.1" />
      <path d="M22 4L12 14.01l-3-3" />
    </svg>
  ),
}

const iconBg = {
  cyan: 'from-cyan-900/30 via-cyan-900/10 to-transparent',
  green: 'from-emerald-900/30 via-emerald-900/10 to-transparent',
  red: 'from-rose-900/30 via-rose-900/10 to-transparent',
  purple: 'from-indigo-900/30 via-indigo-900/10 to-transparent',
  amber: 'from-amber-900/30 via-amber-900/10 to-transparent',
}

function CountUp({ value }: { value: number }) {
  const [display, setDisplay] = useState(0)
  const fromRef = useRef(0)

  useEffect(() => {
    const from = fromRef.current
    fromRef.current = value
    if (from === value) {
      setDisplay(value)
      return
    }
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 900)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.round(from + (value - from) * eased))
      if (progress < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])

  return <>{formatNum(display)}</>
}

function Sparkline({ data, color = '#22D3EE' }: { data: number[]; color?: string }) {
  const width = 96
  const height = 30
  const max = Math.max(...data)
  const min = Math.min(...data)
  const points = data
    .map((value, index) => {
      const x = (index / (data.length - 1)) * width
      const y = height - 3 - ((value - min) / (max - min || 1)) * (height - 7)
      return `${x},${y}`
    })
    .join(' ')

  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id="sparkGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={color} stopOpacity={0.3} />
          <stop offset="100%" stopColor={color} stopOpacity={0.9} />
        </linearGradient>
      </defs>
      <polyline
        points={points}
        fill="none"
        stroke="url(#sparkGrad)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

interface Card {
  icon: ReactNode
  cls: string
  label: string
  value: number
  delta: string
  deltaClass: string
  sub: string
}

export default function KpiGrid({ data }: { data: RangeData }) {
  const sparks = useMemo(() => {
    const rnd = mulberry(data.seed * 13)
    return Array.from({ length: 6 }, () =>
      Array.from({ length: 9 }, (_, index) => 20 + rnd() * 60 + index * 3),
    )
  }, [data.seed])

  const cards: Card[] = [
    {
      icon: icons.activity,
      cls: 'cyan',
      label: 'Total Events Analyzed',
      value: data.total,
      delta: data.dNormal,
      deltaClass: 'up-good',
      sub: 'vs previous period',
    },
    {
      icon: icons.check,
      cls: 'green',
      label: 'Normal Events',
      value: data.total - data.malicious,
      delta: data.dNormal,
      deltaClass: 'up-good',
      sub: 'clean traffic',
    },
    {
      icon: icons.alert,
      cls: 'red',
      label: 'Malicious Events',
      value: data.malicious,
      delta: data.dMal,
      deltaClass: data.dMal.startsWith('-') ? 'down-good' : 'up-bad',
      sub: 'blocked or flagged',
    },
    {
      icon: icons.shield,
      cls: 'purple',
      label: 'Active Incidents',
      value: data.active,
      delta: data.dActive,
      deltaClass: 'flat',
      sub: 'under investigation',
    },
    {
      icon: icons.flame,
      cls: 'amber',
      label: 'Critical Threats',
      value: data.critical,
      delta: 'Needs attention',
      deltaClass: 'up-bad',
      sub: 'act within 1 hour',
    },
    {
      icon: icons.checkCircle,
      cls: 'green',
      label: 'Resolved Incidents',
      value: data.resolved,
      delta: '94% on time',
      deltaClass: 'down-good',
      sub: 'closed this period',
    },
  ]

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card, index) => (
        <div
          key={card.label}
          className={cn(
            'relative card kpi overflow-hidden transition-all duration-200',
            'before:absolute before:inset-x-0 before:top-0 before:h-[3px] before:bg-gradient-to-r',
            `before:from-${card.cls}-500/60 before:via-${card.cls}-500/30 before:to-transparent`,
          )}
        >
          <div className={cn('kpi-icon', card.cls, 'relative')}>
            <span className={cn('absolute inset-0 rounded-[11px] bg-gradient-to-br', iconBg[card.cls as keyof typeof iconBg])} />
            <span className="relative">{card.icon}</span>
          </div>
          <label>{card.label}</label>
          <div className="kpi-value">
            <CountUp value={card.value} />
          </div>
          <div className="kpi-sub">
            <span className={cn('delta', card.deltaClass)}>{card.delta}</span>
            <Sparkline data={sparks[index]} color={`hsl(${['188', '152', '355', '260', '40', '152'][index]}, 85%, 55%)`} />
          </div>
        </div>
      ))}
    </div>
  )
}
