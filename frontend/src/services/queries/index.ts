import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/services/api'
import type {
  AnomalyDecision,
  CreateInspectionInput,
  InspectionListQuery,
  ReportListQuery,
  UserPreferences,
  UserProfile,
  YoloClass,
} from '@/types/api'
import { queryKeys } from './keys'

export { queryKeys }

export function useLookups() {
  return useQuery({ queryKey: queryKeys.lookups, queryFn: () => api.getLookups(), staleTime: 10 * 60_000 })
}

export function useDashboardStatistics(periodDays: number) {
  return useQuery({ queryKey: queryKeys.dashboard(periodDays), queryFn: () => api.getDashboardStatistics({ period_days: periodDays }) })
}

export function useInspections(query: InspectionListQuery) {
  return useQuery({
    queryKey: queryKeys.inspections(query),
    queryFn: () => api.listInspections(query),
    placeholderData: keepPreviousData,
    // Keep the list fresh while anything is still processing.
    refetchInterval: (q) => (q.state.data?.items.some((i) => i.state === 'queued' || i.state === 'processing') ? 4000 : false),
  })
}

/** Polls while the inspection is queued or processing (simulated processing states). */
export function useInspection(id: string) {
  return useQuery({
    queryKey: queryKeys.inspection(id),
    queryFn: () => api.getInspection(id),
    refetchInterval: (q) => {
      const state = q.state.data?.state
      return state === 'queued' || state === 'processing' ? 1500 : false
    },
  })
}

export function useInspectionResults(id: string, enabled: boolean) {
  return useQuery({ queryKey: queryKeys.results(id), queryFn: () => api.getInspectionResults(id), enabled })
}

export function useCreateInspection() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ input, onProgress }: { input: CreateInspectionInput; onProgress?: (p: number) => void }) =>
      api.createInspection(input, onProgress),
    onSuccess: (detail) => {
      queryClient.setQueryData(queryKeys.inspection(detail.id), detail)
      void queryClient.invalidateQueries({ queryKey: queryKeys.inspectionsAll })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export function useRetryInspection() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.retryInspection(id),
    onSuccess: (detail) => {
      queryClient.setQueryData(queryKeys.inspection(detail.id), detail)
      void queryClient.invalidateQueries({ queryKey: ['inspections', 'list'] })
    },
  })
}

export function useCancelInspection() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.cancelInspection(id),
    onSuccess: (_data, id) => void queryClient.invalidateQueries({ queryKey: queryKeys.inspection(id) }),
  })
}

export function useDeleteInspection() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteInspection(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.inspectionsAll })
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportsAll })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export function useAnomalyDecision(inspectionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { regionId: string; decision: AnomalyDecision; manual_class?: YoloClass | null }) =>
      api.setAnomalyDecision(inspectionId, input.regionId, { decision: input.decision, manual_class: input.manual_class }),
    onSuccess: (region) => {
      queryClient.setQueryData(queryKeys.results(inspectionId), (old: Awaited<ReturnType<typeof api.getInspectionResults>> | undefined) =>
        old ? { ...old, anomaly: { ...old.anomaly, regions: old.anomaly.regions.map((r) => (r.id === region.id ? region : r)) } } : old,
      )
    },
  })
}

export function useSaveNotes(inspectionId: string) {
  return useMutation({ mutationFn: (notes: string) => api.saveTechnicianNotes(inspectionId, notes) })
}

export function useApproveResults(inspectionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.approveResults(inspectionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.results(inspectionId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inspection(inspectionId) })
      void queryClient.invalidateQueries({ queryKey: ['inspections', 'list'] })
      void queryClient.invalidateQueries({ queryKey: queryKeys.reportsAll })
    },
  })
}

export function useReports(query: ReportListQuery) {
  return useQuery({ queryKey: queryKeys.reports(query), queryFn: () => api.listReports(query), placeholderData: keepPreviousData })
}

export function useReport(id: string) {
  return useQuery({ queryKey: queryKeys.report(id), queryFn: () => api.getReport(id) })
}

export function useProfile() {
  return useQuery({ queryKey: queryKeys.profile, queryFn: () => api.getProfile() })
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Pick<UserProfile, 'full_name' | 'email' | 'job_title' | 'default_site'>) => api.updateProfile(input),
    onSuccess: (profile) => queryClient.setQueryData(queryKeys.profile, profile),
  })
}

export function useUploadAvatar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => api.uploadAvatar(file),
    onSuccess: (profile) => queryClient.setQueryData(queryKeys.profile, profile),
  })
}

export function usePreferences() {
  return useQuery({ queryKey: queryKeys.preferences, queryFn: () => api.getPreferences() })
}

export function useUpdatePreferences() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UserPreferences) => api.updatePreferences(input),
    onSuccess: (prefs) => queryClient.setQueryData(queryKeys.preferences, prefs),
  })
}

export function useNotifications() {
  return useQuery({ queryKey: queryKeys.notifications, queryFn: () => api.listNotifications(), refetchInterval: 60_000 })
}

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.markNotificationsRead(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  })
}
