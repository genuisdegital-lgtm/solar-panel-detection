import { useEffect, useRef } from 'react'
import { readToken } from '@/design-system/tokens'
import type { AnomalyMap } from '@/types/api'
import { renderHeatmapGrid } from '../heatmap'

/**
 * Canvas layer for the anomaly heatmap. The small score grid is painted once and scaled up with
 * smoothing, so it covers the image at any size. Redraws on resize.
 */
export function AnomalyHeatmapCanvas({ map, className }: { map: AnomalyMap; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || map.width === 0 || map.height === 0) return
    const grid = document.createElement('canvas')
    grid.width = map.width
    grid.height = map.height
    const gridCtx = grid.getContext('2d')
    if (!gridCtx) return
    gridCtx.putImageData(
      renderHeatmapGrid(map, {
        low: readToken('heat-low').slice(0, 7) || '#fff280',
        mid: readToken('heat-mid') || '#ff9e0d',
        high: readToken('heat-high') || '#ed2121',
      }),
      0,
      0,
    )

    const draw = () => {
      const rect = canvas.getBoundingClientRect()
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const width = Math.max(1, Math.round(rect.width * ratio))
      const height = Math.max(1, Math.round(rect.height * ratio))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0, 0, width, height)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(grid, 0, 0, width, height)
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [map])

  return <canvas ref={canvasRef} className={className} aria-hidden />
}
