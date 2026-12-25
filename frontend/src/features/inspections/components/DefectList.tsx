import { Eye, EyeOff } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/card'
import { CountPill } from '@/components/ui/count-pill'
import { Progress } from '@/components/ui/progress'
import { DefectTag } from '@/design-system/components'
import { cssVar } from '@/design-system/tokens'
import { useMessages } from '@/lib/i18n'
import { formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Detection, InspectionResults } from '@/types/api'
import { inspectionMessages } from '../inspection-messages'

interface DefectListProps {
  results: InspectionResults
  threshold: number
  hidden: ReadonlySet<string>
  onToggleHidden: (id: string) => void
  selectedId: string | null
  onSelect: (id: string | null) => void
}

/**
 * Figma: "العيوب المكتشفة" card. One row per YOLO detection at or above the threshold, sorted by confidence:
 * defect tag, eye toggle, confidence %, bar in the defect colour, share of panel area.
 */
export function DefectList({ results, threshold, hidden, onToggleHidden, selectedId, onSelect }: DefectListProps) {
  const t = useMessages(inspectionMessages)
  const sorted = [...results.detections].sort((a, b) => b.confidence - a.confidence)
  const shown = sorted.filter((d) => d.confidence >= threshold)
  const below = sorted.length - shown.length

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader
        title={t.defects.title}
        subtitle={t.defects.subtitle}
        action={<CountPill dir="ltr">{`${results.models.detector.name} · ${shown.length}`}</CountPill>}
      />
      {shown.length === 0 && <p className="text-body text-fg-secondary">{t.defects.none}</p>}
      <ul className="flex flex-col gap-3">
        {shown.map((detection) => (
          <DefectRow
            key={detection.id}
            detection={detection}
            hidden={hidden.has(detection.id)}
            selected={selectedId === detection.id}
            onToggleHidden={() => onToggleHidden(detection.id)}
            onSelect={() => onSelect(selectedId === detection.id ? null : detection.id)}
          />
        ))}
      </ul>
      {below > 0 && <p className="text-caption text-fg-muted">{t.defects.belowThreshold(below)}</p>}
    </Card>
  )
}

function DefectRow({
  detection,
  hidden,
  selected,
  onToggleHidden,
  onSelect,
}: {
  detection: Detection
  hidden: boolean
  selected: boolean
  onToggleHidden: () => void
  onSelect: () => void
}) {
  const t = useMessages(inspectionMessages)
  return (
    <li
      className={cn(
        'flex flex-col gap-2 rounded-md border bg-subtle p-3 transition-colors',
        selected ? 'border-primary' : 'border-transparent',
        hidden && 'opacity-60',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onSelect} aria-pressed={selected} className="rounded-sm outline-none focus-visible:shadow-focus">
          <DefectTag type={detection.class} />
        </button>
        <div className="flex items-center gap-2">
          <span className="text-label text-fg tabular-nums" title={t.defects.confidence}>
            {formatPercent(detection.confidence)}
          </span>
          <button
            type="button"
            onClick={onToggleHidden}
            aria-label={hidden ? t.defects.show : t.defects.hide}
            aria-pressed={hidden}
            className="grid size-7 place-items-center rounded-sm text-fg-muted outline-none hover:text-fg-secondary focus-visible:shadow-focus [&_svg]:size-4"
          >
            {hidden ? <EyeOff /> : <Eye />}
          </button>
        </div>
      </div>
      <Progress value={detection.confidence * 100} color={cssVar(`defect-${detection.class}`)} aria-label={t.defects.confidence} />
      <p className="text-caption text-fg-muted">{t.defects.area(formatPercent(detection.area_ratio, 1))}</p>
    </li>
  )
}
