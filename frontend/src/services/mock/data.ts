/**
 * Mock data for the frontend. Values on the Figma screens are reproduced here (INS-2026-0148, panel A-14, …).
 * Everything is fictional sample data: no model runs in the browser.
 */
import type { DefectClass } from '@/design-system/tokens'
import type {
  AnomalyMap,
  AnomalyRegion,
  Detection,
  InspectionDetail,
  InspectionResults,
  Recommendation,
  ReportLanguage,
  ReportState,
  UserPreferences,
  UserProfile,
} from '@/types/api'

export const MOCK_IMAGE = {
  url: '/mock/panel-a14.svg',
  width: 3960,
  height: 2420,
  filename: 'IMG_20261216_0912.jpg',
  size_bytes: 4_404_019,
}

export const MODELS = {
  detector: { name: 'YOLOv8', version: 'v1.3' },
  anomaly: { name: 'EfficientAD', version: 'v0.9' },
}

export const SITES = [
  'محطة الرياض 1 — الصف A',
  'محطة الرياض 1 — الصف B',
  'محطة الرياض 1 — الصف C',
  'مزرعة القصيم الشمسية',
  'محطة جدة — القطاع 2',
  'محطة جدة — القطاع 3',
  'سطح مبنى الإدارة',
]

export const PANEL_TYPES = ['Monocrystalline 550W', 'Monocrystalline 450W', 'Polycrystalline 330W', 'Bifacial 540W']

export const profile: UserProfile = {
  id: 'usr_01',
  full_name: 'م. أحمد السالم',
  email: 'technician@solar-co.sa',
  job_title: 'فني صيانة',
  default_site: 'محطة الرياض 1',
  initials: 'أس',
  avatar_url: null,
}

export const preferences: UserPreferences = {
  confidence_threshold: 0.5,
  default_report_language: 'ar',
  show_heatmap_by_default: true,
  interface_language: 'ar',
  date_format: 'long',
  time_zone: 'Asia/Riyadh',
  notifications: { analysis_complete: true, review_needed: true, analysis_failed: true, weekly_summary: false },
}

/** Detections on the A-14 image (Figma screen 04). Boxes are normalized to the image. */
export const A14_DETECTIONS: Detection[] = [
  { id: 'det_1', class: 'dust', confidence: 0.94, bbox: { x: 0.632, y: 0.582, width: 0.304, height: 0.314 }, area_ratio: 0.186, severity: 'medium' },
  { id: 'det_2', class: 'bird', confidence: 0.91, bbox: { x: 0.204, y: 0.183, width: 0.084, height: 0.09 }, area_ratio: 0.009, severity: 'low' },
  { id: 'det_3', class: 'leaves', confidence: 0.89, bbox: { x: 0.455, y: 0.096, width: 0.109, height: 0.145 }, area_ratio: 0.014, severity: 'low' },
  { id: 'det_4', class: 'crack', confidence: 0.88, bbox: { x: 0.137, y: 0.571, width: 0.154, height: 0.221 }, area_ratio: 0.021, severity: 'high' },
  { id: 'det_5', class: 'surface', confidence: 0.74, bbox: { x: 0.498, y: 0.418, width: 0.089, height: 0.128 }, area_ratio: 0.008, severity: 'medium' },
  // Below the default 0.50 threshold: hidden until the user lowers it.
  { id: 'det_6', class: 'crack', confidence: 0.41, bbox: { x: 0.33, y: 0.7, width: 0.08, height: 0.12 }, area_ratio: 0.004, severity: 'low' },
]

export const A14_REGIONS: AnomalyRegion[] = [
  {
    id: 'anm_1',
    bbox: { x: 0.763, y: 0.117, width: 0.179, height: 0.227 },
    score: 0.81,
    label: 'المنطقة 1 — الزاوية العليا اليمنى',
    description: 'تغيّر لوني غير مألوف — قد يكون Hot-spot',
    decision: 'pending',
    manual_class: null,
  },
  {
    id: 'anm_2',
    bbox: { x: 0.47, y: 0.36, width: 0.16, height: 0.2 },
    score: 0.64,
    label: 'المنطقة 2 — منتصف اللوح',
    description: 'نمط سطحي غير منتظم بجوار التلف',
    decision: 'pending',
    manual_class: null,
  },
]

