import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

export const MIN_ZOOM = 1
export const MAX_ZOOM = 4
const STEP = 0.25

interface View {
  scale: number
  x: number
  y: number
}

const FIT: View = { scale: 1, x: 0, y: 0 }

/** Keeps the zoomed image covering the viewport (no empty space at the edges). */
function clamp(view: View, width: number, height: number): View {
  const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.scale))
  const minX = width - width * scale
  const minY = height - height * scale
  return { scale, x: Math.min(0, Math.max(minX, view.x)), y: Math.min(0, Math.max(minY, view.y)) }
}

/**
 * Zoom (buttons, Ctrl/⌘ + wheel, keyboard + / − / 0) and pan (drag, arrow keys) for the detection viewer.
 * Transform origin is the top-left of the viewport; all math is in physical (LTR) pixels.
 */
export function useZoomPan() {
  const viewportRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>(FIT)
  const drag = useRef<{ id: number; startX: number; startY: number; origin: View } | null>(null)

  const size = () => {
    const rect = viewportRef.current?.getBoundingClientRect()
    return { width: rect?.width ?? 0, height: rect?.height ?? 0 }
  }

  /** Zoom to `scale` keeping the point (px, py) of the viewport fixed (default: centre). */
  const zoomTo = useCallback((scale: number, px?: number, py?: number) => {
    setView((current) => {
      const { width, height } = size()
      const cx = px ?? width / 2
      const cy = py ?? height / 2
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale))
      const k = next / current.scale
      return clamp({ scale: next, x: cx - (cx - current.x) * k, y: cy - (cy - current.y) * k }, width, height)
    })
  }, [])

  const zoomIn = useCallback(() => zoomTo(view.scale + STEP), [view.scale, zoomTo])
  const zoomOut = useCallback(() => zoomTo(view.scale - STEP), [view.scale, zoomTo])
  const fit = useCallback(() => setView(FIT), [])

  const panBy = useCallback((dx: number, dy: number) => {
    setView((current) => {
      const { width, height } = size()
      return clamp({ ...current, x: current.x + dx, y: current.y + dy }, width, height)
    })
  }, [])

  // Wheel zoom needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const rect = el.getBoundingClientRect()
      setView((current) => {
        const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.scale * (event.deltaY < 0 ? 1.1 : 1 / 1.1)))
        const px = event.clientX - rect.left
        const py = event.clientY - rect.top
        const k = next / current.scale
        return clamp({ scale: next, x: px - (px - current.x) * k, y: py - (py - current.y) * k }, rect.width, rect.height)
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // Keep the view valid when the viewport is resized.
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const observer = new ResizeObserver(() => setView((current) => clamp(current, el.clientWidth, el.clientHeight)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (view.scale === 1 || event.button !== 0) return
    if ((event.target as HTMLElement).closest('button')) return
    drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, origin: view }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    const { width, height } = size()
    setView(clamp({ ...d.origin, x: d.origin.x + event.clientX - d.startX, y: d.origin.y + event.clientY - d.startY }, width, height))
  }
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = 40
    switch (event.key) {
      case '+':
      case '=':
        zoomIn()
        break
      case '-':
        zoomOut()
        break
      case '0':
        fit()
        break
      case 'ArrowLeft':
        panBy(step, 0)
        break
      case 'ArrowRight':
        panBy(-step, 0)
        break
      case 'ArrowUp':
        panBy(0, step)
        break
      case 'ArrowDown':
        panBy(0, -step)
        break
      default:
        return
    }
    event.preventDefault()
  }

  return {
    viewportRef,
    view,
    zoomIn,
    zoomOut,
    fit,
    canZoomIn: view.scale < MAX_ZOOM,
    canZoomOut: view.scale > MIN_ZOOM,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onKeyDown },
  }
}
