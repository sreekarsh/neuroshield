import { useEffect, useMemo, useRef, useState } from 'react'
import { donutSlices, formatNum, type RangeData } from '@/lib/dashboardData'
import { cn } from '@/lib/utils'

const SIZE = 380
const CENTER = SIZE / 2
const OUTER = 142
const INNER = 104

export default function DonutChart({ data, className }: { data: RangeData; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [hot, setHot] = useState(-1)
  const slices = useMemo(() => donutSlices(data), [data])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, SIZE, SIZE)
    let angle = -Math.PI / 2

    slices.forEach((slice, index) => {
      if (data.malicious <= 0) return
      const sweep = (slice.cnt / data.malicious) * Math.PI * 2 - 0.035
      const isHot = hot === index
      const radius = isHot ? OUTER + 7 : OUTER

      ctx.beginPath()
      ctx.arc(CENTER, CENTER, radius, angle, angle + sweep)
      ctx.arc(CENTER, CENTER, INNER, angle + sweep, angle, true)
      ctx.closePath()
      ctx.fillStyle = slice.color
      ctx.globalAlpha = hot === -1 || isHot ? 1 : 0.38
      ctx.shadowColor = isHot ? slice.color : 'transparent'
      ctx.shadowBlur = isHot ? 18 : 0
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.shadowBlur = 0

      angle += (slice.cnt / data.malicious) * Math.PI * 2
    })
  }, [slices, hot, data.malicious])

  const handleMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas || data.malicious <= 0) return
    const rect = canvas.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * SIZE - CENTER
    const y = ((event.clientY - rect.top) / rect.height) * SIZE - CENTER
    const distance = Math.hypot(x, y)

    if (distance < 100 || distance > 152) {
      if (hot !== -1) setHot(-1)
      return
    }

    let angle = Math.atan2(y, x) + Math.PI / 2
    if (angle < 0) angle += Math.PI * 2

    let acc = 0
    let index = -1
    slices.forEach((slice, candidate) => {
      const sweep = (slice.cnt / data.malicious) * Math.PI * 2
      if (angle >= acc && angle < acc + sweep) index = candidate
      acc += sweep
    })
    if (index !== hot) setHot(index)
  }

  const active = hot >= 0 ? slices[hot] : null

  return (
    <div className={cn('card', className)}>
      <div className="card-head relative before:absolute before:inset-x-0 before:top-[-1px] before:h-[2px] before:bg-gradient-to-r from-purple-500/40 via-purple-500/20 to-transparent">
        <div>
          <h3>Threat Distribution</h3>
          <p>By attack type · hover to inspect</p>
        </div>
      </div>
      <div className="donut-wrap">
        <div className="donut-box">
          <canvas
            ref={canvasRef}
            width={SIZE}
            height={SIZE}
            onMouseMove={handleMove}
            onMouseLeave={() => setHot(-1)}
          />
          <div className="donut-center">
            <b>{formatNum(active ? active.cnt : data.malicious)}</b>
            <small>{active ? active.name : 'Total Threats'}</small>
          </div>
        </div>
        <div className="dist-legend">
          {slices.map((slice, index) => (
            <div
              key={slice.name}
              className={`dist-row ${hot === index ? 'hot' : ''}`}
              onMouseEnter={() => setHot(index)}
              onMouseLeave={() => setHot(-1)}
            >
              <span className="sw" style={{ background: slice.color }} />
              {slice.name}
              <span className="pct">{slice.pct}%</span>
              <span className="cnt">{formatNum(slice.cnt)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
