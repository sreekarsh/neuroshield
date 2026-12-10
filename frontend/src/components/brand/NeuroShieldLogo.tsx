import { cn } from '@/lib/utils'

interface NeuroShieldLogoProps {
  size?: 'sm' | 'md' | 'lg'
  showWordmark?: boolean
  subtitle?: string
  className?: string
}

const SIZE_MAP = {
  sm: { box: 'h-9 w-9 rounded-[10px]', svg: 'h-5 w-5', title: 'text-base', sub: 'text-[10px]' },
  md: { box: 'h-10 w-10 rounded-xl', svg: 'h-6 w-6', title: 'text-lg', sub: 'text-[10.5px]' },
  lg: { box: 'h-12 w-12 rounded-2xl', svg: 'h-7 w-7', title: 'text-xl', sub: 'text-xs' },
}

/**
 * Custom NeuroShield mark combining an outer defense shield with internal neural-network nodes.
 */
export function NeuroShieldMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ns-shield-stroke" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id="ns-shield-fill" x1="16" y1="3" x2="16" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.06" />
        </linearGradient>
      </defs>

      {/* Outer shield */}
      <path
        d="M16 3L5.5 7.4V15.3C5.5 22.1 10 27.2 16 29.3C22 27.2 26.5 22.1 26.5 15.3V7.4L16 3Z"
        fill="url(#ns-shield-fill)"
        stroke="url(#ns-shield-stroke)"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />

      {/* Neural network edges */}
      <path
        d="M11 12.2L16 10.2L21 12.2M11 12.2L16 16.2L21 12.2M11 12.2L12.5 19.6L16 22.4M21 12.2L19.5 19.6L16 22.4M16 16.2V22.4"
        stroke="#94A3B8"
        strokeOpacity="0.7"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Neural network nodes */}
      <circle cx="16" cy="10.2" r="1.5" fill="#22D3EE" />
      <circle cx="11" cy="12.2" r="1.4" fill="#22D3EE" />
      <circle cx="21" cy="12.2" r="1.4" fill="#8B5CF6" />
      <circle cx="16" cy="16.2" r="1.8" fill="#F1F5F9" stroke="#22D3EE" strokeWidth="1" />
      <circle cx="12.5" cy="19.6" r="1.35" fill="#8B5CF6" />
      <circle cx="19.5" cy="19.6" r="1.35" fill="#22D3EE" />
      <circle cx="16" cy="22.4" r="1.5" fill="#10B981" />
    </svg>
  )
}

export default function NeuroShieldLogo({
  size = 'md',
  showWordmark = true,
  subtitle,
  className,
}: NeuroShieldLogoProps) {
  const s = SIZE_MAP[size]

  return (
    <div className={cn('inline-flex items-center gap-3 select-none', className)}>
      <div
        className={cn(
          'grid shrink-0 place-items-center border border-border bg-sidebar shadow-[0_0_24px_rgba(34,211,238,0.12)]',
          s.box,
        )}
      >
        <NeuroShieldMark className={s.svg} />
      </div>
      {showWordmark && (
        <div className="leading-tight">
          <span className={cn('block font-display font-bold tracking-tight text-foreground', s.title)}>
            Neuro<span className="text-primary">Shield</span>
          </span>
          {subtitle && (
            <span className={cn('block font-medium uppercase tracking-[0.14em] text-muted-foreground', s.sub)}>
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