export const A14_RECOMMENDATIONS: Recommendation[] = [
  { id: 'rec_1', tone: 'warning', title: 'تنظيف اللوح خلال 48 ساعة', detail: 'تراكم غبار على 18.6% من المساحة — فقد متوقع ~5%' },
  { id: 'rec_2', tone: 'danger', title: 'فحص ميداني للتشقق', detail: 'تشقق محتمل في الخلايا السفلية اليسرى — قد يتطور إلى Hot-spot' },
  { id: 'rec_3', tone: 'info', title: 'مراجعة منطقتي الشذوذ', detail: 'اعتمد أو ارفض المنطقتين قبل إصدار التقرير النهائي' },
]

/** Builds a raw anomaly-score grid (0–1) from a few Gaussian blobs, as an anomaly model's map would look. */
export function buildAnomalyMap(blobs: { cx: number; cy: number; sx: number; sy: number; amp: number }[], width = 64, height = 40): AnomalyMap {
  const values: number[] = []
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const x = (i + 0.5) / width
      const y = (j + 0.5) / height
      let v = 0.04 + 0.03 * Math.sin(i * 1.7 + j * 0.9) ** 2
      for (const b of blobs) {
        v += b.amp * Math.exp(-(((x - b.cx) / b.sx) ** 2 + ((y - b.cy) / b.sy) ** 2) / 2)
      }
      values.push(Math.round(Math.min(1, v) * 1000) / 1000)
    }
  }
  return { width, height, values }
}

export const A14_MAP = buildAnomalyMap([
  { cx: 0.852, cy: 0.23, sx: 0.06, sy: 0.08, amp: 0.78 },
  { cx: 0.55, cy: 0.47, sx: 0.045, sy: 0.06, amp: 0.6 },
  { cx: 0.79, cy: 0.74, sx: 0.12, sy: 0.1, amp: 0.38 },
])

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Seed = {
  id: number
  panel: string
  site: string
  day: number
  state: InspectionDetail['state']
  review: boolean
  classes: DefectClass[]
  defects: number | null
}

/** The rows shown on the Figma history and dashboard screens, then generated older rows. */
const FIGMA_ROWS: Seed[] = [
  { id: 148, panel: 'A-14', site: SITES[1]!, day: 16, state: 'completed', review: true, classes: ['dust', 'bird', 'leaves', 'crack', 'surface'], defects: 5 },
  { id: 147, panel: 'A-09', site: SITES[0]!, day: 16, state: 'completed', review: false, classes: [], defects: 0 },
  { id: 146, panel: 'C-02', site: SITES[3]!, day: 15, state: 'processing', review: false, classes: [], defects: null },
  { id: 145, panel: 'B-17', site: SITES[6]!, day: 15, state: 'completed', review: false, classes: ['dust'], defects: 1 },
  { id: 144, panel: 'D-05', site: SITES[5]!, day: 14, state: 'failed', review: false, classes: [], defects: null },
  { id: 142, panel: 'A-02', site: SITES[0]!, day: 13, state: 'completed', review: false, classes: [], defects: 0 },
  { id: 141, panel: 'C-11', site: SITES[3]!, day: 12, state: 'completed', review: true, classes: ['dust', 'bird', 'crack'], defects: 4 },
  { id: 140, panel: 'B-03', site: SITES[6]!, day: 11, state: 'draft', review: false, classes: [], defects: null },
]

function generatedRows(): Seed[] {
  const rand = mulberry32(2026)
  const rows: Seed[] = []
  const classes: DefectClass[] = ['dust', 'bird', 'leaves', 'crack', 'surface']
  for (let n = 139; n >= 100; n--) {
    const r = rand()
    const day = Math.max(1, 11 - Math.floor((139 - n) / 4))
    const state: Seed['state'] = r < 0.06 ? 'failed' : 'completed'
    const count = state === 'completed' ? (rand() < 0.35 ? 0 : 1 + Math.floor(rand() * 5)) : null
    const found = count ? classes.filter(() => rand() < 0.4).slice(0, count) : []
    rows.push({
      id: n,
      panel: `${'ABCD'[Math.floor(rand() * 4)]}-${String(1 + Math.floor(rand() * 20)).padStart(2, '0')}`,
      site: SITES[Math.floor(rand() * SITES.length)]!,
      day,
      state,
      review: state === 'completed' && rand() < 0.15,
      classes: found.length ? found : count ? ['dust'] : [],
      defects: count,
    })
  }
  return rows
}

