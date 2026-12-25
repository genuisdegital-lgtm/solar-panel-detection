import type { AnomalyMap } from '@/types/api'

type RGB = [number, number, number]

function parseHex(hex: string): RGB & { alpha?: number } {
  const clean = hex.replace('#', '')
  const n = (i: number) => parseInt(clean.slice(i, i + 2), 16)
  return [n(0), n(2), n(4)]
}

export interface HeatColors {
  low: string
  mid: string
  high: string
}

/**
 * Turns the raw anomaly grid into an RGBA image (one pixel per cell). The colours are the Figma
 * heat scale (heat/low → heat/mid → heat/high). Scores below `floor` are transparent so normal areas
 * stay visible. Scores are raw model output, so the scale is relative, not a probability.
 */
export function renderHeatmapGrid(map: AnomalyMap, colors: HeatColors, floor = 0.2): ImageData {
  const low = parseHex(colors.low)
  const mid = parseHex(colors.mid)
  const high = parseHex(colors.high)
  const data = new ImageData(map.width, map.height)
  for (let i = 0; i < map.values.length; i++) {
    const v = Math.min(1, Math.max(0, map.values[i] ?? 0))
    if (v <= floor) continue
    const t = (v - floor) / (1 - floor)
    const [a, b, k] = t < 0.5 ? [low, mid, t / 0.5] : [mid, high, (t - 0.5) / 0.5]
    const o = i * 4
    data.data[o] = Math.round(a[0] + (b[0] - a[0]) * k)
    data.data[o + 1] = Math.round(a[1] + (b[1] - a[1]) * k)
    data.data[o + 2] = Math.round(a[2] + (b[2] - a[2]) * k)
    // 0.25 opacity at the floor up to 0.7 at the top, so the panel stays readable underneath.
    data.data[o + 3] = Math.round((0.25 + 0.45 * t) * 255)
  }
  return data
}
