import { useEffect, useRef, useState } from 'react'
import { formatNum, type NetMode, type NetPoint } from '@/lib/dashboardData'
import { cn } from '@/lib/utils'

interface Props {
  points: NetPoint[]
  labels: string[]
  mode: NetMode
  onModeChange: (mode: NetMode) => void
  peakLabel: string
  subLabel: string
  className?: string
}

interface Hover {
  index: number
  left: number
}

const MODES: Array<{ value: NetMode; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'normal', label: 'Normal' },
  { value: 'malicious', label: 'Malicious' },
]

export default function NetworkChart({ points, labels, mode, onModeChange, peakLabel, subLabel, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const geomRef = useRef<{ padL: number; cw: number } | null>(null)
  const [hover, setHover] = useState<Hover | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = canvas?.parentElement
    if (!canvas || !wrap) return

    const draw = () => {
      const rect = wrap.getBoundingClientRect()
      const width = rect.width
      const height = rect.height
      if (width <= 0 || height <= 0) return

      const dpr = window.devicePixelRatio || 1
      canvas.width = width * dpr
      canvas.height = height * dpr
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const padL = 16
      const padR = 24
      const padT = 14
      const padB = 28
      const cw = width - padL - padR
      const ch = height - padT - padB

      const series: Array<{ key: 'normal' | 'mal'; color: string; fill: boolean }> = []
      if (mode !== 'malicious') series.push({ key: 'normal', color: '#22D3EE', fill: true })
      if (mode !== 'normal') series.push({ key: 'mal', color: '#F87171', fill: mode === 'malicious' })

      const maxValue = Math.max(...points.map((point) => point.normal)) * 1.18
      const x = (index: number) => padL + (index / (points.length - 1)) * cw
      const y = (value: number) => padT + ch - (value / maxValue) * ch

      ctx.strokeStyle = 'rgba(100,116,143,.14)'
      ctx.lineWidth = 1
      ctx.setLineDash([4, 5])
      for (let grid = 0; grid <= 4; grid += 1) {
        const gridY = padT + (ch * grid) / 4
        ctx.beginPath()
        ctx.moveTo(padL, gridY)
        ctx.lineTo(width - padR, gridY)
        ctx.stroke()
      }
      ctx.setLineDash([])

      ctx.fillStyle = '#64748F'
      ctx.font = "11px 'Segoe UI',sans-serif"
      ctx.textAlign = 'center'
      const step = Math.max(1, Math.floor(points.length / 9))
      labels.forEach((label, index) => {
        if (index % step === 0 || index === points.length - 1) ctx.fillText(label, x(index), height - 8)
      })

      series.forEach((entry) => {
        if (entry.fill) {
          const grad = ctx.createLinearGradient(0, padT, 0, padT + ch)
          grad.addColorStop(0, `${entry.color}3D`)
          grad.addColorStop(1, `${entry.color}00`)
          ctx.beginPath()
          points.forEach((point, index) => {
            if (index === 0) ctx.moveTo(x(index), y(point[entry.key]))
            else ctx.lineTo(x(index), y(point[entry.key]))
          })
          ctx.lineTo(x(points.length - 1), padT + ch)
          ctx.lineTo(x(0), padT + ch)
          ctx.closePath()
          ctx.fillStyle = grad
          ctx.fill()
        }

        ctx.beginPath()
        points.forEach((point, index) => {
          if (index === 0) ctx.moveTo(x(index), y(point[entry.key]))
          else ctx.lineTo(x(index), y(point[entry.key]))
        })
        ctx.strokeStyle = entry.color
        ctx.lineWidth = 2.4
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        ctx.shadowColor = entry.color
        ctx.shadowBlur = 6
        ctx.stroke()
        ctx.shadowBlur = 0
      })

      if (hover) {
        series.forEach((entry) => {
          ctx.beginPath()
          ctx.arc(x(hover.index), y(points[hover.index][entry.key]), 5, 0, 7)
          ctx.fillStyle = '#0B1324'
          ctx.fill()
          ctx.lineWidth = 2.5
          ctx.strokeStyle = entry.color
          ctx.stroke()
        })
        ctx.strokeStyle = 'rgba(203,213,225,.35)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x(hover.index), padT)
        ctx.lineTo(x(hover.index), padT + ch)
        ctx.stroke()
      }

      geomRef.current = { padL, cw }
    }

    draw()
    const handleResize = () => draw()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [points, labels, mode, hover])

  const handleMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const geom = geomRef.current
    if (!canvas || !geom) return
    const rect = canvas.getBoundingClientRect()
    const pointerX = event.clientX - rect.left
    const rawIndex = Math.round(((pointerX - geom.padL) / geom.cw) * (points.length - 1))
    const index = Math.max(0, Math.min(points.length - 1, rawIndex))
    if (hover?.index === index) return
    const left = Math.min(rect.width - 176, Math.max(6, pointerX + 14))
    setHover({ index, left })
  }

  const point = hover ? points[hover.index] : null

  return (
    <div className={cn('card', className)}>
      <div className="card-head relative before:absolute before:inset-x-0 before:top-[-1px] before:h-[2px] before:bg-gradient-to-r from-cyan-500/40 via-cyan-500/20 to-transparent">
        <div>
          <h3>Network Activity</h3>
          <p>{subLabel}</p>
        </div>
        <div className="seg">
          {MODES.map((entry) => (
            <button
              key={entry.value}
              type="button"
              className={mode === entry.value ? 'active' : ''}
              onClick={() => onModeChange(entry.value)}
            >
              {entry.label}
            </button>
          ))}
        </div>
      </div>

      <div className="chart-wrap">
        <canvas ref={canvasRef} onMouseMove={handleMove} onMouseLeave={() => setHover(null)} />
        {hover && point && (
          <div className="tooltip" style={{ opacity: 1, left: hover.left, top: 18 }}>
            <b>{labels[hover.index]}</b>
            <div className="row">
              <span className="sw" style={{ background: '#22D3EE' }} />
              Normal <b style={{ marginLeft: 'auto', paddingLeft: 14 }}>{formatNum(point.normal)}</b>
            </div>
            <div className="row">
              <span className="sw" style={{ background: '#F87171' }} />
              Malicious <b style={{ marginLeft: 'auto', paddingLeft: 14 }}>{formatNum(point.mal)}</b>
            </div>
            <div
              className="row"
              style={{ color: '#8A9BB8', borderTop: '1px solid #1C2942', marginTop: 4, paddingTop: 5 }}
            >
              Total{' '}
              <b style={{ marginLeft: 'auto', paddingLeft: 14, color: '#fff' }}>
                {formatNum(point.normal + point.mal)}
              </b>
            </div>
          </div>
        )}
      </div>

      <div className="legend-note">
        <span>
          <i style={{ background: '#22D3EE' }} />
          Normal traffic
        </span>
        <span>
          <i style={{ background: '#F87171' }} />
          Malicious traffic
        </span>
        <span style={{ marginLeft: 'auto' }}>{peakLabel}</span>
      </div>
    </div>
  )
}
