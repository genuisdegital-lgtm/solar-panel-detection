import { Check, RotateCcw, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { toast } from '@/components/ui/toast'
import { DefectSwatch } from '@/design-system/components'
import { defectClasses } from '@/design-system/tokens'
import { defectLabels } from '@/design-system/tokens/domain'
import { useLocale, useMessages } from '@/lib/i18n'
import { formatScore } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useAnomalyDecision } from '@/services/queries'
import type { AnomalyDecision, AnomalyRegion, InspectionResults, YoloClass } from '@/types/api'
import { inspectionMessages } from '../inspection-messages'

const yoloClasses = defectClasses.filter((c): c is YoloClass => c !== 'anomaly')

/**
 * Figma: "مناطق غير طبيعية" card (accent border, "مراجعة بشرية" badge). Each region shows the raw anomaly
 * score (uncalibrated, never shown as a percentage) and three decisions for the reviewer.
 */
export function AnomalyReview({
  inspectionId,
  results,
  selectedId,
  onSelect,
  readOnly,
}: {
  inspectionId: string
  results: InspectionResults
  selectedId: string | null
  onSelect: (id: string | null) => void
  readOnly?: boolean
}) {
  const t = useMessages(inspectionMessages)
  const regions = results.anomaly.regions

  return (
    <Card className="flex flex-col gap-4 border-defect-anomaly">
      <CardHeader
        title={t.anomalies.title}
        subtitle={t.anomalies.subtitle}
        action={
          <span className="rounded-full bg-defect-anomaly/10 px-2.5 py-[3px] text-label whitespace-nowrap text-defect-anomaly">{t.anomalies.badge}</span>
        }
      />
      {regions.length === 0 && <p className="text-body text-fg-secondary">{t.anomalies.none}</p>}
      <ul className="flex flex-col gap-3">
        {regions.map((region) => (
          <RegionItem
            key={region.id}
            inspectionId={inspectionId}
            region={region}
            selected={selectedId === region.id}
            onSelect={() => onSelect(selectedId === region.id ? null : region.id)}
            readOnly={readOnly}
          />
        ))}
      </ul>
    </Card>
  )
}

function RegionItem({
  inspectionId,
  region,
  selected,
  onSelect,
  readOnly,
}: {
  inspectionId: string
  region: AnomalyRegion
  selected: boolean
  onSelect: () => void
  readOnly?: boolean
}) {
  const t = useMessages(inspectionMessages)
  const { locale } = useLocale()
  const decide = useAnomalyDecision(inspectionId)

  const send = (decision: AnomalyDecision, manual_class?: YoloClass) =>
    decide.mutate(
      { regionId: region.id, decision, manual_class },
      { onError: (error) => toast('error', t.loadError, error.message) },
    )

  const decidedLabel =
    region.decision === 'confirmed'
      ? t.anomalies.decided.confirmed
      : region.decision === 'not_defect'
        ? t.anomalies.decided.not_defect
        : region.decision === 'manual' && region.manual_class
          ? t.anomalies.decided.manual(defectLabels[region.manual_class].full[locale])
          : null

  return (
    <li className={cn('flex flex-col gap-3 rounded-md border bg-subtle p-4', selected ? 'border-defect-anomaly' : 'border-transparent')}>
      <div className="flex items-start justify-between gap-3">
        <button type="button" onClick={onSelect} aria-pressed={selected} className="min-w-0 rounded-sm text-start outline-none focus-visible:shadow-focus">
          <p className="text-body-strong text-fg">{region.label}</p>
          <p className="text-caption text-fg-secondary">{region.description}</p>
        </button>
        <span className="shrink-0 text-caption whitespace-nowrap text-defect-anomaly" title={t.anomalies.scoreHint}>
          {t.anomalies.score(formatScore(region.score))}
        </span>
      </div>

      {decidedLabel ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 text-label',
              region.decision === 'not_defect' ? 'text-fg-secondary' : 'text-success',
            )}
          >
            {region.decision === 'manual' && region.manual_class && <DefectSwatch type={region.manual_class} />}
            {decidedLabel}
          </span>
          {!readOnly && (
            <Button variant="ghost" size="sm" icon={<RotateCcw />} onClick={() => send('pending')} loading={decide.isPending}>
              {t.anomalies.undo}
            </Button>
          )}
        </div>
      ) : (
        !readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<Check />} onClick={() => send('confirmed')} disabled={decide.isPending}>
              {t.anomalies.confirm}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="sm" disabled={decide.isPending}>
                  {t.anomalies.manual}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {yoloClasses.map((c) => (
                  <DropdownMenuItem key={c} icon={<DefectSwatch type={c} />} onSelect={() => send('manual', c)}>
                    {defectLabels[c].full[locale]}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="secondary" size="sm" icon={<XCircle />} onClick={() => send('not_defect')} disabled={decide.isPending}>
              {t.anomalies.notDefect}
            </Button>
          </div>
        )
      )}
    </li>
  )
}
