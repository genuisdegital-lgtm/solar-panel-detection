import { Minus, Plus, Scan } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { DefectTag } from '@/design-system/components'
import { defectClasses } from '@/design-system/tokens'
import { useMessages } from '@/lib/i18n'
import { formatScore } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { InspectionResults } from '@/types/api'
import { detectionMessages } from '../detection-messages'
import { useZoomPan } from '../hooks/useZoomPan'
import { layersOf, modeOf, overlayBoxes, type ViewerLayers } from '../overlay'
import { DetectionCanvas } from './DetectionCanvas'

interface DetectionViewerProps {
  results: InspectionResults
  threshold: number
  onThresholdChange: (value: number) => void
  layers: ViewerLayers
  onLayersChange: (layers: ViewerLayers) => void
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** Detection/region ids hidden with the eye toggle in the side panel. */
  hidden: ReadonlySet<string>
  className?: string
}

/**
 * Figma: Image viewer card (Analysis Results 04, 11:1236). Toolbar (view mode + zoom), canvas on bg/sidebar
 * (radius 10), threshold slider, layer switches, defect legend and heat scale.
 */
export function DetectionViewer({
  results,
  threshold,
  onThresholdChange,
  layers,
  onLayersChange,
  selectedId,
  onSelect,
  hidden,
  className,
}: DetectionViewerProps) {
  const t = useMessages(detectionMessages)
  const zoom = useZoomPan()
  const mode = modeOf(layers)
  const boxes = useMemo(
    () => overlayBoxes(results.detections, results.anomaly.regions, threshold, hidden),
    [results, threshold, hidden],
  )

  const modeOptions = (['original', 'detections', 'heatmap', 'combined'] as const).map((value) => ({ value, label: t.modes[value] }))

  return (
    <Card className={cn('flex flex-col gap-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl value={mode} onValueChange={(next) => onLayersChange(layersOf(next))} options={modeOptions} aria-label={t.viewMode} className="max-w-full overflow-x-auto" />
        <div dir="ltr" className="flex items-center gap-1 rounded-md border border-border p-1">
          <ZoomButton label={t.zoomOut} onClick={zoom.zoomOut} disabled={!zoom.canZoomOut}>
            <Minus />
          </ZoomButton>
          <span className="min-w-12 px-2.5 py-1 text-center text-label text-fg-secondary" aria-label={t.zoomLevel} aria-live="polite">
            {Math.round(zoom.view.scale * 100)}%
          </span>
          <ZoomButton label={t.zoomIn} onClick={zoom.zoomIn} disabled={!zoom.canZoomIn}>
            <Plus />
          </ZoomButton>
          <ZoomButton label={t.fit} onClick={zoom.fit}>
            <Scan />
          </ZoomButton>
        </div>
      </div>

      <div
        ref={zoom.viewportRef}
        tabIndex={0}
        role="group"
        aria-label={`${t.imageAlt(results.image.filename)}. ${t.viewerHint}`}
        className={cn(
          'relative touch-none overflow-hidden rounded-md bg-sidebar outline-none focus-visible:shadow-focus',
          zoom.view.scale > 1 ? 'cursor-grab active:cursor-grabbing' : '',
        )}
        {...zoom.handlers}
      >
        <DetectionCanvas
          image={results.image}
          boxes={boxes}
          heatmap={results.anomaly.map}
          showBoxes={layers.boxes}
          showHeatmap={layers.heatmap}
          selectedId={selectedId}
          onSelect={onSelect}
          scale={zoom.view.scale}
          imageAlt={t.imageAlt(results.image.filename)}
          style={{
            transform: `translate(${zoom.view.x}px, ${zoom.view.y}px) scale(${zoom.view.scale})`,
            transformOrigin: '0 0',
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <label htmlFor="threshold" className="text-caption text-fg-secondary">
            {t.threshold}
          </label>
          <Slider
            id="threshold"
            className="w-40"
            min={0.05}
            max={0.95}
            step={0.05}
            value={[threshold]}
            onValueChange={([v]) => v !== undefined && onThresholdChange(Math.round(v * 100) / 100)}
            aria-label={t.threshold}
          />
          <span className="w-8 text-label text-fg tabular-nums">{formatScore(threshold)}</span>
        </div>
        <div className="flex items-center gap-4">
          <LayerSwitch id="layer-boxes" label={t.yoloBoxes} checked={layers.boxes} onChange={(boxes) => onLayersChange({ ...layers, boxes })} />
          <LayerSwitch id="layer-heat" label={t.heatmapLayer} checked={layers.heatmap} onChange={(heatmap) => onLayersChange({ ...layers, heatmap })} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2" aria-label={t.legend}>
        {defectClasses.map((type) => (
          <DefectTag key={type} type={type} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 text-caption">
        <span className="text-fg-secondary">{t.heatScale}</span>
        <span className="text-fg-muted">{t.low}</span>
        <span
          className="h-2 w-[200px] rounded-full [background:linear-gradient(to_right,var(--heat-low),var(--heat-mid),var(--heat-high))] rtl:[background:linear-gradient(to_left,var(--heat-low),var(--heat-mid),var(--heat-high))]"
          aria-hidden
        />
        <span className="text-fg-muted">{t.high}</span>
      </div>
    </Card>
  )
}

function ZoomButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid h-[26px] min-w-[30px] place-items-center rounded-sm px-2 text-fg-secondary outline-none hover:bg-subtle focus-visible:shadow-focus disabled:opacity-45 [&_svg]:size-4"
    >
      {children}
    </button>
  )
}

function LayerSwitch({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-body text-fg">
        {label}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}
