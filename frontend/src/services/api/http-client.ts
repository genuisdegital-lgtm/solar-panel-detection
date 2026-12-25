import { clearSession, loadSession } from '@/lib/session-storage'
import type { ApiErrorBody, InspectionListQuery, ReportListQuery } from '@/types/api'
import { ApiError, type SolarApi } from './types'

/**
 * HTTP implementation of SolarApi for the FastAPI backend.
 * Base URL: VITE_API_BASE_URL (default "/api/v1"). Auth: "Authorization: Bearer <access_token>".
 * Endpoint list and payloads: API_CONTRACT.md.
 */
/** Fired when the backend answers 401, so the app returns to the login screen. */
export const UNAUTHORIZED_EVENT = 'solar-ai:unauthorized'

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '/api/v1').replace(/\/$/, '')

type Query = Record<string, string | number | boolean | undefined | null>

function buildUrl(path: string, query?: Query): string {
  const url = new URL(BASE_URL + path, window.location.origin)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') url.searchParams.set(key, String(value))
  }
  return url.toString()
}

function authHeaders(): Record<string, string> {
  const token = loadSession()?.access_token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> = {}
  try {
    body = (await response.json()) as ApiErrorBody
  } catch {
    // Non-JSON error body.
  }
  if (response.status === 401) {
    clearSession()
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
  }
  return new ApiError(typeof body.detail === 'string' ? body.detail : response.statusText, response.status, body.code)
}

async function request<T>(method: string, path: string, options: { query?: Query; body?: unknown } = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...authHeaders(),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch (error) {
    throw new ApiError(error instanceof Error ? error.message : 'Network error', 0, 'NETWORK')
  }
  if (!response.ok) throw await toApiError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

async function requestBlob(path: string, query?: Query): Promise<Blob> {
  const response = await fetch(buildUrl(path, query), { headers: authHeaders() })
  if (!response.ok) throw await toApiError(response)
  return response.blob()
}

/** Multipart upload with progress (fetch has no upload progress, so this uses XMLHttpRequest). */
function upload<T>(path: string, form: FormData, onProgress?: (percent: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', buildUrl(path))
    for (const [key, value] of Object.entries(authHeaders())) xhr.setRequestHeader(key, value)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      let body: unknown = null
      try {
        body = JSON.parse(xhr.responseText)
      } catch {
        // ignore
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T)
      else {
        if (xhr.status === 401) {
          clearSession()
          window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
        }
        const detail = (body as Partial<ApiErrorBody> | null)?.detail
        reject(new ApiError(typeof detail === 'string' ? detail : xhr.statusText, xhr.status, (body as Partial<ApiErrorBody> | null)?.code))
      }
    }
    xhr.onerror = () => reject(new ApiError('Network error', 0, 'NETWORK'))
    xhr.send(form)
  })
}

const listQuery = (q: InspectionListQuery): Query => ({ ...q })
const reportQuery = (q: ReportListQuery): Query => ({ ...q })

export const httpApi: SolarApi = {
  auth: {
    login: (input) => request('POST', '/auth/login', { body: input }),
    requestMagicLink: (email) => request('POST', '/auth/magic-link', { body: { email } }),
    requestPasswordReset: (email) => request('POST', '/auth/password/forgot', { body: { email } }),
    resetPassword: (input) => request('POST', '/auth/password/reset', { body: input }),
    logout: () => request('POST', '/auth/logout'),
  },

  getLookups: () => request('GET', '/lookups'),
  listCatalog: () => request('GET', '/settings/catalog'),
  createCatalogItem: (input) => request('POST', '/settings/catalog', { body: input }),
  updateCatalogItem: (id, value) => request('PATCH', `/settings/catalog/${encodeURIComponent(id)}`, { body: { value } }),
  deleteCatalogItem: (id) => request('DELETE', `/settings/catalog/${encodeURIComponent(id)}`),

  getDashboardStatistics: (params) => request('GET', '/dashboard/statistics', { query: params }),

  listInspections: (query) => request('GET', '/inspections', { query: listQuery(query) }),
  exportInspectionsCsv: (query) => requestBlob('/inspections/export.csv', listQuery(query)),
  createInspection: (input, onUploadProgress) => {
    const form = new FormData()
    form.set('image', input.image)
    form.set('panel_id', input.panel_id)
    form.set('site', input.site)
    form.set('panel_type', input.panel_type)
    form.set('inspected_on', input.inspected_on)
    form.set('start_analysis', String(input.start_analysis))
    return upload('/inspections', form, onUploadProgress)
  },
  getInspection: (id) => request('GET', `/inspections/${encodeURIComponent(id)}`),
  getInspectionResults: (id) => request('GET', `/inspections/${encodeURIComponent(id)}/results`),
  retryInspection: (id) => request('POST', `/inspections/${encodeURIComponent(id)}/retry`),
  cancelInspection: (id) => request('POST', `/inspections/${encodeURIComponent(id)}/cancel`),
  deleteInspection: (id) => request('DELETE', `/inspections/${encodeURIComponent(id)}`),
  setAnomalyDecision: (inspectionId, regionId, input) =>
    request('PATCH', `/inspections/${encodeURIComponent(inspectionId)}/anomalies/${encodeURIComponent(regionId)}`, { body: input }),
  saveTechnicianNotes: (inspectionId, notes) =>
    request('PUT', `/inspections/${encodeURIComponent(inspectionId)}/notes`, { body: { technician_notes: notes } }),
  approveResults: (inspectionId) => request('POST', `/inspections/${encodeURIComponent(inspectionId)}/approve`),

  listReports: (query) => request('GET', '/reports', { query: reportQuery(query) }),
  exportReportsCsv: (query) => requestBlob('/reports/export.csv', reportQuery(query)),
  getReport: (id) => request('GET', `/reports/${encodeURIComponent(id)}`),
  downloadReportPdf: (id, { language, sections }) =>
    requestBlob(`/reports/${encodeURIComponent(id)}/pdf`, {
      language,
      sections: Object.entries(sections)
        .filter(([, on]) => on)
        .map(([key]) => key)
        .join(','),
    }),
  emailReport: (id, input) => request('POST', `/reports/${encodeURIComponent(id)}/email`, { body: input }),

  getProfile: () => request('GET', '/me'),
  updateProfile: (input) => request('PATCH', '/me', { body: input }),
  uploadAvatar: (file) => {
    const form = new FormData()
    form.set('avatar', file)
    return upload('/me/avatar', form)
  },
  getPreferences: () => request('GET', '/me/preferences'),
  updatePreferences: (input) => request('PUT', '/me/preferences', { body: input }),

  listNotifications: () => request('GET', '/notifications'),
  markNotificationsRead: () => request('POST', '/notifications/read'),
}
