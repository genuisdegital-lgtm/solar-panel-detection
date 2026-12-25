import { Download, ExternalLink, FileText, Mail, Printer, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { z } from 'zod'
import { paths } from '@/app/routes'
import { PageContainer } from '@/components/layout/PageContainer'
import { QueryError } from '@/components/shared/QueryState'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Skeleton } from '@/components/ui/skeleton'
import { StateMessage } from '@/components/ui/state-message'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toast'
import { downloadBlob } from '@/lib/download'
import { useMessages } from '@/lib/i18n'
import { api, ApiError } from '@/services/api'
import { usePreferences, useReport } from '@/services/queries'
import type { Report, ReportLanguage, ReportSections } from '@/types/api'
import { ReportDocument } from '../components/ReportDocument'
import { reportMessages } from '../report-messages'

const SECTION_KEYS: (keyof ReportSections)[] = ['summary', 'annotated_image', 'anomaly_map', 'defects_table', 'recommendations', 'technician_notes', 'raw_json']
const DEFAULT_SECTIONS: ReportSections = {
  summary: true,
  annotated_image: true,
  anomaly_map: true,
  defects_table: true,
  recommendations: true,
  technician_notes: true,
  raw_json: false,
}

/**
 * Figma: Inspection Report (06, 13:1651). A4 preview + report settings. "تنزيل PDF" asks the backend
 * (GET /api/v1/reports/{id}/pdf); without a backend PDF renderer it falls back to the browser print dialog.
 */
export default function ReportPage() {
  const { reportId = '' } = useParams()
  const t = useMessages(reportMessages)
  const report = useReport(reportId)

  if (report.isPending)
    return (
      <PageContainer aria-busy>
        <Skeleton className="h-12 w-96" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Skeleton className="h-[1000px] rounded-lg" />
          <Skeleton className="h-[420px] rounded-lg" />
        </div>
      </PageContainer>
    )

  if (report.isError)
    return (
      <PageContainer>
        <QueryError
          error={report.error}
          onRetry={() => void report.refetch()}
          title={t.page.loadError}
          notFound={
            <Card>
              <StateMessage
                type="no-results"
                title={t.page.notFound}
                description={t.page.notFoundBody}
                action={
                  <Button asChild variant="secondary" icon={<FileText />}>
                    <Link to={paths.reports}>{t.page.back}</Link>
                  </Button>
                }
              />
            </Card>
          }
        />
      </PageContainer>
    )

  return <ReportView report={report.data} />
}