export const SEEDS: Seed[] = [...FIGMA_ROWS, ...generatedRows()]

export function inspectionId(n: number) {
  return `INS-2026-${String(n).padStart(4, '0')}`
}

export function reportIdFor(inspection: string) {
  return inspection.replace('INS-', 'RPT-')
}

export function seedToDetail(seed: Seed): InspectionDetail {
  const id = inspectionId(seed.id)
  const hour = 8 + (seed.id % 9)
  // INS-2026-0148 matches Figma: 16 Dec 2026, 09:14 Riyadh time.
  const inspectedAt =
    seed.id === 148
      ? new Date(Date.UTC(2026, 11, 16, 6, 14)).toISOString()
      : new Date(Date.UTC(2026, 11, seed.day, hour - 3, (seed.id * 7) % 60)).toISOString()
  return {
    id,
    panel_id: seed.panel,
    site: seed.site,
    inspected_at: inspectedAt,
    created_at: inspectedAt,
    state: seed.state,
    needs_review: seed.review,
    defect_count: seed.defects,
    defect_classes: seed.classes,
    thumbnail_url: MOCK_IMAGE.url,
    panel_type: PANEL_TYPES[seed.id % PANEL_TYPES.length]!,
    technician: profile.full_name,
    image: { ...MOCK_IMAGE, filename: `IMG_202612${String(seed.day).padStart(2, '0')}_${String(800 + seed.id).padStart(4, '0')}.jpg` },
    progress: seed.state === 'processing' ? { percent: 62, step: 'anomaly' } : null,
    error: seed.state === 'failed' ? { code: 'ANALYSIS_TIMEOUT', message: 'انتهت مهلة المعالجة بعد 120 ثانية', step: 'anomaly' } : null,
    report_id: seed.state === 'completed' ? reportIdFor(id) : null,
    models: MODELS,
  }
}

/** Results for a completed inspection. A-14 matches Figma; others use a subset of its detections. */
export function resultsFor(detail: InspectionDetail): InspectionResults {
  const isA14 = detail.id === 'INS-2026-0148'
  const detections = isA14
    ? A14_DETECTIONS
    : A14_DETECTIONS.filter((d) => detail.defect_classes.includes(d.class) && d.confidence >= 0.5).slice(0, detail.defect_count ?? 0)
  const regions = detail.needs_review ? A14_REGIONS : []
  const area = detections.reduce((sum, d) => sum + d.area_ratio, 0)
  const index = Math.max(35, Math.round(100 - area * 100 - detections.length * 2.4 - regions.length * 1.5))
  return {
    inspection_id: detail.id,
    image: detail.image,
    models: MODELS,
    processing_time_ms: 2400,
    confidence_threshold: 0.5,
    detections,
    anomaly: {
      map: isA14 || regions.length ? A14_MAP : buildAnomalyMap([]),
      regions: regions.map((r) => ({ ...r })),
    },
    health: isA14
      ? { index: 72, estimated_loss_pct: 7.5, recommended_action: 'تنظيف + فحص التشقق' }
      : {
          index,
          estimated_loss_pct: Math.round(area * 40 * 10) / 10,
          recommended_action: detections.length ? 'تنظيف اللوح' : 'لا يلزم إجراء',
        },
    recommendations: isA14 ? A14_RECOMMENDATIONS : detections.length ? [A14_RECOMMENDATIONS[0]!] : [],
    technician_notes: '',
    approved: !detail.needs_review,
  }
}

export interface ReportSeed {
  id: string
  inspection_id: string
  site: string
  issued_at: string
  language: ReportLanguage
  state: ReportState
}
