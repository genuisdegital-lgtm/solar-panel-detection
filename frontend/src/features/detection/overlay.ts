import type { AnomalyRegion, Detection } from '@/types/api'
import type { OverlayBox } from './components/DetectionCanvas'

export type ViewMode = 'original' | 'detections' | 'heatmap' | 'combined'

export interface ViewerLayers {
  boxes: boolean
  heatmap: boolean
}

export function modeOf(layers: ViewerLayers): ViewMode {
  if (layers.boxes && layers.heatmap) return 'combined'
  if (layers.boxes) return 'detections'
  if (layers.heatmap) return 'heatmap'
  return 'original'
}

export function layersOf(mode: ViewMode): ViewerLayers {
  return { boxes: mode === 'detections' || mode === 'combined', heatmap: mode === 'heatmap' || mode === 'combined' }
}

/** Overlay boxes for detections at/above the threshold and anomaly regions not dismissed by the reviewer. */
export function overlayBoxes(
  detections: Detection[],
  regions: AnomalyRegion[],
  threshold: number,
  hidden: ReadonlySet<string> = new Set(),
): OverlayBox[] {
  return [
    ...detections
      .filter((d) => d.confidence >= threshold && !hidden.has(d.id))
      .map((d) => ({ id: d.id, type: d.class, bbox: d.bbox, value: d.confidence })),
    ...regions
      .filter((r) => r.decision !== 'not_defect' && !hidden.has(r.id))
      .map((r) => ({ id: r.id, type: r.decision === 'manual' && r.manual_class ? r.manual_class : ('anomaly' as const), bbox: r.bbox, value: r.score })),
  ]
}

