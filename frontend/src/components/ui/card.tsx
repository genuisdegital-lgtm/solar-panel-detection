import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Figma card pattern: bg/surface, 1 px border/default, radius 14, Shadow/sm, padding 24. */
export function Card({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn('rounded-lg border border-border bg-surface p-6 shadow-sm', className)} {...props} />
}

interface CardHeaderProps extends Omit<ComponentProps<'header'>, 'title'> {
  title: ReactNode
  subtitle?: ReactNode
  /** Content at the end of the header: a count pill, a link or a button. */
  action?: ReactNode
}

/** Card header: title H3, subtitle Caption text/secondary, optional action at the end. */
export function CardHeader({ title, subtitle, action, className, ...props }: CardHeaderProps) {
  return (
    <header className={cn('flex items-start justify-between gap-4', className)} {...props}>
      <div className="flex min-w-0 flex-col">
        <h2 className="text-h3 text-fg">{title}</h2>
        {subtitle && <p className="text-caption text-fg-secondary">{subtitle}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </header>
  )
}
