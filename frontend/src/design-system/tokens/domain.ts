import type { Localized } from '@/lib/i18n'
import type { DefectClass } from './index'

/**
 * Labels for domain values, taken from the Figma components.
 * Defect Tag (4:93): "Colors map 1:1 to YOLO classes + PatchCore/EfficientAD anomaly."
 */
export const defectLabels: Record<DefectClass, { full: Localized; short: Localized }> = {
  dust: { full: { ar: 'غبار / رمال / أوساخ', en: 'Dust / sand / dirt' }, short: { ar: 'غبار', en: 'Dust' } },
  bird: { full: { ar: 'فضلات طيور', en: 'Bird droppings' }, short: { ar: 'فضلات طيور', en: 'Bird' } },
  leaves: {
    full: { ar: 'أوراق / أجسام غريبة', en: 'Leaves / foreign objects' },
    short: { ar: 'أوراق', en: 'Leaves' },
  },
  crack: { full: { ar: 'تشققات / كسور', en: 'Cracks / breaks' }, short: { ar: 'تشقق', en: 'Crack' } },
  surface: { full: { ar: 'تلف سطحي', en: 'Surface damage' }, short: { ar: 'تلف سطحي', en: 'Surface' } },
  cover: { full: { ar: 'تغطية اللوح', en: 'Panel covering' }, short: { ar: 'تغطية', en: 'Cover' } },
  anomaly: {
    full: { ar: 'شذوذ — مراجعة بشرية', en: 'Anomaly — human review' },
    short: { ar: 'شذوذ', en: 'Anomaly' },
  },
}

/** Figma Status Badge (4:74) values. Matches the API processing states plus review/draft. */
export const inspectionStatuses = ['completed', 'processing', 'needs_review', 'failed', 'draft'] as const
export type InspectionStatus = (typeof inspectionStatuses)[number]

export const statusLabels: Record<InspectionStatus, Localized> = {
  completed: { ar: 'مكتمل', en: 'Completed' },
  processing: { ar: 'قيد التحليل', en: 'Processing' },
  needs_review: { ar: 'بحاجة لمراجعة', en: 'Needs review' },
  failed: { ar: 'فشل التحليل', en: 'Analysis failed' },
  draft: { ar: 'مسودة', en: 'Draft' },
}
