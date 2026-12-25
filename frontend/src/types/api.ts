/**
 * API contract types for the Solar AI backend (FastAPI). These are the JSON wire formats:
 * field names are snake_case exactly as the backend sends them. See API_CONTRACT.md.
 *
 * Coordinates: every bounding box is normalized to the ORIGINAL image size (0–1), origin top-left,
 * so boxes stay aligned at any display size or zoom.
 */

import type { DefectClass } from '@/design-system/tokens'

export type YoloClass = Exclude<DefectClass, 'anomaly'>

/** Processing lifecycle of an inspection. `draft` = saved without starting analysis. */
export type InspectionState = 'draft' | 'queued' | 'processing' | 'completed' | 'failed'

export type Severity = 'high' | 'medium' | 'low'

export interface BBox {
  /** Left edge, 0–1 of image width */
  x: number
  /** Top edge, 0–1 of image height */
  y: number
  width: number
  height: number
}

export interface ImageInfo {
  url: string
  /** Original pixel size; the reference for all normalized coordinates. */
  width: number
  height: number
  filename: string
  size_bytes: number
}

export interface ModelInfo {
  name: string
  version: string
}

export interface InspectionSummary {
  id: string
  panel_id: string
  site: string
  /** ISO 8601 */
  inspected_at: string
  state: InspectionState
  /** True when anomaly regions or low-confidence detections wait for a human decision. */
  needs_review: boolean
  /** Number of detections at or above the confidence threshold; null until completed. */
  defect_count: number | null
  /** Distinct defect classes found (for the colored swatches). */
  defect_classes: DefectClass[]
  thumbnail_url: string | null
  /** Report for this inspection; null until results exist. */
  report_id: string | null
}

export interface InspectionDetail extends InspectionSummary {
  panel_type: string
  technician: string
  image: ImageInfo
  created_at: string
  /** Only for state = processing: 0–100 and the current step. */
  progress: ProcessingProgress | null
  /** Only for state = failed. `step` is the processing step that failed. */
  error: { code: string; message: string; step: ProcessingStep } | null
  /** Models that run (or ran) on this inspection. */
  models: { detector: ModelInfo; anomaly: ModelInfo }
}

export type ProcessingStep = 'upload' | 'detection' | 'anomaly' | 'results'

export interface ProcessingProgress {
  percent: number
  step: ProcessingStep
}

export interface Detection {
  id: string
  class: YoloClass
  /** YOLO confidence, 0–1. Not a calibrated probability of a defect. */
  confidence: number
  bbox: BBox
  /** Share of the panel area covered, 0–1. */
  area_ratio: number
  severity: Severity
}

export type AnomalyDecision = 'pending' | 'not_defect' | 'confirmed' | 'manual'

export interface AnomalyRegion {
  id: string
  bbox: BBox
  /** Raw anomaly score from the anomaly model, 0–1. Uncalibrated: NOT a probability. */
  score: number
  label: string
  description: string
  decision: AnomalyDecision
  /** Set when decision = manual. */
  manual_class: YoloClass | null
}

export interface AnomalyMap {
  /** Grid size of `values` (row-major). The grid covers the whole image. */
  width: number
  height: number
  /** Raw anomaly scores 0–1, length = width × height. */
  values: number[]
}

export type RecommendationTone = 'warning' | 'danger' | 'info'

export interface Recommendation {
  id: string
  tone: RecommendationTone
  title: string
  detail: string
}

export interface InspectionResults {
  inspection_id: string
  image: ImageInfo
  models: { detector: ModelInfo; anomaly: ModelInfo }
  processing_time_ms: number
  /** Confidence threshold used for the default view, 0–1. */
  confidence_threshold: number
  detections: Detection[]
  anomaly: { map: AnomalyMap; regions: AnomalyRegion[] }
  /** Derived estimates, not measurements. */
  health: { index: number; estimated_loss_pct: number; recommended_action: string }
  recommendations: Recommendation[]
  technician_notes: string
  approved: boolean
}

export interface DashboardStatistics {
  period_days: number
  total_inspections: { value: number; delta_pct: number }
  healthy_ratio: { value: number; delta_pct: number }
  defects_found: { value: number; delta_pct: number; class_count: number }
  pending_review: { value: number; delta: number }
  defect_distribution: { class: DefectClass; count: number }[]
  daily: { date: string; healthy: number; defective: number }[]
  review_queue: ReviewQueueItem[]
  recent: InspectionSummary[]
}

export interface ReviewQueueItem {
  inspection_id: string
  panel_id: string
  title: string
  /** e.g. anomaly score or low confidence, with the model name. */
  source: 'anomaly' | 'low_confidence'
  score: number
  model: string
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface InspectionListQuery {
  page?: number
  page_size?: number
  /** UI tab filter. `needs_review` filters completed inspections that need review. */
  status?: 'all' | 'needs_review' | 'processing' | 'completed' | 'failed'
  site?: string
  defect_class?: DefectClass
  /** YYYY-MM */
  month?: string
  q?: string
  sort?: 'inspected_at:desc' | 'inspected_at:asc'
}

export interface InspectionCounts {
  all: number
  needs_review: number
  processing: number
  completed: number
  failed: number
}

export interface CreateInspectionInput {
  panel_id: string
  site: string
  panel_type: string
  /** YYYY-MM-DD */
  inspected_on: string
  image: File
  /** false = save as draft without starting analysis */
  start_analysis: boolean
}

export type ReportLanguage = 'ar' | 'en' | 'bilingual'
export type ReportState = 'issued' | 'draft'

export interface ReportSummary {
  id: string
  inspection_id: string
  site: string
  issued_at: string
  language: ReportLanguage
  state: ReportState
}

export interface ReportSections {
  summary: boolean
  annotated_image: boolean
  anomaly_map: boolean
  defects_table: boolean
  recommendations: boolean
  technician_notes: boolean
  raw_json: boolean
}

export interface Report extends ReportSummary {
  inspection: InspectionDetail
  results: InspectionResults
  supervisor: string | null
}

export interface ReportListQuery {
  page?: number
  page_size?: number
  state?: 'all' | ReportState
  language?: ReportLanguage
  site?: string
  /** YYYY-MM (issue month) */
  month?: string
  q?: string
}

export interface UserProfile {
  id: string
  full_name: string
  email: string
  job_title: string
  default_site: string
  initials: string
  /** Profile photo; null shows the initials. */
  avatar_url: string | null
}

export interface UserPreferences {
  confidence_threshold: number
  default_report_language: ReportLanguage
  show_heatmap_by_default: boolean
  interface_language: 'ar' | 'en'
  date_format: 'long' | 'short'
  time_zone: string
  notifications: {
    analysis_complete: boolean
    review_needed: boolean
    analysis_failed: boolean
    weekly_summary: boolean
  }
}

export interface Session {
  access_token: string
  user: UserProfile
}

export interface Notification {
  id: string
  kind: 'analysis_complete' | 'review_needed' | 'analysis_failed'
  inspection_id: string
  created_at: string
  read: boolean
}

/** Error body returned by the API (FastAPI style). */
export interface ApiErrorBody {
  detail: string
  code?: string
}

/** Values for site and panel-type pickers and filters. */
export interface Lookups {
  sites: string[]
  panel_types: string[]
}
