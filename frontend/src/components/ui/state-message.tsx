import { AlertTriangle, FileText, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const tones = {
  empty: { tile: 'bg-primary-soft text-primary', Icon: FileText },
  'no-results': { tile: 'bg-canvas text-fg-secondary', Icon: Search },
  error: { tile: 'bg-danger-soft text-danger', Icon: AlertTriangle },
} as const

interface StateMessageProps {
  type: keyof typeof tones
  title: ReactNode
  description?: ReactNode
  /** Usually a Button. */
  action?: ReactNode
  icon?: ReactNode
  className?: string
}

/**
 * Figma: State Message (37:524). Type = Empty / No results / Error. Padding 40/24, gap 12, centred.
 * 56 px round icon tile, title H3, description Body text/secondary, optional button.
 */
export function StateMessage({ type, title, description, action, icon, className }: StateMessageProps) {
  const { tile, Icon } = tones[type]
  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={cn('flex flex-col items-center gap-3 px-6 py-10 text-center', className)}
    >
      <span className={cn('flex size-14 items-center justify-center rounded-full [&_svg]:size-6', tile)}>
        {icon ?? <Icon aria-hidden />}
      </span>
      <h3 className="text-h3 text-fg">{title}</h3>
      {description && <p className="max-w-[380px] text-body text-fg-secondary">{description}</p>}
      {action}
    </div>
  )
}