function ReportView({ report }: { report: Report }) {
  const t = useMessages(reportMessages)
  const preferences = usePreferences()
  const [params, setParams] = useSearchParams()
  const [chosenLanguage, setLanguage] = useState<ReportLanguage | null>(null)
  // Drafts start in the user's default report language; issued reports in the language they were issued in.
  const language = chosenLanguage ?? (report.state === 'draft' && preferences.data ? preferences.data.default_report_language : report.language)
  const [sections, setSections] = useState<ReportSections>(DEFAULT_SECTIONS)
  const [downloading, setDownloading] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)
  const autoDownload = useRef(params.get('download') === '1')

  const download = async () => {
    setDownloading(true)
    try {
      const blob = await api.downloadReportPdf(report.id, { language, sections })
      downloadBlob(blob, `${report.id}.pdf`)
      toast('success', t.page.pdfReady)
    } catch (error) {
      if (error instanceof ApiError && error.status === 501) {
        toast('info', t.page.pdfFallback, t.page.pdfFallbackBody)
        window.setTimeout(() => window.print(), 300)
      } else {
        toast('error', t.page.pdfFailed, error instanceof Error ? error.message : undefined)
      }
    } finally {
      setDownloading(false)
    }
  }

  // "Download" from the reports list opens this page with ?download=1.
  useEffect(() => {
    if (!autoDownload.current) return
    autoDownload.current = false
    setParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('download')
      return next
    }, { replace: true })
    void download()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const languageOptions = (['ar', 'bilingual', 'en'] as ReportLanguage[]).map((value) => ({ value, label: t.languages[value] }))

  return (
    <PageContainer>
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h2 className="text-h1 text-fg">
            {t.page.title('')}
            <span dir="ltr">{report.id}</span>
          </h2>
          <p className="text-body text-fg-secondary">{t.page.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button icon={<Download />} onClick={download} loading={downloading}>
            {t.page.download}
          </Button>
          <Button variant="secondary" icon={<Printer />} onClick={() => window.print()}>
            {t.page.print}
          </Button>
          <Button variant="secondary" icon={<Mail />} onClick={() => setEmailOpen(true)}>
            {t.page.email}
          </Button>
        </div>
      </div>

      {report.state === 'draft' && (
        <p className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-warning-soft px-4 py-3 text-caption text-warning print:hidden">
          {t.page.draftNotice}
          <Link to={paths.inspection(report.inspection_id)} className="inline-flex items-center gap-1 text-label underline">
            {t.page.openResults}
            <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px] print:block">
        <div className="overflow-x-auto rounded-lg bg-border/60 p-4 sm:p-8 print:overflow-visible print:bg-transparent print:p-0">
          <ReportDocument report={report} language={language} sections={sections} />
        </div>

        <Card className="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--topbar-height)+24px)] print:hidden">
          <CardHeader title={t.page.settings} />
          <div className="flex flex-col gap-1">
            <p className="text-overline text-fg-muted">{t.page.sections}</p>
            <ul className="flex flex-col">
              {SECTION_KEYS.map((key) => (
                <li key={key} className="flex items-center justify-between gap-3 py-2">
                  <label htmlFor={`section-${key}`} className="text-body text-fg">
                    {t.page.sectionNames[key]}
                  </label>
                  <Switch
                    id={`section-${key}`}
                    checked={sections[key]}
                    onCheckedChange={(checked) => setSections((s) => ({ ...s, [key]: checked }))}
                  />
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-overline text-fg-muted">{t.page.languageFormat}</p>
            <SegmentedControl value={language} onValueChange={setLanguage} options={languageOptions} aria-label={t.page.languageFormat} className="w-full [&>*]:flex-1" />
          </div>
          <div className="flex items-center justify-between border-t border-border pt-3 text-body">
            <span className="text-fg-secondary">{t.page.pageSize}</span>
            <span className="text-body-strong text-fg">{t.page.pageSizeValue}</span>
          </div>
        </Card>
      </div>

      <EmailDialog open={emailOpen} onOpenChange={setEmailOpen} reportId={report.id} language={language} />
    </PageContainer>
  )
}

const emailSchema = z.string().trim().email()

function EmailDialog({ open, onOpenChange, reportId, language }: { open: boolean; onOpenChange: (open: boolean) => void; reportId: string; language: ReportLanguage }) {
  const t = useMessages(reportMessages)
  const [to, setTo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const send = async () => {
    if (!emailSchema.safeParse(to).success) {
      setError(t.page.emailDialog.invalid)
      return
    }
    setSending(true)
    try {
      await api.emailReport(reportId, { to: to.trim(), language })
      toast('success', t.page.emailDialog.sent, to.trim())
      onOpenChange(false)
      setTo('')
    } catch (e) {
      toast('error', t.page.emailDialog.failed, e instanceof Error ? e.message : undefined)
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t.page.emailDialog.title}
        description={t.page.emailDialog.description}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" className="flex-1">
                {t.page.emailDialog.cancel}
              </Button>
            </DialogClose>
            <Button className="flex-1" icon={<Send className="rtl:-scale-x-100" />} onClick={send} loading={sending}>
              {t.page.emailDialog.send}
            </Button>
          </>
        }
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <FormField label={t.page.emailDialog.to} error={error}>
            <Input
              type="email"
              dir="ltr"
              icon={<Mail />}
              value={to}
              onChange={(e) => {
                setTo(e.target.value)
                setError(null)
              }}
              autoFocus
            />
          </FormField>
        </form>
      </DialogContent>
    </Dialog>
  )
}
