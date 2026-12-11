import { useState } from 'react'
import { cn, getInitials } from '@/lib/utils'

interface UserAvatarProps {
  name?: string | null
  email?: string | null
  avatarUrl?: string | null
  size?: 'sm' | 'md' | 'lg'
  online?: boolean
  className?: string
}

const SIZE_CLASSES = {
  sm: 'h-7 w-7 rounded-md text-[11px]',
  md: 'h-10 w-10 rounded-lg text-xs',
  lg: 'h-16 w-16 rounded-xl text-xl',
}

export default function UserAvatar({
  name,
  email,
  avatarUrl,
  size = 'sm',
  online = false,
  className,
}: UserAvatarProps) {
  const [imgError, setImgError] = useState(false)
  const label = name || email || 'NS'
  const initials = getInitials(label)
  const showImage = Boolean(avatarUrl && !imgError)

  return (
    <span
      className={cn(
        'relative inline-grid shrink-0 place-items-center overflow-hidden border border-border bg-sidebar font-mono font-semibold text-primary',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {showImage ? (
        <img
          src={avatarUrl || ''}
          alt={label}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
      {online && (
        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-success" />
      )}
    </span>
  )
}
