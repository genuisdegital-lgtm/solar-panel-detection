import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Figma (Results screen): textarea 110 h, padding 12/14, radius 10, 1 px border, muted placeholder. */
export function Textarea({ className, rows = 4, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      rows={rows}
      className={cn(
        'min-h-[110px] w-full resize-y rounded-md border border-border bg-surface px-3.5 py-3 text-body text-fg outline-none',
        'placeholder:text-fg-muted focus:border-primary focus:shadow-[inset_0_0_0_1px_var(--brand-primary),var(--shadow-focus)]',
        'aria-invalid:border-danger aria-invalid:shadow-none disabled:bg-subtle disabled:text-fg-muted',
        className,
      )}
      {...props}
    />
  )
}
