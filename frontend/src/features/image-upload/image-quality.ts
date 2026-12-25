/**
 * Checks that can be computed honestly in the browser before upload. They are simple image statistics,
 * not AI: resolution, a sharpness estimate (variance of the Laplacian) and exposure (share of clipped
 * highlights). Framing and camera angle cannot be judged here; the backend checks those.
 */

export const ACCEPTED_TYPES = ['image/jpeg', 'image/png'] as const
export const MAX_BYTES = 20 * 1024 * 1024
export const MIN_LONG_SIDE = 1280

export type CheckStatus = 'pass' | 'warn' | 'fail'

export interface QualityReport {
  width: number
  height: number
  resolution: CheckStatus
  /** Variance of the Laplacian on a 512 px grey copy. Higher = sharper. */
  sharpness: number
  sharpnessStatus: CheckStatus
  /** Mean luminance 0–255. */
  brightness: number
  /** Share of pixels at or near white (possible reflection or glare), 0–1. */
  highlights: number
  exposureStatus: CheckStatus
  /** 0–100 local estimate from the checks above. */
  score: number
}

export type FileProblem = 'type' | 'size' | 'resolution' | 'unreadable'

export function validateFile(file: File): FileProblem | null {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) return 'type'
  if (file.size > MAX_BYTES) return 'size'
  return null
}

export async function analyseImage(file: File): Promise<QualityReport> {
  const bitmap = await createImageBitmap(file)
  const { width, height } = bitmap
  const scale = Math.min(1, 512 / Math.max(width, height))
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const { data } = ctx.getImageData(0, 0, w, h)

  const gray = new Float32Array(w * h)
  let sum = 0
  let clipped = 0
  for (let i = 0; i < w * h; i++) {
    const y = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!
    gray[i] = y
    sum += y
    if (y >= 245) clipped++
  }
  const brightness = sum / (w * h)
  const highlights = clipped / (w * h)

  // Variance of the 4-neighbour Laplacian.
  let lapSum = 0
  let lapSq = 0
  let n = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const v = 4 * gray[i]! - gray[i - 1]! - gray[i + 1]! - gray[i - w]! - gray[i + w]!
      lapSum += v
      lapSq += v * v
      n++
    }
  }
  const mean = n ? lapSum / n : 0
  const sharpness = n ? lapSq / n - mean * mean : 0

  const resolution: CheckStatus = Math.max(width, height) >= MIN_LONG_SIDE ? 'pass' : 'fail'
  const sharpnessStatus: CheckStatus = sharpness >= 100 ? 'pass' : sharpness >= 40 ? 'warn' : 'fail'
  const exposureStatus: CheckStatus =
    brightness < 40 || brightness > 225 ? 'fail' : highlights > 0.02 || brightness < 70 || brightness > 200 ? 'warn' : 'pass'

  const points = { pass: 100, warn: 70, fail: 30 }
  const score = Math.round((points[resolution] + points[sharpnessStatus] + points[exposureStatus]) / 3)

  return { width, height, resolution, sharpness: Math.round(sharpness), sharpnessStatus, brightness: Math.round(brightness), highlights, exposureStatus, score }
}
