import type {
  AnomalyDecision,
  AnomalyRegion,
  CreateInspectionInput,
  DashboardStatistics,
  InspectionCounts,
  InspectionDetail,
  InspectionListQuery,
  InspectionResults,
  InspectionSummary,
  Lookups,
  Notification,
  Paginated,
  Report,
  ReportLanguage,
  ReportListQuery,
  ReportSections,
  ReportState,
  ReportSummary,
  Session,
  UserPreferences,
  UserProfile,
  YoloClass,
} from '@/types/api'

/**
 * Everything the UI needs from the backend. Two implementations:
 * - `mock-client.ts`: in-browser mock data with simulated latency and processing (default).
 * - `http-client.ts`: real HTTP calls to the FastAPI backend (VITE_API_MODE=http).
 */
export interface SolarApi {
  auth: {
    login(input: { email: string; password: string; remember: boolean }): Promise<Session>
    requestMagicLink(email: string): Promise<void>
    requestPasswordReset(email: string): Promise<void>
    resetPassword(input: { token: string; password: string }): Promise<void>
    logout(): Promise<void>
  }

  /** Sites and panel types for pickers and filters. */
  getLookups(): Promise<Lookups>
  listCatalog(): Promise<CatalogItem[]>
  createCatalogItem(input: { kind: 'site' | 'panel_type'; value: string }): Promise<CatalogItem>
  updateCatalogItem(id: string, value: string): Promise<CatalogItem>
  deleteCatalogItem(id: string): Promise<void>

  getDashboardStatistics(params: { period_days: number }): Promise<DashboardStatistics>

  listInspections(query: InspectionListQuery): Promise<Paginated<InspectionSummary> & { counts: InspectionCounts }>
  /** Returns a CSV file for the same filters as listInspections. */
  exportInspectionsCsv(query: InspectionListQuery): Promise<Blob>
  createInspection(input: CreateInspectionInput, onUploadProgress?: (percent: number) => void): Promise<InspectionDetail>
  getInspection(id: string): Promise<InspectionDetail>
  getInspectionResults(id: string): Promise<InspectionResults>
  retryInspection(id: string): Promise<InspectionDetail>
  cancelInspection(id: string): Promise<void>
  deleteInspection(id: string): Promise<void>
  setAnomalyDecision(
    inspectionId: string,
    regionId: string,
    input: { decision: AnomalyDecision; manual_class?: YoloClass | null },
  ): Promise<AnomalyRegion>
  saveTechnicianNotes(inspectionId: string, notes: string): Promise<void>
  approveResults(inspectionId: string): Promise<{ report_id: string }>

  listReports(query: ReportListQuery): Promise<Paginated<ReportSummary> & { counts: Record<'all' | ReportState, number> }>
  /** CSV file for the same filters as listReports. */
  exportReportsCsv(query: ReportListQuery): Promise<Blob>
  getReport(id: string): Promise<Report>
  /** Server-rendered PDF. */
  downloadReportPdf(id: string, options: { language: ReportLanguage; sections: ReportSections }): Promise<Blob>
  emailReport(id: string, input: { to: string; language: ReportLanguage }): Promise<void>

  getProfile(): Promise<UserProfile>
  updateProfile(input: Pick<UserProfile, 'full_name' | 'email' | 'job_title' | 'default_site'>): Promise<UserProfile>
  /** Multipart upload of a profile photo (JPG/PNG, ≤ 2 MB). */
  uploadAvatar(file: File): Promise<UserProfile>
  getPreferences(): Promise<UserPreferences>
  updatePreferences(input: UserPreferences): Promise<UserPreferences>

  listNotifications(): Promise<Notification[]>
  markNotificationsRead(): Promise<void>
}

/** Error thrown by both clients. `status` is the HTTP status (0 for network errors). */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | undefined

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export interface CatalogItem {
  id: string
  kind: 'site' | 'panel_type'
  value: string
  created_at?: string
}
