import { cn } from '@/lib/utils'

/**
 * Figma: Input (4:58) field. Padding 11/14, gap 10, radius/md, 18 px icon at the start (right in RTL).
 * Default: 1 px border/default. Focus: 2 px brand/primary + focus ring. Error: 1 px status/danger.
 * Disabled: bg/subtle with muted text and icon.
 */
export const fieldBoxClasses = cn(
  'flex w-full items-center gap-2.5 rounded-md border border-border bg-surface px-3.5 py-[11px] text-body text-fg',
  // 2 px focus border without layout shift: 1 px border + 1 px inset ring
  'focus-within:border-primary focus-within:shadow-[inset_0_0_0_1px_var(--brand-primary),var(--shadow-focus)]',
  'has-[[aria-invalid=true]]:border-danger has-[[aria-invalid=true]]:shadow-none',
  'has-disabled:bg-subtle has-disabled:text-fg-muted',
  '[&>svg]:size-[18px] [&>svg]:shrink-0 [&>svg]:text-fg-muted',
)
