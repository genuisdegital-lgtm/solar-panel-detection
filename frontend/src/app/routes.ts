import type { Localized } from '@/lib/i18n'

/** Route paths, matching the screen → route map in FIGMA_DESIGN_AUDIT.md §6. */
export const paths = {
  login: '/login',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  dashboard: '/dashboard',
  inspections: '/inspections',
  newInspection: '/inspections/new',
  inspection: (id: string) => `/inspections/${encodeURIComponent(id)}`,
  reports: '/reports',
  report: (id: string) => `/reports/${encodeURIComponent(id)}`,
  settings: '/settings',
} as const

/** Data attached to each route (`handle`): page title, breadcrumb parent and Figma source. */
export interface RouteHandle {
  title: Localized
  /** Figma frame(s) the screen is built from. */
  figma: string
  /** Breadcrumb step between "الرئيسية" and this page, e.g. the list a detail page belongs to. */
  parent?: { to: string; title: Localized }
  /** Route param shown as the last breadcrumb instead of the title (e.g. the inspection ID). */
  crumbParam?: string
}

export const homeCrumb: Localized = { ar: 'الرئيسية', en: 'Home' }
