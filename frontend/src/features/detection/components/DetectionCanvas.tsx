import type { CSSProperties } from 'react'
import { cssVar, type DefectClass } from '@/design-system/tokens'
import { defectLabels } from '@/design-system/tokens/domain'
import { useLocale } from '@/lib/i18n'
import { formatScore } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { AnomalyMap, BBox, ImageInfo } from '@/types/api'
import { AnomalyHeatmapCanvas } from './AnomalyHeatmapCanvas'

export interface OverlayBox {
  id: string
  type: DefectClass
  bbox: BBox
  /** Shown in the tag: YOLO confidence for detections, raw anomaly score for anomaly regions. */
  value: number
}

export interface DetectionCanvasProps {
  image: Pick<ImageInfo, 'url' | 'width' | 'height' | 'filename'>
  boxes: OverlayBox[]
  heatmap?: AnomalyMap | null
  showBoxes?: boolean
  showHeatmap?: boolean
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  /** Current zoom, used to keep strokes and tags at screen size. */
  scale?: number
  imageAlt: string
  className?: string
  style?: CSSProperties
}

/**
 * The image with its layers: photo → anomaly heatmap (Canvas) → bounding boxes (SVG) → tags (HTML).
 * All boxes use coordinates normalized to the original image (0–1), so the layers line up at any size.
 * Figma: Bounding Box (5:47): 2 px stroke (anomaly dashed), fill at 12%, radius 2; tag above the box,
 * top corners radius 4, Label/12 white on the defect colour, "0.94 غبار".
 */
export function DetectionCanvas({
  image,
  boxes,
  heatmap,
  showBoxes = true,
  showHeatmap = true,
  selectedId,
  onSelect,
  scale = 1,
  imageAlt,
  className,
  style,
}: DetectionCanvasProps) {
  const { locale } = useLocale()
  const visible = boxes.filter((box) => (box.type === 'anomaly' ? showHeatmap : showBoxes))

  return (
    <div
      dir="ltr"
      className={cn('relative w-full select-none', className)}
      style={{ aspectRatio: `${image.width} / ${image.height}`, ...style }}
    >
      <img src={image.url} alt={imageAlt} draggable={false} className="absolute inset-0 size-full object-fill" />
      {heatmap && showHeatmap && <AnomalyHeatmapCanvas map={heatmap} className="pointer-events-none absolute inset-0 size-full" />}

      <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
        {visible.map((box) => {
          const color = cssVar(`defect-${box.type}`)
          const selected = box.id === selectedId
          return (
            <rect
              key={box.id}
              x={box.bbox.x}
              y={box.bbox.y}
              width={box.bbox.width}
              height={box.bbox.height}
              rx={0}
              fill={color}
              fillOpacity={selected ? 0.2 : 0.12}
              stroke={color}
              strokeWidth={selected ? 3 : 2}
              strokeDasharray={box.type === 'anomaly' ? '6 4' : undefined}
              vectorEffect="non-scaling-stroke"
              className={cn(onSelect && 'pointer-events-auto cursor-pointer')}
              onClick={onSelect ? () => onSelect(selected ? null : box.id) : undefined}
            />
          )
        })}
      </svg>

      {visible.map((box) => {
        const label = `${formatScore(box.value)} ${defectLabels[box.type].short[locale]}`
        const selected = box.id === selectedId
        const tagStyle: CSSProperties = {
          left: `${box.bbox.x * 100}%`,
          top: `${box.bbox.y * 100}%`,
          backgroundColor: cssVar(`defect-${box.type}`),
          transform: `scale(${1 / scale}) translate(-3px, -100%)`,
          transformOrigin: 'top left',
        }
        const content = (
          <span dir={locale === 'ar' ? 'rtl' : 'ltr'} className="flex gap-1.5">
            {label}
          </span>
        )
        return onSelect ? (
          <button
            key={box.id}
            type="button"
            onClick={() => onSelect(selected ? null : box.id)}
            aria-pressed={selected}
            className={cn(
              'absolute z-10 rounded-t-[4px] px-1.5 py-px text-label whitespace-nowrap text-on-dark outline-none focus-visible:ring-2 focus-visible:ring-on-dark',
              selected && 'ring-2 ring-on-dark',
            )}
            style={tagStyle}
          >
            {content}
          </button>
        ) : (
          <span key={box.id} className="absolute rounded-t-[4px] px-1.5 py-px text-label whitespace-nowrap text-on-dark" style={tagStyle}>
            {content}
          </span>
        )
      })}
    </div>
  )
}
