import { CalendarDays, Cpu, MapPin } from 'lucide-react'
import type { ReactNode } from 'react'
import { StatusBadge } from '@/design-system/components'
import { useLocale, useMessages } from '@/lib/i18n'
import { formatDateTime } from '@/lib/format'
import type { InspectionDetail, InspectionResults } from '@/types/api'
import { inspectionMessages } from '../inspection-messages'
import { statusOf } from '../status'

/** Figma Result header (11:1017): H1 title + status badge, meta line (site · date · models), actions at the end. */
export function InspectionHeader({
  inspection,
  results,
  actions,
}: {
  inspection: InspectionDetail
  results?: InspectionResults
  actions?: ReactNode
}) {
  const t = useMessages(inspectionMessages)
  const { locale } = useLocale()
  const completed = inspection.state === 'completed'

  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-h1 text-fg">
            {completed ? t.title(inspection.id, inspection.panel_id) : t.inspectionTitle(inspection.id)}
          </h2>
          {completed && <StatusBadge status={statusOf(inspection)} />}
        </div>
        {completed ? (
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-secondary [&_svg]:size-3.5 [&_svg]:text-fg-muted">
            <li className="flex items-center gap-1.5">
              <MapPin aria-hidden />
              {inspection.site}
            </li>
            <li className="flex items-center gap-1.5">
              <CalendarDays aria-hidden />
              {formatDateTime(inspection.inspected_at, locale)}
            </li>
            {results && (
              <li className="flex items-center gap-1.5" dir="ltr">
                <Cpu aria-hidden />
                {t.modelsLine(
                  `${results.models.detector.name} ${results.models.detector.version}`,
                  `${results.models.anomaly.name} ${results.models.anomaly.version}`,
                  (results.processing_time_ms / 1000).toFixed(1),
                )}
              </li>
            )}
          </ul>
        ) : (
          <p className="text-caption text-fg-secondary">
            {inspection.site} — {inspection.panel_id} · {t.uploadedAt(formatDateTime(inspection.created_at, locale))}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  )
}
