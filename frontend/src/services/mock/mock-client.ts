import { defectClasses, type DefectClass } from '@/design-system/tokens'
import type {
  DashboardStatistics,
  InspectionCounts,
  InspectionDetail,
  InspectionListQuery,
  InspectionResults,
  InspectionSummary,
  Notification,
  Paginated,
  Report,
  ReportSummary,
  UserPreferences,
  UserProfile,
} from '@/types/api'
import { ApiError, type SolarApi } from '../api/types'
import {
  MODELS,
  PANEL_TYPES,
  SITES,
  MOCK_IMAGE,
  SEEDS,
  inspectionId,
  preferences as seedPreferences,
  profile as seedProfile,
  reportIdFor,
  resultsFor,
  seedToDetail,
} from './data'

/**
 * In-browser mock of the backend. Data lives in memory (a page reload resets it).
 * Processing is simulated on a timer: queued → processing → completed. A file whose name contains
 * "fail" ends in the failed state, so the error screen can be demonstrated.
 * Nothing here analyses images.
 */

const LATENCY = { min: 250, max: 600 }

function delay<T>(value: T, ms = LATENCY.min + Math.random() * (LATENCY.max - LATENCY.min)): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}

function clone<T>(value: T): T {
  return structuredClone(value)
}

const QUEUED_MS = 1500
const PROCESSING_MS = 8000

interface Simulation {
  startedAt: number
  durationMs: number
  fail: boolean
}

const store = {
  inspections: new Map<string, InspectionDetail>(),
  results: new Map<string, InspectionResults>(),
  simulations: new Map<string, Simulation>(),
  objectUrls: new Map<string, string>(),
  profile: clone(seedProfile),
  preferences: clone(seedPreferences),
  notificationsRead: false,
  nextId: 149,
}

for (const seed of SEEDS) {
  const detail = seedToDetail(seed)
  store.inspections.set(detail.id, detail)
}
// The seeded "processing" inspection (INS-2026-0146) is at 62% when the app loads and finishes about 25 s later.
store.simulations.set(inspectionId(146), { startedAt: Date.now() - QUEUED_MS - 0.62 * 65_000, durationMs: 65_000, fail: false })

/** Advances simulated processing for one inspection. */
function tick(detail: InspectionDetail): InspectionDetail {
  const sim = store.simulations.get(detail.id)
  if (!sim || (detail.state !== 'queued' && detail.state !== 'processing')) return detail
  const elapsed = Date.now() - sim.startedAt
  if (elapsed < QUEUED_MS) {
    detail.state = 'queued'
    detail.progress = { percent: 0, step: 'upload' }
  } else if (elapsed < QUEUED_MS + sim.durationMs) {
    const percent = Math.round(((elapsed - QUEUED_MS) / sim.durationMs) * 100)
    detail.state = 'processing'
    detail.progress = { percent, step: percent < 25 ? 'upload' : percent < 55 ? 'detection' : percent < 85 ? 'anomaly' : 'results' }
    if (sim.fail && percent >= 70) {
      detail.state = 'failed'
      detail.progress = null
      detail.error = { code: 'ANALYSIS_TIMEOUT', message: 'انتهت مهلة المعالجة بعد 120 ثانية', step: 'anomaly' }
      store.simulations.delete(detail.id)
    }
  } else if (sim.fail) {
    detail.state = 'failed'
    detail.progress = null
    detail.error = { code: 'ANALYSIS_TIMEOUT', message: 'انتهت مهلة المعالجة بعد 120 ثانية', step: 'anomaly' }
    store.simulations.delete(detail.id)
  } else {
    detail.state = 'completed'
    detail.progress = null
    detail.needs_review = true
    detail.defect_classes = ['dust', 'bird', 'leaves', 'crack', 'surface']
    detail.defect_count = 5
    detail.report_id = reportIdFor(detail.id)
    store.simulations.delete(detail.id)
  }
  return detail
}

function all(): InspectionDetail[] {
  return [...store.inspections.values()].map(tick)
}

function getOr404(id: string): InspectionDetail {
  const detail = store.inspections.get(id)
  if (!detail) throw new ApiError('Inspection not found', 404, 'NOT_FOUND')
  return tick(detail)
}

function toSummary(d: InspectionDetail): InspectionSummary {
  return {
    id: d.id,
    panel_id: d.panel_id,
    site: d.site,
    inspected_at: d.inspected_at,
    state: d.state,
    needs_review: d.needs_review,
    defect_count: d.defect_count,
    defect_classes: d.defect_classes,
    thumbnail_url: d.thumbnail_url,
    report_id: d.report_id,
  }
}

function getResults(detail: InspectionDetail): InspectionResults {
  let results = store.results.get(detail.id)
  if (!results) {
    results = resultsFor(detail)
    store.results.set(detail.id, results)
  }
  return results
}

