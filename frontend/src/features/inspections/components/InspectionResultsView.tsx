import { useState } from 'react'
import { DetectionViewer } from '@/features/detection/components/DetectionViewer'
import type { ViewerLayers } from '@/features/detection/overlay'
import type { InspectionDetail, InspectionResults } from '@/types/api'
import { AnomalyReview } from './AnomalyReview'
import { DefectList } from './DefectList'
import { HealthCard } from './HealthCard'
import { RecommendationsCard } from './RecommendationsCard'
import { TechnicianNotes } from './TechnicianNotes'

/**
 * Figma: Analysis Results (04, 11:924). Main column (688): viewer, recommendations and notes.
 * Side column (400): health, detected defects, anomaly regions. Below 1280 px the columns stack.
 */
export function InspectionResultsView({
  inspection,
  results,
  defaultHeatmap = true,
  defaultThreshold,
}: {
  inspection: InspectionDetail
  results: InspectionResults
  defaultHeatmap?: boolean
  /** The user's default threshold (Settings); falls back to the one the backend used. */
  defaultThreshold?: number
}) {
  const [threshold, setThreshold] = useState(defaultThreshold ?? results.confidence_threshold)
  const [layers, setLayers] = useState<ViewerLayers>({ boxes: true, heatmap: defaultHeatmap })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())

  const toggleHidden = (id: string) =>
    setHidden((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const defectCount = results.detections.filter((d) => d.confidence >= threshold).length

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="flex min-w-0 flex-col gap-6">
        <DetectionViewer
          results={results}
          threshold={threshold}
          onThresholdChange={setThreshold}
          layers={layers}
          onLayersChange={setLayers}
          selectedId={selectedId}
          onSelect={setSelectedId}
          hidden={hidden}
        />
        <RecommendationsCard recommendations={results.recommendations}>
          <TechnicianNotes inspectionId={inspection.id} initial={results.technician_notes} />
        </RecommendationsCard>
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <HealthCard results={results} defectCount={defectCount} />
        <DefectList
          results={results}
          threshold={threshold}
          hidden={hidden}
          onToggleHidden={toggleHidden}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
        <AnomalyReview inspectionId={inspection.id} results={results} selectedId={selectedId} onSelect={setSelectedId} readOnly={results.approved} />
      </div>
    </div>
  )
}
