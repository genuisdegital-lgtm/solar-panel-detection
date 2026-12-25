import type { InspectionStatus } from '@/design-system/tokens/domain'
import type { InspectionSummary } from '@/types/api'

/** Maps the API processing state to the Figma Status Badge value. */
export function statusOf(inspection: Pick<InspectionSummary, 'state' | 'needs_review'>): InspectionStatus {
  switch (inspection.state) {
    case 'completed':
      return inspection.needs_review ? 'needs_review' : 'completed'
    case 'queued':
    case 'processing':
      return 'processing'
    case 'failed':
      return 'failed'
    case 'draft':
      return 'draft'
  }
}
