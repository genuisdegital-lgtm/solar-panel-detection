import type { ReportLanguage, Severity } from '@/types/api'

/**
 * Text inside the report document. It follows the report language chosen in the report settings,
 * not the interface language. "bilingual" shows Arabic / English.
 */
const strings = {
  heading: { ar: 'تقرير فحص لوح شمسي', en: 'Solar Panel Inspection Report' },
  system: { ar: 'Solar AI Inspection System', en: 'Solar AI Inspection System' },
  issuedOn: { ar: 'صدر في', en: 'Issued' },
  draft: { ar: 'مسودة', en: 'Draft' },
  inspectionId: { ar: 'رقم الفحص', en: 'Inspection ID' },
  site: { ar: 'الموقع', en: 'Site' },
  panel: { ar: 'اللوح', en: 'Panel' },
  date: { ar: 'تاريخ الفحص', en: 'Inspection date' },
  technician: { ar: 'الفني', en: 'Technician' },
  models: { ar: 'النماذج', en: 'Models' },
  health: { ar: 'مؤشر صحة اللوح', en: 'Panel health index' },
  healthNote: { ar: 'قيمة تقديرية', en: 'Estimate' },
  defects: { ar: 'عيوب مكتشفة', en: 'Defects found' },
  reviewed: { ar: 'مناطق شذوذ تمت مراجعتها', en: 'Anomaly regions reviewed' },
  sectionImage: { ar: 'الصورة مع نتائج الاكتشاف', en: 'Image with detection results' },
  sectionHeatmap: { ar: 'خريطة الشذوذ', en: 'Anomaly map' },
  heatmapNote: {
    ar: 'درجات خام غير معايرة من نموذج الشذوذ، وليست احتمالات.',
    en: 'Raw, uncalibrated anomaly-model scores, not probabilities.',
  },
  sectionTable: { ar: 'جدول العيوب', en: 'Defects table' },
  colType: { ar: 'نوع العيب', en: 'Defect type' },
  colConfidence: { ar: 'الثقة', en: 'Confidence' },
  colArea: { ar: 'المساحة', en: 'Area' },
  colSeverity: { ar: 'الخطورة', en: 'Severity' },
  noDefects: { ar: 'لم تُكتشف عيوب فوق عتبة الثقة.', en: 'No defects above the confidence threshold.' },
  sectionRecommendations: { ar: 'التوصيات', en: 'Recommendations' },
  sectionNotes: { ar: 'ملاحظات الفني', en: 'Technician notes' },
  noNotes: { ar: 'لا توجد ملاحظات.', en: 'No notes.' },
  sectionRaw: { ar: 'البيانات الخام (JSON)', en: 'Raw data (JSON)' },
  signTechnician: { ar: 'توقيع الفني', en: 'Technician signature' },
  signSupervisor: { ar: 'اعتماد المشرف', en: 'Supervisor approval' },
  footerReviewed: { ar: 'تم إنشاء هذا التقرير آلياً ومراجعته بشرياً — Solar AI', en: 'Generated automatically and reviewed by a person — Solar AI' },
  footerDraft: { ar: 'مسودة: لم تُعتمد نتائج هذا الفحص بعد — Solar AI', en: 'Draft: the results of this inspection are not approved yet — Solar AI' },
  page: { ar: 'صفحة 1 من 1', en: 'Page 1 of 1' },
} as const

export type ReportStringKey = keyof typeof strings

const severity: Record<Severity, { ar: string; en: string }> = {
  high: { ar: 'عالية', en: 'High' },
  medium: { ar: 'متوسطة', en: 'Medium' },
  low: { ar: 'منخفضة', en: 'Low' },
}

function pick(value: { ar: string; en: string }, language: ReportLanguage) {
  if (language === 'bilingual') return value.ar === value.en ? value.ar : `${value.ar} / ${value.en}`
  return value[language]
}

export function reportText(language: ReportLanguage) {
  return {
    t: (key: ReportStringKey) => pick(strings[key], language),
    severity: (s: Severity) => pick(severity[s], language),
    localized: (value: { ar: string; en: string }) => pick(value, language),
    dir: language === 'en' ? ('ltr' as const) : ('rtl' as const),
    locale: language === 'en' ? ('en' as const) : ('ar' as const),
  }
}
