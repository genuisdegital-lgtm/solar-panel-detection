import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Figma count pill: brand/primary-soft, brand/primary Label/12, padding 2/8, pill. */
export function CountPill({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cn('inline-flex items-center rounded-full bg-primary-soft px-2 py-0.5 text-label text-primary', className)}
      {...props}
    />
  )
}
