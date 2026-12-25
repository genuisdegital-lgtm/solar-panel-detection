import { AlertCircle, CheckCircle2, Circle, CloudUpload, History, Info, Loader2, Play, RotateCw, X, XCircle } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { paths } from '@/app/routes'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { toast } from '@/components/ui/toast'
import { useMessages } from '@/lib/i18n'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useCancelInspection, useRetryInspection } from '@/services/queries'
import type { InspectionDetail, ProcessingStep } from '@/types/api'
import { inspectionMessages } from '../inspection-messages'

const STEPS: ProcessingStep[] = ['upload', 'detection', 'anomaly', 'results']
type StepState = 'done' | 'active' | 'pending' | 'failed'

/**
 * Figma: Analysis Processing (11, 42:3249), Analysis Failed (12, 42:3425) and the draft state.
 * The step list shows the processing states reported by the backend (simulated by the mock API).
 */
export function ProcessingStatusCard({ inspection }: { inspection: InspectionDetail }) {
  const t = useMessages(inspectionMessages)
  const navigate = useNavigate()
  const retry = useRetryInspection()
  const cancel = useCancelInspection()

  const failed = inspection.state === 'failed'
  const draft = inspection.state === 'draft'
  const queued = inspection.state === 'queued'
  const percent = inspection.progress?.percent ?? 0
  const currentIndex = failed
    ? STEPS.indexOf(inspection.error?.step ?? 'anomaly')
    : queued
      ? 0
      : STEPS.indexOf(inspection.progress?.step ?? 'upload')

  const stateOf = (index: number): StepState => {
    if (draft) return 'pending'
    if (index < currentIndex) return 'done'
    if (index === currentIndex) return failed ? 'failed' : 'active'
    return 'pending'
  }

  const subtitles: Record<ProcessingStep, string> = {
    upload: t.steps.upload.subtitle(inspection.image.filename, formatBytes(inspection.image.size_bytes)),
    detection: t.steps.detection.subtitle(inspection.models.detector.name),
    anomaly: t.steps.anomaly.subtitle(inspection.models.anomaly.name),
    results: t.steps.results.subtitle,
  }

  const onRetry = () =>
    retry.mutate(inspection.id, {
      onError: (error) => toast('error', t.loadError, error.message),
    })

  const onCancel = () =>
    cancel.mutate(inspection.id, {
      onSuccess: () => toast('info', t.processing.cancelled),
      onError: (error) => toast('error', t.loadError, error.message),
    })

  return (
    <Card className="flex flex-col items-center gap-6 px-6 py-8 sm:px-12">
      <div className="flex max-w-[560px] flex-col items-center gap-3 text-center">
        <span
          className={cn(
            'grid size-14 place-items-center rounded-full [&_svg]:size-6',
            failed ? 'bg-danger-soft text-danger' : draft ? 'bg-canvas text-fg-secondary' : 'bg-primary-soft text-primary',
          )}
          aria-hidden
        >
          {failed ? <XCircle /> : draft ? <AlertCircle /> : <Loader2 className="animate-spin" />}
        </span>
        <h3 className="text-h2 text-fg" aria-live="polite">
          {failed ? t.failed.title : draft ? t.draft.title : queued ? t.processing.queuedTitle : t.processing.title}
        </h3>
        <p className="text-body-lg text-fg-secondary">
          {failed ? t.failed.description : draft ? t.draft.description : t.processing.description}
        </p>
      </div>

      <div className="flex w-full max-w-[560px] flex-col gap-4">
        {!failed && !draft && (
          <div className="flex flex-col gap-2">
            <div className="flex items-end justify-between">
              <span className="text-caption text-fg-secondary">{t.processing.stepOf(currentIndex + 1, STEPS.length)}</span>
              <span className="text-h1 text-fg tabular-nums">{percent}%</span>
            </div>
            <Progress value={percent} aria-label={t.processing.title} />
          </div>
        )}

        <ol className="flex flex-col gap-1">
          {STEPS.map((step, index) => {
            const state = stateOf(index)
            return (
              <li
                key={step}
                className={cn(
                  'flex items-center gap-3 rounded-md px-3 py-3',
                  state === 'active' && 'bg-primary-soft',
                  state === 'failed' && 'bg-danger-soft',
                )}
              >
                <StepIcon state={state} />
                <div className="min-w-0 flex-1">
                  <p className={cn('text-body-strong', state === 'pending' ? 'text-fg-secondary' : 'text-fg')}>{t.steps[step].title}</p>
                  <p className="truncate text-caption text-fg-muted">{subtitles[step]}</p>
                </div>
                <span
                  className={cn(
                    'text-caption',
                    state === 'done' && 'text-success',
                    state === 'active' && 'text-primary',
                    state === 'failed' && 'text-danger',
                    state === 'pending' && 'text-fg-muted',
                  )}
                >
                  {t.stepState[state]}
                </span>
              </li>
            )
          })}
        </ol>

        {failed && inspection.error && (
          <div className="flex items-start gap-3 rounded-md border border-border px-4 py-3">
            <Info className="mt-0.5 size-[18px] shrink-0 text-fg-secondary" aria-hidden />
            <div>
              <p className="text-body-strong text-fg">{t.failed.details}</p>
              <p className="text-caption text-fg-secondary">{t.failed.code(inspection.error.code, inspection.error.message)}</p>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {failed && (
          <>
            <Button icon={<RotateCw />} onClick={onRetry} loading={retry.isPending}>
              {t.failed.retry}
            </Button>
            <Button variant="secondary" icon={<CloudUpload />} onClick={() => navigate(paths.newInspection)}>
              {t.failed.newImage}
            </Button>
          </>
        )}
        {draft && (
          <Button icon={<Play className="rtl:-scale-x-100" />} onClick={onRetry} loading={retry.isPending}>
            {t.draft.start}
          </Button>
        )}
        {!failed && !draft && (
          <>
            <Button asChild variant="secondary" icon={<History />}>
              <Link to={paths.inspections}>{t.processing.back}</Link>
            </Button>
            <Button variant="ghost" icon={<X />} onClick={onCancel} loading={cancel.isPending}>
              {t.processing.cancel}
            </Button>
          </>
        )}
      </div>
    </Card>
  )
}

function StepIcon({ state }: { state: StepState }) {
  const cls = 'size-5 shrink-0'
  if (state === 'done') return <CheckCircle2 className={cn(cls, 'text-success')} aria-hidden />
  if (state === 'active') return <Loader2 className={cn(cls, 'animate-spin text-primary')} aria-hidden />
  if (state === 'failed') return <XCircle className={cn(cls, 'text-danger')} aria-hidden />
  return <Circle className={cn(cls, 'text-fg-muted')} aria-hidden />
}
