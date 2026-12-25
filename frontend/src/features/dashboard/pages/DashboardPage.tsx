import { AlertTriangle, ArrowLeft, CalendarDays, CheckCircle2, CirclePlus, Download, FileText, UserCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { paths } from '@/app/routes'
import { PageContainer } from '@/components/layout/PageContainer'
import { QueryError } from '@/components/shared/QueryState'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import { StatCard } from '@/design-system/components'
import { useAuth } from '@/features/auth/auth-context'
import { InspectionTable } from '@/features/inspections/components/InspectionTable'
import { downloadBlob } from '@/lib/download'
import { formatDelta, formatNumber } from '@/lib/format'
import { useMessages } from '@/lib/i18n'
import { api } from '@/services/api'
import { useDashboardStatistics } from '@/services/queries'
import { DailyInspectionsCard } from '../components/DailyInspectionsCard'
import { DefectDistributionCard } from '../components/DefectDistributionCard'
import { ReviewQueueCard } from '../components/ReviewQueueCard'
import { dashboardMessages } from '../dashboard-messages'

const PERIODS = [7, 30, 90] as const

/** Figma: Dashboard (02, 8:202). Data: GET /api/v1/dashboard/statistics?period_days=… */
export default function DashboardPage() {
  const t = useMessages(dashboardMessages)
  const { user } = useAuth()
  const [period, setPeriod] = useState<number>(30)
  const [exporting, setExporting] = useState(false)
  const stats = useDashboardStatistics(period)

  const name = user?.full_name.split(' ').slice(0, 2).join(' ') ?? ''
  const [morning] = useState(() => new Date().getHours() < 12)

  const exportCsv = async () => {
    setExporting(true)
    try {
      downloadBlob(await api.exportInspectionsCsv({ status: 'all' }), `inspections-${new Date().toISOString().slice(0, 10)}.csv`)
      toast('success', t.exported)
    } catch (error) {
      toast('error', t.exportFailed, error instanceof Error ? error.message : undefined)
    } finally {
      setExporting(false)
    }
  }

  const data = stats.data

  return (
    <PageContainer>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-h1 text-fg">
            {t.greeting(morning, name)} {morning ? '☀️' : ''}
          </h2>
          <p className="text-body text-fg-secondary">{t.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild icon={<CirclePlus />}>
            <Link to={paths.newInspection}>{t.newInspection}</Link>
          </Button>
          <Select value={String(period)} onValueChange={(v) => setPeriod(Number(v))}>
            <SelectTrigger appearance="chip" icon={<CalendarDays />} aria-label={t.period}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map((p) => (
                <SelectItem key={p} value={String(p)}>
                  {t.periods[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="secondary" icon={<Download />} onClick={exportCsv} loading={exporting}>
            {t.export}
          </Button>
        </div>
      </div>

      {stats.isError && <QueryError error={stats.error} onRetry={() => void stats.refetch()} title={t.loadError} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy={stats.isPending}>
        {data ? (
          <>
            <StatCard
              icon={<FileText />}
              value={formatNumber(data.total_inspections.value)}
              title={t.kpi.total}
              caption={t.kpi.totalCaption}
              delta={formatDelta(data.total_inspections.delta_pct)}
              direction={data.total_inspections.delta_pct >= 0 ? 'up' : 'down'}
              sentiment={data.total_inspections.delta_pct >= 0 ? 'good' : 'bad'}
            />
            <StatCard
              icon={<CheckCircle2 />}
              value={`${Math.round(data.healthy_ratio.value * 100)}%`}
              title={t.kpi.healthy}
              caption={t.kpi.healthyCaption}
              delta={formatDelta(data.healthy_ratio.delta_pct)}
              direction={data.healthy_ratio.delta_pct >= 0 ? 'up' : 'down'}
              sentiment={data.healthy_ratio.delta_pct >= 0 ? 'good' : 'bad'}
            />
            <StatCard
              icon={<AlertTriangle />}
              value={formatNumber(data.defects_found.value)}
              title={t.kpi.defects}
              caption={t.kpi.defectsCaption(data.defects_found.class_count)}
              delta={formatDelta(data.defects_found.delta_pct)}
              direction={data.defects_found.delta_pct >= 0 ? 'up' : 'down'}
              // Fewer defects is good.
              sentiment={data.defects_found.delta_pct <= 0 ? 'good' : 'bad'}
            />
            <StatCard
              icon={<UserCheck />}
              value={formatNumber(data.pending_review.value)}
              title={t.kpi.review}
              caption={t.kpi.reviewCaption}
              delta={formatDelta(data.pending_review.delta, '')}
              direction={data.pending_review.delta >= 0 ? 'up' : 'down'}
              sentiment="good"
            />
          </>
        ) : (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[178px] rounded-lg" />)
        )}
      </div>

      {data ? <ReviewQueueCard items={data.review_queue} pending={data.pending_review.value} /> : <Skeleton className="h-[150px] rounded-lg" />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {data ? <DailyInspectionsCard data={data.daily} /> : <Skeleton className="h-[360px] rounded-lg" />}
        {data ? <DefectDistributionCard data={data.defect_distribution} /> : <Skeleton className="h-[360px] rounded-lg" />}
      </div>

      <Card className="flex flex-col gap-0 p-0">
        <CardHeader
          className="p-6"
          title={t.recent.title}
          subtitle={t.recent.subtitle}
          action={
            <Link to={paths.inspections} className="flex items-center gap-1.5 rounded-sm text-body-strong text-primary outline-none hover:text-primary-hover focus-visible:shadow-focus">
              {t.recent.viewAll}
              <ArrowLeft className="size-4 ltr:-scale-x-100" aria-hidden />
            </Link>
          }
        />
        <InspectionTable items={data?.recent} loading={stats.isPending} />
        {data && data.recent.length === 0 && <p className="p-6 text-body text-fg-secondary">{t.recent.empty}</p>}
      </Card>
    </PageContainer>
  )
}