function filterInspections(query: InspectionListQuery, list: InspectionDetail[]) {
  const q = query.q?.trim().toLowerCase()
  return list.filter((d) => {
    if (query.site && !d.site.startsWith(query.site)) return false
    if (query.defect_class && !d.defect_classes.includes(query.defect_class)) return false
    if (query.month && !d.inspected_at.startsWith(query.month)) return false
    if (q && !`${d.id} ${d.panel_id} ${d.site}`.toLowerCase().includes(q)) return false
    return true
  })
}

function matchesStatus(d: InspectionDetail, status: InspectionListQuery['status']) {
  switch (status) {
    case 'needs_review':
      return d.state === 'completed' && d.needs_review
    case 'processing':
      return d.state === 'processing' || d.state === 'queued'
    case 'completed':
      return d.state === 'completed' && !d.needs_review
    case 'failed':
      return d.state === 'failed'
    default:
      return true
  }
}

function paginate<T>(items: T[], page = 1, pageSize = 9): Paginated<T> {
  const start = (page - 1) * pageSize
  return { items: items.slice(start, start + pageSize), total: items.length, page, page_size: pageSize }
}

const REPORT_LANGS = ['ar', 'bilingual', 'en'] as const

function reportSummaries(): ReportSummary[] {
  return all()
    .filter((d) => d.report_id)
    .map((d, index) => ({
      id: d.report_id!,
      inspection_id: d.id,
      site: d.site,
      issued_at: d.inspected_at,
      language: REPORT_LANGS[index % 7 === 1 ? 1 : index % 7 === 2 ? 2 : 0],
      state: d.needs_review && d.id !== 'INS-2026-0148' ? 'draft' : 'issued',
    }))
}

function csv(rows: string[][]): Blob {
  const body = rows.map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(',')).join('\r\n')
  return new Blob(['\uFEFF' + body], { type: 'text/csv;charset=utf-8' })
}

let mockCatalog = [
  ...SITES.map((value, index) => ({ id: `mock-site-${index}`, kind: 'site' as const, value })),
  ...PANEL_TYPES.map((value, index) => ({ id: `mock-type-${index}`, kind: 'panel_type' as const, value })),
]

