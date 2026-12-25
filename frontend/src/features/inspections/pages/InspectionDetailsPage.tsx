import { CheckCircle2, Download, History, Share2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { paths } from '@/app/routes'
import { PageContainer } from '@/components/layout/PageContainer'
import { MockNotice } from '@/components/shared/MockNotice'
import { QueryError } from '@/components/shared/QueryState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { StateMessage } from '@/components/ui/state-message'
import { toast } from '@/components/ui/toast'
import { useMessages } from '@/lib/i18n'
import { ApiError } from '@/services/api'
import { useApproveResults, useInspection, useInspectionResults, usePreferences } from '@/services/queries'
import type { InspectionDetail, InspectionResults } from '@/types/api'
import { InspectionHeader } from '../components/InspectionHeader'
import { InspectionResultsView } from '../components/InspectionResultsView'
import { ProcessingStatusCard } from '../components/ProcessingStatusCard'
import { inspectionMessages } from '../inspection-messages'

/** /inspections/:id: processing (11), failed (12), draft, or results (04) depending on the inspection state. */
export default function InspectionDetailsPage() {
  const { inspectionId = '' } = useParams()
  const t = useMessages(inspectionMessages)
  const inspection = useInspection(inspectionId)
  const completed = inspection.data?.state === 'completed'
  const results = useInspectionResults(inspectionId, completed)
  const preferences = usePreferences()

  if (inspection.isPending) return <DetailsSkeleton />
  if (inspection.isError)
    return (
      <PageContainer>
        <QueryError
          error={inspection.error}
          onRetry={() => void inspection.refetch()}
          title={t.loadError}
          notFound={
            <Card>
              <StateMessage
                type="no-results"
                title={t.notFound}
                description={t.notFoundBody}
                action={
                  <Button asChild variant="secondary" icon={<History />}>
                    <Link to={paths.inspections}>{t.backToHistory}</Link>
                  </Button>
                }
              />
            </Card>
          }
        />
      </PageContainer>
    )

  const detail = inspection.data

  if (!completed)
    return (
      <PageContainer>
        <InspectionHeader inspection={detail} />
        <ProcessingStatusCard inspection={detail} />
      </PageContainer>
    )

  return (
    <PageContainer>
      <InspectionHeader inspection={detail} results={results.data} actions={results.data && <ResultActions inspection={detail} results={results.data} />} />
      <MockNotice>{t.mockNotice}</MockNotice>
      {results.isPending && <ResultsSkeleton />}
      {results.isError && <QueryError error={results.error} onRetry={() => void results.refetch()} title={t.loadError} />}
      {results.data && preferences.isFetched && (
        <InspectionResultsView
          key={detail.id}
          inspection={detail}
          results={results.data}
          defaultHeatmap={preferences.data?.show_heatmap_by_default ?? true}
          defaultThreshold={preferences.data?.confidence_threshold}
        />
      )}
    </PageContainer>
  )
}

function ResultActions({ inspection, results }: { inspection: InspectionDetail; results: InspectionResults }) {
  const t = useMessages(inspectionMessages)
  const navigate = useNavigate()
  const approve = useApproveResults(inspection.id)
  const [open, setOpen] = useState(false)

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast('success', t.shareCopied)
    } catch {
      toast('error', t.shareFailed)
    }
  }

  const confirmApprove = () =>
    approve.mutate(undefined, {
      onSuccess: ({ report_id }) => {
        setOpen(false)
        toast('success', t.approvedToast, t.approvedToastBody(report_id))
      },
      onError: (error) => {
        setOpen(false)
        if (error instanceof ApiError && error.code === 'REVIEW_INCOMPLETE') toast('warning', t.reviewIncomplete, t.reviewIncompleteBody)
        else toast('error', t.loadError, error.message)
      },
    })

  return (
    <>
      {results.approved ? (
        <Button variant="secondary" icon={<CheckCircle2 />} disabled>
          {t.actions.approved}
        </Button>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <Button icon={<CheckCircle2 />} onClick={() => setOpen(true)}>
            {t.actions.approve}
          </Button>
          <DialogContent
            title={t.approveDialog.title}
            description={t.approveDialog.description}
            footer={
              <>
                <DialogClose asChild>
                  <Button variant="secondary" className="flex-1">
                    {t.approveDialog.cancel}
                  </Button>
                </DialogClose>
                <Button className="flex-1" icon={<CheckCircle2 />} onClick={confirmApprove} loading={approve.isPending}>
                  {t.approveDialog.confirm}
                </Button>
              </>
            }
          />
        </Dialog>
      )}
      <Button
        variant="secondary"
        icon={<Download />}
        disabled={!inspection.report_id}
        onClick={() => inspection.report_id && navigate(paths.report(inspection.report_id))}
      >
        {t.actions.exportPdf}
      </Button>
      <Button variant="secondary" icon={<Share2 />} onClick={share}>
        {t.actions.share}
      </Button>
    </>
  )
}

function DetailsSkeleton() {
  return (
    <PageContainer aria-busy>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-80" />
        <Skeleton className="h-4 w-96" />
      </div>
      <ResultsSkeleton />
    </PageContainer>
  )
}

function ResultsSkeleton() {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]" aria-busy>
      <Skeleton className="aspect-[720/520] rounded-lg" />
      <div className="flex flex-col gap-6">
        <Skeleton className="h-56 rounded-lg" />
        <Skeleton className="h-80 rounded-lg" />
      </div>
    </div>
  )
}
