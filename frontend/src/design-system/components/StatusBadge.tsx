import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { useLocale } from '@/lib/i18n'
import { statusLabels, type InspectionStatus } from '@/design-system/tokens/domain'

/** Figma: Status Badge (4:74). Pill, padding 3/10, gap 6, 6 px dot, Label/12. */
const badge = cva('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] text-label', {
  variants: {
    status: {
      completed: 'bg-success-soft text-success',
      processing: 'bg-info-soft text-info',
      needs_review: 'bg-warning-soft text-warning',
      failed: 'bg-danger-soft text-danger',
      draft: 'bg-canvas text-fg-secondary',
    } satisfies Record<InspectionStatus, string>,
  },
})

export function StatusBadge({ status, className }: { status: InspectionStatus; className?: string }) {
  const { locale } = useLocale()
  return (
    <span className={cn(badge({ status }), className)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {statusLabels[status][locale]}
    </span>
  )
}
