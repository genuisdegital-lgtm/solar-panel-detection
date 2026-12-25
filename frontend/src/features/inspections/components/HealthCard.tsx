import { Card, CardHeader } from '@/components/ui/card'
import { cssVar } from '@/design-system/tokens'
import { useMessages } from '@/lib/i18n'
import type { InspectionResults } from '@/types/api'
import { inspectionMessages } from '../inspection-messages'

/** Health index colour: ≥ 80 success, 50–79 warning, < 50 danger (Figma shows 72 in status/warning). */
function healthTone(index: number) {
  return index >= 80 ? 'success' : index >= 50 ? 'warning' : 'danger'
}

/** Figma: "صحة اللوح" card (Analysis Results side panel). Gauge 72 "من 100" and three facts. */
export function HealthCard({ results, defectCount }: { results: InspectionResults; defectCount: number }) {
  const t = useMessages(inspectionMessages)
  const { index, estimated_loss_pct, recommended_action } = results.health
  const tone = healthTone(index)
  const radius = 58
  const circumference = 2 * Math.PI * radius

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader title={t.health.title} subtitle={t.health.subtitle} />
      <div className="flex items-center justify-between gap-4">
        <div className="relative size-[132px] shrink-0">
          <svg viewBox="0 0 132 132" className="size-full -rotate-90" aria-hidden>
            <circle cx="66" cy="66" r={radius} fill="none" stroke={cssVar('bg-canvas')} strokeWidth="12" />
            <circle
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke={cssVar(`status-${tone}`)}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${(index / 100) * circumference} ${circumference}`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center" role="img" aria-label={`${index} ${t.health.of}`}>
            <span className="text-data text-fg">{index}</span>
            <span className="text-caption text-fg-muted">{t.health.of}</span>
          </div>
        </div>
        <dl className="flex min-w-0 flex-col gap-3">
          <Fact label={t.health.defects} value={String(defectCount)} />
          <Fact label={t.health.loss} value={`~ ${estimated_loss_pct}%`} />
          <Fact label={t.health.action} value={recommended_action} />
        </dl>
      </div>
      <p className="text-caption text-fg-muted">{t.health.estimateNote}</p>
    </Card>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-caption text-fg-muted">{label}</dt>
      <dd className="text-body-strong text-fg">{value}</dd>
    </div>
  )
}
