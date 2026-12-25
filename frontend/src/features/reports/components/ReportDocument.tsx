import { Sun } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { DefectTag } from '@/design-system/components'
import { cssVar } from '@/design-system/tokens'
import { overlayBoxes } from '@/features/detection/overlay'
import { DetectionCanvas } from '@/features/detection/components/DetectionCanvas'
import { LocaleContext, useLocale } from '@/lib/i18n/locale-context'
import { formatDate, formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Report, ReportLanguage, ReportSections, Severity } from '@/types/api'
import { reportText } from '../report-document-strings'

const severityOrder: Record<Severity, number> = { high: 0, medium: 1, low: 2 }
const severityColor: Record<Severity, string> = { high: 'text-danger', medium: 'text-warning', low: 'text-success' }

/**
 * Figma: A4 report page (06, 13:1651). Rendered at A4 proportions (794 px ≈ 210 mm) for screen preview
 * and printed as is (print CSS hides everything else). The PDF itself is rendered by the backend.
 */
export function ReportDocument({ report, language, sections }: { report: Report; language: ReportLanguage; sections: ReportSections }) {
  const { t, severity, dir, locale } = reportText(language)
  const ui = useLocale()
  const { inspection, results } = report
  const threshold = results.confidence_threshold
  const detections = results.detections.filter((d) => d.confidence >= threshold).sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity])
  const reviewed = results.anomaly.regions.filter((r) => r.decision !== 'pending').length
  // Numbered sections in document order, counting only the enabled ones.
  const numbered = (['annotated_image', 'anomaly_map', 'defects_table', 'recommendations', 'technician_notes', 'raw_json'] as const).filter(
    (key) => sections[key] && (key !== 'recommendations' || results.recommendations.length > 0),
  )
  const num = (key: (typeof numbered)[number]) => numbered.indexOf(key) + 1

  // Components inside the document (defect tags, box labels) follow the report language, not the UI language.
  const documentLocale = { ...ui, locale, dir }

  return (
    <LocaleContext.Provider value={documentLocale}>
      <article
        dir={dir}
        lang={locale}
        className="report-paper mx-auto flex w-full max-w-[794px] flex-col gap-6 bg-surface p-10 text-fg shadow-md print:max-w-none print:shadow-none"
      >
        <header className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-md bg-accent text-fg" aria-hidden>
                <Sun className="size-6" />
              </span>
              <div>
                <h2 className="text-h2 text-fg">{t('heading')}</h2>
                <p className="text-caption text-fg-secondary" dir="ltr">
                  {t('system')}
                </p>
              </div>
            </div>
            <div className="text-end">
              <p className="text-body-strong text-fg" dir="ltr">
                {report.id}
              </p>
              <p className="text-caption text-fg-secondary">
                {report.state === 'draft' ? t('draft') : `${t('issuedOn')} ${formatDate(report.issued_at, locale)}`}
              </p>
            </div>
          </div>
          <div className="h-[3px] rounded-full bg-accent" />
        </header>

        <dl className="grid grid-cols-2 gap-x-8 gap-y-3 rounded-md border border-border bg-subtle p-4">
          <Meta label={t('site')} value={inspection.site} />
          <Meta label={t('inspectionId')} value={<span dir="ltr">{inspection.id}</span>} />
          <Meta label={t('date')} value={formatDate(inspection.inspected_at, locale)} />
          <Meta label={t('panel')} value={<span dir="ltr">{`${inspection.panel_id} · ${inspection.panel_type}`}</span>} />
          <Meta
            label={t('models')}
            value={<span dir="ltr">{`${results.models.detector.name} ${results.models.detector.version} · ${results.models.anomaly.name} ${results.models.anomaly.version}`}</span>}
          />
          <Meta label={t('technician')} value={inspection.technician} />
        </dl>

        {sections.summary && (
          <div className="grid grid-cols-3 gap-3">
            <SummaryTile tone="status-warning" value={`${results.health.index}/100`} label={`${t('health')} (${t('healthNote')})`} />
            <SummaryTile tone="status-danger" value={String(detections.length)} label={t('defects')} />
            <SummaryTile tone="defect-anomaly" value={String(reviewed)} label={t('reviewed')} />
          </div>
        )}

        {sections.annotated_image && (
          <Section title={`${num('annotated_image')}. ${t('sectionImage')}`}>
            <div className="overflow-hidden rounded-md bg-sidebar">
              <DetectionCanvas
                image={results.image}
                boxes={overlayBoxes(results.detections, results.anomaly.regions, threshold)}
                heatmap={results.anomaly.map}
                showHeatmap={false}
                imageAlt={t('sectionImage')}
              />
            </div>
          </Section>
        )}

        {sections.anomaly_map && (
          <Section title={`${num('anomaly_map')}. ${t('sectionHeatmap')}`}>
            <div className="overflow-hidden rounded-md bg-sidebar">
              <DetectionCanvas
                image={results.image}
                boxes={overlayBoxes([], results.anomaly.regions, threshold)}
                heatmap={results.anomaly.map}
                showBoxes={false}
                imageAlt={t('sectionHeatmap')}
              />
            </div>
            <p className="text-caption text-fg-muted">{t('heatmapNote')}</p>
          </Section>
        )}

        {sections.defects_table && (
          <Section title={`${num('defects_table')}. ${t('sectionTable')}`}>
            {detections.length === 0 ? (
              <p className="text-body text-fg-secondary">{t('noDefects')}</p>
            ) : (
              <table className="w-full overflow-hidden rounded-md border border-border text-body">
                <thead className="bg-subtle text-label text-fg-secondary">
                  <tr>
                    <th className="px-4 py-2 text-start">{t('colType')}</th>
                    <th className="px-4 py-2 text-start">{t('colConfidence')}</th>
                    <th className="px-4 py-2 text-start">{t('colArea')}</th>
                    <th className="px-4 py-2 text-start">{t('colSeverity')}</th>
                  </tr>
                </thead>
                <tbody>
                  {detections.map((d) => (
                    <tr key={d.id} className="border-t border-border">
                      <td className="px-4 py-2.5">
                        <DefectTag type={d.class} />
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">{formatPercent(d.confidence)}</td>
                      <td className="px-4 py-2.5 tabular-nums">{formatPercent(d.area_ratio, 1)}</td>
                      <td className={cn('px-4 py-2.5 text-body-strong', severityColor[d.severity])}>{severity(d.severity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
        )}

        {sections.recommendations && results.recommendations.length > 0 && (
          <Section title={`${num('recommendations')}. ${t('sectionRecommendations')}`}>
            <ul className="list-disc space-y-2 ps-5 text-body text-fg-secondary">
              {results.recommendations.map((r) => (
                <li key={r.id}>
                  <span className="text-fg">{r.title}</span> — {r.detail}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {sections.technician_notes && (
          <Section title={`${num('technician_notes')}. ${t('sectionNotes')}`}>
            <p className="text-body whitespace-pre-wrap text-fg-secondary">{results.technician_notes || t('noNotes')}</p>
          </Section>
        )}

        {sections.raw_json && (
          <Section title={`${num('raw_json')}. ${t('sectionRaw')}`}>
            <pre dir="ltr" className="max-h-80 overflow-auto rounded-md bg-subtle p-3 text-caption print:max-h-none">
              {JSON.stringify({ detections: results.detections, anomaly_regions: results.anomaly.regions }, null, 2)}
            </pre>
          </Section>
        )}

        <div className="mt-2 grid grid-cols-2 gap-8 border-t border-border pt-6">
          <Signature label={t('signTechnician')} name={inspection.technician} />
          <Signature label={t('signSupervisor')} name={report.supervisor ?? '—'} />
        </div>

        <footer className="flex items-center justify-between gap-4 text-caption text-fg-muted">
          <span>{results.approved || report.state === 'issued' ? t('footerReviewed') : t('footerDraft')}</span>
          <span>{t('page')}</span>
        </footer>
      </article>
    </LocaleContext.Provider>
  )
}

function Meta({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-caption text-fg-muted">{label}</dt>
      <dd className="text-body-strong text-fg">{value}</dd>
    </div>
  )
}

function SummaryTile({ tone, value, label }: { tone: 'status-warning' | 'status-danger' | 'defect-anomaly'; value: string; label: string }) {
  const style = { '--tone': cssVar(tone) } as CSSProperties
  return (
    <div className="rounded-md bg-[color-mix(in_srgb,var(--tone)_10%,transparent)] p-4" style={style}>
      <p className="text-h1 text-(--tone)" dir="ltr">
        {value}
      </p>
      <p className="text-caption text-fg-secondary">{label}</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex break-inside-avoid flex-col gap-3">
      <h3 className="text-h3 text-fg">{title}</h3>
      {children}
    </section>
  )
}

function Signature({ label, name }: { label: string; name: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-caption text-fg-muted">{label}</span>
      <span className="border-b border-border-strong pb-2 text-body-strong text-fg">{name}</span>
    </div>
  )
}
