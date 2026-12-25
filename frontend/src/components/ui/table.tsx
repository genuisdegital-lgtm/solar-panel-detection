import { ChevronDown } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Figma: Table / Header (7:86) and rows (7:98, 40:2831). Semantic <table>; columns follow document direction. */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="relative w-full min-w-0 overflow-x-auto">
      <table className={cn('w-full border-collapse text-body', className)} {...props} />
    </div>
  )
}

export function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead className={cn('bg-subtle', className)} {...props} />
}

export function TableBody(props: ComponentProps<'tbody'>) {
  return <tbody {...props} />
}

/** Row: bottom border; padding comes from the cells (14/20). */
export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return <tr className={cn('border-b border-border data-[state=selected]:bg-primary-soft', className)} {...props} />
}

/** Header cell: padding 10/20, Label/12 text/secondary. */
export function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      className={cn('border-b border-border px-5 py-2.5 text-start align-middle text-label whitespace-nowrap text-fg-secondary', className)}
      {...props}
    />
  )
}

export type SortDirection = 'asc' | 'desc' | false

interface SortableHeadProps extends ComponentProps<'th'> {
  sort: SortDirection
  onSort: () => void
}

/**
 * Figma: Table / Header Cell (37:448). Sort = None / Ascending / Descending.
 * Label/12 with a 14 px chevron, gap 4; sorted columns use text/primary.
 */
export function SortableHead({ sort, onSort, children, className, ...props }: SortableHeadProps) {
  return (
    <TableHead
      aria-sort={sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : 'none'}
      className={className}
      {...props}
    >
      <button
        type="button"
        onClick={onSort}
        className={cn(
          'inline-flex items-center gap-1 rounded-sm outline-none hover:text-fg focus-visible:shadow-focus',
          sort !== false && 'text-fg',
        )}
      >
        {children}
        <ChevronDown className={cn('size-3.5', sort === false && 'text-fg-muted', sort === 'asc' && 'rotate-180')} aria-hidden />
      </button>
    </TableHead>
  )
}

/** Body cell: padding 14/20. */
export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('px-5 py-3.5 align-middle whitespace-nowrap', className)} {...props} />
}