export const mockApi: SolarApi = {
  auth: {
    async login({ email }) {
      // Mock sign-in: any well-formed email and password is accepted. Real auth is the backend's job.
      return delay({ access_token: `mock-${Date.now()}`, user: { ...clone(store.profile), email } })
    },
    requestMagicLink: () => delay(undefined),
    requestPasswordReset: () => delay(undefined),
    async resetPassword({ token }) {
      if (token === 'expired') throw new ApiError('Reset link expired', 400, 'TOKEN_EXPIRED')
      return delay(undefined)
    },
    logout: () => delay(undefined, 100),
  },

  async getLookups() {
    return delay({
      sites: mockCatalog.filter((item) => item.kind === 'site').map((item) => item.value),
      panel_types: mockCatalog.filter((item) => item.kind === 'panel_type').map((item) => item.value),
    })
  },
  async listCatalog() { return delay(mockCatalog.map((item) => ({ ...item }))) },
  async createCatalogItem(input) {
    if (mockCatalog.some((item) => item.kind === input.kind && item.value.toLowerCase() === input.value.trim().toLowerCase())) {
      throw new ApiError('This option already exists', 409, 'DUPLICATE')
    }
    const item = { id: `mock-${Date.now()}`, kind: input.kind, value: input.value.trim() }
    mockCatalog = [...mockCatalog, item]
    return delay({ ...item })
  },
  async updateCatalogItem(id, value) {
    const item = mockCatalog.find((entry) => entry.id === id)
    if (!item) throw new ApiError('Option not found', 404, 'NOT_FOUND')
    item.value = value.trim()
    return delay({ ...item })
  },
  async deleteCatalogItem(id) {
    mockCatalog = mockCatalog.filter((item) => item.id !== id)
    return delay(undefined)
  },

  async getDashboardStatistics({ period_days }) {
    const list = all()
    const recent = list.slice(0, 5).map(toSummary)
    const distribution: { class: DefectClass; count: number }[] = [
      { class: 'dust', count: 140 },
      { class: 'bird', count: 62 },
      { class: 'leaves', count: 48 },
      { class: 'crack', count: 38 },
      { class: 'surface', count: 30 },
      { class: 'anomaly', count: 24 },
    ]
    const daily = [52, 60, 47, 70, 65, 40, 44, 72, 80, 63, 58, 75, 83, 69].map((total, i) => {
      const defective = [18, 25, 15, 33, 22, 13, 17, 30, 38, 24, 20, 30, 35, 26][i]!
      return { date: `2026-12-${String(3 + i).padStart(2, '0')}`, healthy: total, defective }
    })
    const stats: DashboardStatistics = {
      period_days,
      total_inspections: { value: 1248, delta_pct: 12 },
      healthy_ratio: { value: 0.86, delta_pct: 3.1 },
      defects_found: { value: 342, delta_pct: -8, class_count: defectClasses.length },
      pending_review: { value: 27, delta: 5 },
      defect_distribution: distribution,
      daily,
      review_queue: [
        { inspection_id: 'INS-2026-0148', panel_id: 'C-07', title: 'منطقة غير طبيعية', source: 'anomaly', score: 0.81, model: 'EfficientAD' },
        { inspection_id: 'INS-2026-0141', panel_id: 'B-22', title: 'نمط حراري غير معروف', source: 'anomaly', score: 0.76, model: 'PatchCore' },
        { inspection_id: 'INS-2026-0148', panel_id: 'A-03', title: 'ثقة منخفضة: تشقق؟', source: 'low_confidence', score: 0.41, model: 'YOLO' },
      ],
      recent,
    }
    return delay(stats)
  },

  async listInspections(query) {
    const base = filterInspections(query, all())
    const counts: InspectionCounts = {
      all: base.length,
      needs_review: base.filter((d) => matchesStatus(d, 'needs_review')).length,
      processing: base.filter((d) => matchesStatus(d, 'processing')).length,
      completed: base.filter((d) => matchesStatus(d, 'completed')).length,
      failed: base.filter((d) => matchesStatus(d, 'failed')).length,
    }
    const filtered = base.filter((d) => matchesStatus(d, query.status))
    filtered.sort((a, b) => (query.sort === 'inspected_at:asc' ? 1 : -1) * a.inspected_at.localeCompare(b.inspected_at))
    return delay({ ...paginate(filtered.map(toSummary), query.page, query.page_size), counts })
  },

  async exportInspectionsCsv(query) {
    const rows = filterInspections(query, all()).filter((d) => matchesStatus(d, query.status))
    return delay(
      csv([
        ['id', 'panel_id', 'site', 'inspected_at', 'state', 'needs_review', 'defect_count', 'defect_classes'],
        ...rows.map((d) => [d.id, d.panel_id, d.site, d.inspected_at, d.state, String(d.needs_review), String(d.defect_count ?? ''), d.defect_classes.join(' ')]),
      ]),
    )
  },

  async createInspection(input, onUploadProgress) {
    // Simulated upload progress.
    for (let p = 10; p <= 100; p += 15) {
      await delay(undefined, 120)
      onUploadProgress?.(Math.min(100, p))
    }
    const id = inspectionId(store.nextId++)
    const url = URL.createObjectURL(input.image)
    store.objectUrls.set(id, url)
    const now = new Date().toISOString()
    const detail: InspectionDetail = {
      id,
      panel_id: input.panel_id,
      site: input.site,
      inspected_at: new Date(`${input.inspected_on}T${now.slice(11)}`).toISOString(),
      created_at: now,
      state: input.start_analysis ? 'queued' : 'draft',
      needs_review: false,
      defect_count: null,
      defect_classes: [],
      thumbnail_url: url,
      panel_type: input.panel_type,
      technician: store.profile.full_name,
      // The mock results reuse the sample image so the overlays line up with real content.
      image: { ...MOCK_IMAGE, filename: input.image.name, size_bytes: input.image.size },
      progress: input.start_analysis ? { percent: 0, step: 'upload' } : null,
      error: null,
      report_id: null,
      models: MODELS,
    }
    store.inspections.set(id, detail)
    // Newest first in the history list.
    const entries = [...store.inspections.entries()]
    store.inspections = new Map([[id, detail], ...entries.filter(([key]) => key !== id)])
    if (input.start_analysis) store.simulations.set(id, { startedAt: Date.now(), durationMs: PROCESSING_MS, fail: /fail/i.test(input.image.name) })
    return delay(clone(detail), 200)
  },

  async getInspection(id) {
    return delay(clone(getOr404(id)))
  },

  async getInspectionResults(id) {
    const detail = getOr404(id)
    if (detail.state !== 'completed') throw new ApiError('Results are not ready', 409, 'NOT_READY')
    return delay(clone(getResults(detail)))
  },

  async retryInspection(id) {
    const detail = getOr404(id)
    detail.state = 'queued'
    detail.error = null
    detail.progress = { percent: 0, step: 'upload' }
    store.simulations.set(id, { startedAt: Date.now(), durationMs: PROCESSING_MS, fail: false })
    return delay(clone(detail))
  },

  async cancelInspection(id) {
    const detail = getOr404(id)
    store.simulations.delete(id)
    detail.state = 'draft'
    detail.progress = null
    return delay(undefined)
  },

  async deleteInspection(id) {
    getOr404(id)
    store.inspections.delete(id)
    store.results.delete(id)
    const url = store.objectUrls.get(id)
    if (url) URL.revokeObjectURL(url)
    store.objectUrls.delete(id)
    return delay(undefined)
  },

  async setAnomalyDecision(inspectionId, regionId, input) {
    const results = getResults(getOr404(inspectionId))
    const region = results.anomaly.regions.find((r) => r.id === regionId)
    if (!region) throw new ApiError('Region not found', 404, 'NOT_FOUND')
    region.decision = input.decision
    region.manual_class = input.decision === 'manual' ? (input.manual_class ?? null) : null
    return delay(clone(region))
  },

  async saveTechnicianNotes(inspectionId, notes) {
    getResults(getOr404(inspectionId)).technician_notes = notes
    return delay(undefined)
  },

  async approveResults(inspectionId) {
    const detail = getOr404(inspectionId)
    const results = getResults(detail)
    if (results.anomaly.regions.some((r) => r.decision === 'pending')) {
      throw new ApiError('All anomaly regions need a decision first', 409, 'REVIEW_INCOMPLETE')
    }
    results.approved = true
    detail.needs_review = false
    detail.report_id = reportIdFor(detail.id)
    return delay({ report_id: detail.report_id })
  },

  async listReports(query) {
    const q = query.q?.trim().toLowerCase()
    const base = reportSummaries().filter(
      (r) =>
        (!query.language || r.language === query.language) &&
        (!query.site || r.site.startsWith(query.site)) &&
        (!query.month || r.issued_at.startsWith(query.month)) &&
        (!q || `${r.id} ${r.inspection_id}`.toLowerCase().includes(q)),
    )
    const counts = { all: base.length, issued: base.filter((r) => r.state === 'issued').length, draft: base.filter((r) => r.state === 'draft').length }
    const filtered = query.state && query.state !== 'all' ? base.filter((r) => r.state === query.state) : base
    return delay({ ...paginate(filtered, query.page, query.page_size), counts })
  },

  async exportReportsCsv(query) {
    const { items } = await mockApi.listReports({ ...query, page: 1, page_size: 10_000 })
    return csv([
      ['id', 'inspection_id', 'site', 'issued_at', 'language', 'state'],
      ...items.map((r) => [r.id, r.inspection_id, r.site, r.issued_at, r.language, r.state]),
    ])
  },

  async getReport(id) {
    const summary = reportSummaries().find((r) => r.id === id)
    if (!summary) throw new ApiError('Report not found', 404, 'NOT_FOUND')
    const inspection = getOr404(summary.inspection_id)
    const results = clone(getResults(inspection))
    // The Figma report shows A-14 after review: region 1 confirmed, region 2 rejected.
    if (inspection.id === 'INS-2026-0148') {
      results.anomaly.regions = results.anomaly.regions.map((r, i) =>
        r.decision === 'pending' ? { ...r, decision: i === 0 ? 'confirmed' : 'not_defect' } : r,
      )
    }
    const report: Report = { ...summary, inspection: clone(inspection), results, supervisor: null }
    return delay(report)
  },

  async downloadReportPdf() {
    // The real PDF is rendered by the backend. The mock has no PDF renderer, so the UI prints the preview instead.
    throw new ApiError('PDF rendering is provided by the backend', 501, 'NOT_IMPLEMENTED_IN_MOCK')
  },

  emailReport: () => delay(undefined),

  getProfile: () => delay(clone(store.profile)),
  async updateProfile(input) {
    const initials = input.full_name.replace(/^م\.\s*/, '').split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2)
    store.profile = { ...store.profile, ...input, initials }
    return delay(clone(store.profile) as UserProfile)
  },
  async uploadAvatar(file) {
    if (store.profile.avatar_url?.startsWith('blob:')) URL.revokeObjectURL(store.profile.avatar_url)
    store.profile = { ...store.profile, avatar_url: URL.createObjectURL(file) }
    return delay(clone(store.profile))
  },
  getPreferences: () => delay(clone(store.preferences)),
  async updatePreferences(input) {
    store.preferences = clone(input)
    return delay(clone(store.preferences) as UserPreferences)
  },

  async listNotifications() {
    const items: Notification[] = [
      { id: 'n1', kind: 'review_needed', inspection_id: 'INS-2026-0148', created_at: '2026-12-16T06:20:00Z', read: store.notificationsRead },
      { id: 'n2', kind: 'analysis_complete', inspection_id: 'INS-2026-0147', created_at: '2026-12-16T05:02:00Z', read: store.notificationsRead },
      { id: 'n3', kind: 'analysis_failed', inspection_id: 'INS-2026-0144', created_at: '2026-12-14T11:40:00Z', read: true },
    ]
    return delay(items)
  },
  async markNotificationsRead() {
    store.notificationsRead = true
    return delay(undefined, 100)
  },
}
