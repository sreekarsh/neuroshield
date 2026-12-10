import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  subtitle: string
  children?: ReactNode
}

export default function PageHeader({ title, subtitle, children }: PageHeaderProps) {
  return (
    <header className="relative mb-6 flex flex-wrap items-start justify-between gap-x-4 gap-y-3 before:absolute before:inset-x-0 before:top-[-8px] before:h-[1px] before:bg-gradient-to-r from-transparent via-primary/30 to-transparent">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  )
}
