import { Info } from 'lucide-react'
import { isMockApi } from '@/services/api'

/** Shown only with the mock API (VITE_API_MODE=mock) so nobody mistakes sample data for real analysis. */
export function MockNotice({ children }: { children: React.ReactNode }) {
  if (!isMockApi) return null
  return (
    <p role="note" className="flex items-start gap-2 rounded-md bg-info-soft px-4 py-3 text-caption text-info">
      <Info className="mt-px size-4 shrink-0" aria-hidden />
      {children}
    </p>
  )
}
