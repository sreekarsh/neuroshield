import type { ReactNode } from 'react'

export interface KpiStripCard {
  icon: ReactNode
  cls: string
  label: string
  value: ReactNode
  compact?: boolean
}

export default function KpiStrip({ cards }: { cards: KpiStripCard[] }) {
  return (
    <div className="users-kpis">
      {cards.map((card) => (
        <div className="card kpi" key={card.label}>
          <div className={`kpi-icon ${card.cls}`}>{card.icon}</div>
          <label>{card.label}</label>
          <div className="kpi-value" style={card.compact ? { fontSize: 26 } : undefined}>
            {card.value}
          </div>
        </div>
      ))}
    </div>
  )
}
