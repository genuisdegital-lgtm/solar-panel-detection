import { TrendingDown, TrendingUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface StatCardProps {
  title: ReactNode
  value: ReactNode
  caption?: ReactNode
  icon: ReactNode
  /** e.g. "+12%" or "-8%". */
  delta?: string
  /** Figma Direction property. */
  direction?: 'up' | 'down'
  /** Figma Sentiment property: whether the change is good (green) or bad (red). A drop in defects is good. */
  sentiment?: 'good' | 'bad'
  className?: string
}

/**
 * Figma: Stat Card (36:319). Padding 20, gap 12, radius 14, Shadow/sm.
 * Top row: delta pill + 42 px icon tile (brand/primary-soft, radius 10, 22 px icon).
 * Value Data/28, title Body 14 text/secondary, caption Caption 12 text/muted.
 */
export function StatCard({
  title,
  value,
  caption,
  icon,
  delta,
  direction = 'up',
  sentiment = 'good',
  className,
}: StatCardProps) {
  const Trend = direction === 'up' ? TrendingUp : TrendingDown
  return (
    <article className={cn('flex flex-col gap-3 rounded-lg border border-border bg-surface p-5 shadow-sm', className)}>
      <div className="flex items-center justify-between">
        <span className="flex size-[42px] items-center justify-center rounded-md bg-primary-soft text-primary [&_svg]:size-[22px]">
          {icon}
        </span>
        {delta && (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-label',
              sentiment === 'good' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
            )}
          >
            <Trend className="size-3.5" aria-hidden />
            <bdi>{delta}</bdi>
          </span>
        )}
      </div>
      <div className="flex flex-col">
        <span className="text-data text-fg">{value}</span>
        <span className="text-body text-fg-secondary">{title}</span>
        {caption && <span className="text-caption text-fg-muted">{caption}</span>}
      </div>
    </article>
  )
}
