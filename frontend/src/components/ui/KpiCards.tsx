import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type KpiTone = 'cyan' | 'green' | 'rose' | 'indigo' | 'amber'

export interface KpiCardItem {
  key?: string
  label: string
  value: ReactNode
  icon: ReactNode
  tone?: KpiTone
}

const toneClasses: Record<KpiTone, string> = {
  cyan: 'bg-primary/10 text-primary',
  green: 'bg-success/10 text-success',
  rose: 'bg-destructive/10 text-destructive',
  indigo: 'bg-secondary/10 text-secondary',
  amber: 'bg-warning/10 text-warning',
}

interface KpiCardsProps {
  cards: KpiCardItem[]
  className?: string
}

export default function KpiCards({ cards, className }: KpiCardsProps) {
  return (
    <div className={cn('grid grid-cols-1 gap-4 md:grid-cols-4', className)}>
      {cards.map((card) => (
        <div key={card.key ?? card.label} className="rounded-[14px] border border-border bg-card p-5">
          <div
            className={cn(
              'mb-3.5 grid h-10 w-10 place-items-center rounded-[10px]',
              toneClasses[card.tone ?? 'cyan'],
            )}
          >
            <span className="flex h-5 w-5 items-center justify-center [&>svg]:h-5 [&>svg]:w-5">
              {card.icon}
            </span>
          </div>
          <p className="text-[13px] font-medium text-muted-foreground">{card.label}</p>
          <p className="mt-1 text-[28px] font-bold leading-none tracking-tight tabular-nums">{card.value}</p>
        </div>
      ))}
    </div>
  )
}
