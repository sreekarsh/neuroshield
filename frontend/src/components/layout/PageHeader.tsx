import type { ReactNode } from 'react'
import { PageGuideButton } from '@/components/common/PageGuideDrawer'

interface PageHeaderProps {
  title: string
  subtitle: string
  children?: ReactNode
}

export default function PageHeader({ title, subtitle, children }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-border/80 pb-4">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {children}
        <PageGuideButton />
      </div>
    </header>
  )
}
