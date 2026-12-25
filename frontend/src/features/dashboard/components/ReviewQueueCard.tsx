import { ChevronLeft } from 'lucide-react'
import { Link } from 'react-router'
import { paths } from '@/app/routes'
import { Card, CardHeader } from '@/components/ui/card'
import { useMessages } from '@/lib/i18n'
import { formatScore } from '@/lib/format'
import type { ReviewQueueItem } from '@/types/api'
import { dashboardMessages } from '../dashboard-messages'

/** Figma: "بحاجة لمراجعة بشرية" card with Review Items (5:276): 48 px heat thumbnail, title, source line, chevron. */
export function ReviewQueueCard({ items, pending }: { items: ReviewQueueItem[]; pending: number }) {
  const t = useMessages(dashboardMessages)
  return (
    <Card className="flex flex-col gap-4">
      <CardHeader
        title={t.review.title}
        subtitle={t.review.subtitle}
        action={<span className="rounded-full bg-warning-soft px-2.5 py-[3px] text-label text-warning">{t.review.pending(pending)}</span>}
      />
      {items.length === 0 ? (
        <p className="text-body text-fg-secondary">{t.review.empty}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-3">
          {items.map((item, i) => (
            <li key={`${item.inspection_id}-${i}`}>
              <Link
                to={paths.inspection(item.inspection_id)}
                className="flex items-center gap-3 rounded-[12px] border border-border p-3 outline-none hover:bg-subtle focus-visible:shadow-focus"
              >
                <span
                  className="size-12 shrink-0 rounded-[8px] bg-panel-cell bg-[radial-gradient(circle,var(--heat-high)_0%,var(--heat-mid)_35%,transparent_70%)]"
                  aria-hidden
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body-strong text-fg">{t.review.item(item.title, item.panel_id)}</span>
                  <span className="truncate text-caption text-fg-secondary">
                    {item.source === 'anomaly' ? t.review.anomaly(formatScore(item.score), item.model) : t.review.lowConfidence(formatScore(item.score), item.model)}
                  </span>
                </span>
                <ChevronLeft className="size-[18px] shrink-0 text-fg-muted ltr:-scale-x-100" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
