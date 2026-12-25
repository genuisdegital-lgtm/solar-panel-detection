import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Figma: Skeleton (37:451). border/default block, radius 6. Size it with width/height classes. */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return <div aria-hidden className={cn('animate-pulse rounded-sm bg-border', className)} {...props} />
}
