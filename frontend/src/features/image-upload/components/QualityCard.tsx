import { AlertTriangle, CheckCircle2, ImageIcon, Loader2, ServerCog, Sun, XCircle } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { cssVar } from '@/design-system/tokens'
import { useMessages } from '@/lib/i18n'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { CheckStatus, QualityReport } from '../image-quality'
import type { SelectedImage } from './ImageDropzone'
import { uploadMessages } from '../upload-messages'

/**
 * Figma: "فحص جودة الصورة" card. Shows only checks the browser can compute (resolution, sharpness,
 * exposure). Angle and framing are marked as checked by the server instead of inventing a result.
 */
export function QualityCard({ image, report, analysing }: { image: SelectedImage | null; report: QualityReport | null; analysing: boolean }) {
  const t = useMessages(uploadMessages)
  const worst: CheckStatus | null = report
    ? [report.resolution, report.sharpnessStatus, report.exposureStatus].includes('fail')
      ? 'fail'
      : [report.sharpnessStatus, report.exposureStatus].includes('warn')
        ? 'warn'
        : 'pass'
    : null

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader
        title={t.quality.title}
        subtitle={t.quality.subtitle}
        action={
          worst && (
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-label whitespace-nowrap',
                worst === 'pass' && 'bg-success-soft text-success',
                worst === 'warn' && 'bg-warning-soft text-warning',
                worst === 'fail' && 'bg-danger-soft text-danger',
              )}
            >
              {worst === 'fail' ? <XCircle className="size-3.5" aria-hidden /> : <CheckCircle2 className="size-3.5" aria-hidden />}
              {worst === 'pass' ? t.quality.valid : worst === 'warn' ? t.quality.warning : t.quality.invalid}
            </span>
          )
        }
      />

      {!image ? (
        <p className="rounded-[12px] bg-subtle px-4 py-10 text-center text-body text-fg-secondary">{t.quality.empty}</p>
      ) : (
        <>
          <div className="relative overflow-hidden rounded-[12px] bg-sidebar">
            <img src={image.previewUrl} alt="" className="aspect-[4/3] w-full object-contain" />
            <span className="absolute end-2 top-2 inline-flex max-w-[80%] items-center gap-1.5 rounded-sm bg-sidebar/75 px-2 py-1 text-caption text-on-dark" dir="ltr">
              <ImageIcon className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">
                {image.file.name} · {formatBytes(image.file.size)}
              </span>
            </span>
          </div>

          {analysing || !report ? (
            <p className="flex items-center gap-2 text-body text-fg-secondary" aria-live="polite">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {t.quality.analysing}
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-body-strong text-fg">{t.quality.overall}</span>
                  <span className="text-body-strong text-success tabular-nums">{report.score} / 100</span>
                </div>
                <Progress
                  value={report.score}
                  color={cssVar(worst === 'fail' ? 'status-danger' : worst === 'warn' ? 'status-warning' : 'status-success')}
                  aria-label={t.quality.overall}
                />
                <p className="text-caption text-fg-muted">{t.quality.localNote}</p>
              </div>
              <ul className="flex flex-col">
                <CheckRow status={report.resolution} label={t.quality.resolution} value={t.quality.resolutionValue(report.width, report.height)} />
                <CheckRow status={report.sharpnessStatus} label={t.quality.sharpness} value={t.quality.sharpnessValue[report.sharpnessStatus](report.sharpness)} />
                <CheckRow status={report.exposureStatus} label={t.quality.exposure} value={t.quality.exposureValue[report.exposureStatus]} />
                <CheckRow status="server" label={t.quality.angle} value={t.quality.serverCheck} />
                <CheckRow status="server" label={t.quality.frame} value={t.quality.serverCheck} />
              </ul>
            </>
          )}
        </>
      )}

      <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2.5 text-caption text-fg-secondary">
        <Sun className="mt-px size-4 shrink-0 text-warning" aria-hidden />
        {t.quality.tip}
      </p>
    </Card>
  )
}

function CheckRow({ status, label, value }: { status: CheckStatus | 'server'; label: string; value: string }) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-b-0">
      <span className="flex items-center gap-2 text-body text-fg">
        {status === 'pass' && <CheckCircle2 className="size-4 text-success" aria-hidden />}
        {status === 'warn' && <AlertTriangle className="size-4 text-warning" aria-hidden />}
        {status === 'fail' && <XCircle className="size-4 text-danger" aria-hidden />}
        {status === 'server' && <ServerCog className="size-4 text-fg-muted" aria-hidden />}
        {label}
      </span>
      <span
        className={cn(
          'text-end text-caption',
          status === 'warn' ? 'text-warning' : status === 'fail' ? 'text-danger' : status === 'server' ? 'text-fg-muted' : 'text-fg-secondary',
        )}
      >
        {value}
      </span>
    </li>
  )
}
