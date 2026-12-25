import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'

interface ProgressProps {
  /** 0–100 */
  value: number
  /** Fill color as a CSS color, e.g. cssVar('status-success'). Defaults to brand/primary. */
  color?: string
  className?: string
  'aria-label'?: string
}

/** Figma progress bar: track border/default (or bg/canvas), height 6–8, pill radius. Fills from the start side. */
export function Progress({ value, color, className, ...aria }: ProgressProps) {
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-border', className)}
      {...aria}
    >
      <div
        className="h-full rounded-full bg-(--fill) transition-[width]"
        style={{ width: `${clamped}%`, '--fill': color ?? 'var(--brand-primary)' } as CSSProperties}
      />
    </div>
  )
}
