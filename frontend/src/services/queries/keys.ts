import type { InspectionListQuery, ReportListQuery } from '@/types/api'

/** TanStack Query keys, in one place so invalidation stays consistent. */
export const queryKeys = {
  lookups: ['lookups'] as const,
  dashboard: (periodDays: number) => ['dashboard', periodDays] as const,
  inspections: (query: InspectionListQuery) => ['inspections', 'list', query] as const,
  inspectionsAll: ['inspections'] as const,
  inspection: (id: string) => ['inspections', 'detail', id] as const,
  results: (id: string) => ['inspections', 'results', id] as const,
  reports: (query: ReportListQuery) => ['reports', 'list', query] as const,
  reportsAll: ['reports'] as const,
  report: (id: string) => ['reports', 'detail', id] as const,
  profile: ['me', 'profile'] as const,
  preferences: ['me', 'preferences'] as const,
  notifications: ['notifications'] as const,
}
