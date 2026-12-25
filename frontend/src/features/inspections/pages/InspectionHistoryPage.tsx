import { AlertTriangle, CalendarDays, CheckCircle2, CirclePlus, Download, MapPin, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { paths } from '@/app/routes'
import { PageContainer } from '@/components/layout/PageContainer'
import { QueryError } from '@/components/shared/QueryState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Pagination } from '@/components/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { StateMessage } from '@/components/ui/state-message'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from '@/components/ui/toast'
import { DefectSwatch } from '@/design-system/components'
import { defectClasses, type DefectClass } from '@/design-system/tokens'
import { defectLabels } from '@/design-system/tokens/domain'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { downloadBlob } from '@/lib/download'
import { formatMonth, formatNumber } from '@/lib/format'
import { useLocale, useMessages } from '@/lib/i18n'
import { api } from '@/services/api'
import { useInspections, useLookups } from '@/services/queries'
import type { InspectionListQuery } from '@/types/api'
import { InspectionTable } from '../components/InspectionTable'
import { historyMessages } from '../history-messages'

type Status = NonNullable<InspectionListQuery['status']>
const STATUSES: Status[] = ['all', 'needs_review', 'processing', 'completed', 'failed']
const PAGE_SIZE = 9
const ALL = 'all'

/** Last 12 months as YYYY-MM, newest first. */
function recentMonths(): string[] {
  const now = new Date()
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}

/**
 * Figma: Inspection History (05, 12:1257). Filters live in the URL so the view can be shared and survives reload.
 * Data: GET /api/v1/inspections?status=&site=&defect_class=&month=&q=&sort=&page=&page_size=
 */
export default function InspectionHistoryPage() {
  const t = useMessages(historyMessages)
  const { locale } = useLocale()
  const [params, setParams] = useSearchParams()
  const lookups = useLookups()

  const status = (STATUSES.find((s) => s === params.get('status')) ?? 'all') as Status
  const page = Math.max(1, Number(params.get('page')) || 1)
  const site = params.get('site') ?? ''
  const defect = (defectClasses.find((c) => c === params.get('defect')) ?? '') as DefectClass | ''
  const month = params.get('month') ?? ''
  const sort = params.get('sort') === 'asc' ? 'asc' : 'desc'
  const qParam = params.get('q') ?? ''

  const [search, setSearch] = useState(qParam)
  const [syncedQ, setSyncedQ] = useState(qParam)
  // Keep the box in sync when the URL changes from elsewhere (e.g. the top-bar search).
  if (qParam !== syncedQ) {
    setSyncedQ(qParam)
    setSearch(qParam)
  }
  const debounced = useDebouncedValue(search)

  const update = (changes: Record<string, string | null>, resetPage = true) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(changes)) {
          if (value === null || value === '' || value === ALL) next.delete(key)
          else next.set(key, value)
        }
        if (resetPage) next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  useEffect(() => {
    if (debounced.trim() !== qParam) update({ q: debounced.trim() || null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  const query: InspectionListQuery = {
    page,
    page_size: PAGE_SIZE,
    status,
    site: site || undefined,
    defect_class: defect || undefined,
    month: month || undefined,
    q: qParam || undefined,
    sort: sort === 'asc' ? 'inspected_at:asc' : 'inspected_at:desc',
  }
  const list = useInspections(query)
  const data = list.data
  const pageCount = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1
  const hasFilters = Boolean(site || defect || month || qParam || status !== 'all')

  const [exporting, setExporting] = useState(false)
  const exportCsv = async () => {
    setExporting(true)
    try {
      downloadBlob(await api.exportInspectionsCsv({ ...query, page: undefined, page_size: undefined }), `inspections-${new Date().toISOString().slice(0, 10)}.csv`)
      toast('success', t.exported)
    } catch (error) {
      toast('error', t.exportFailed, error instanceof Error ? error.message : undefined)
    } finally {
      setExporting(false)
    }
  }

  const from = data && data.total > 0 ? (page - 1) * PAGE_SIZE + 1 : 0
  const to = data ? Math.min(page * PAGE_SIZE, data.total) : 0

  return (
    <PageContainer>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-h1 text-fg">{t.title}</h2>
          <p className="text-body text-fg-secondary">{t.subtitle(formatNumber(data?.counts.all ?? 0))}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" icon={<Download />} onClick={exportCsv} loading={exporting}>
            {t.exportCsv}
          </Button>
          <Button asChild icon={<CirclePlus />}>
            <Link to={paths.newInspection}>{t.newInspection}</Link>
          </Button>
        </div>
      </div>

      <Card className="flex flex-col gap-0 overflow-hidden p-0">
        <Tabs value={status} onValueChange={(v) => update({ status: v })}>
          <TabsList aria-label={t.tabsLabel} className="overflow-x-auto">
            {STATUSES.map((s) => (
              <TabsTrigger key={s} value={s} count={data ? formatNumber(data.counts[s]) : undefined}>
                {t.tabs[s]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={month || ALL} onValueChange={(v) => update({ month: v })}>
              <SelectTrigger appearance="chip" icon={<CalendarDays />} aria-label={t.month}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t.allMonths}</SelectItem>
                {recentMonths().map((m) => (
                  <SelectItem key={m} value={m}>
                    {formatMonth(m, locale)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={site || ALL} onValueChange={(v) => update({ site: v })}>
              <SelectTrigger appearance="chip" icon={<MapPin />} aria-label={t.site} className="max-w-[260px]">
                {site ? t.sitePrefix(site) : t.siteAll}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t.siteAll}</SelectItem>
                {lookups.data?.sites.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={defect || ALL} onValueChange={(v) => update({ defect: v })}>
              <SelectTrigger appearance="chip" icon={<AlertTriangle />} aria-label={t.defectType}>
                {defect ? defectLabels[defect].short[locale] : t.defectType}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t.allDefects}</SelectItem>
                {defectClasses.map((c) => (
                  <SelectItem key={c} value={c}>
                    <span className="flex items-center gap-2">
                      <DefectSwatch type={c} />
                      {defectLabels[c].full[locale]}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={(v) => update({ status: v })}>
              <SelectTrigger appearance="chip" icon={<CheckCircle2 />} aria-label={t.status}>
                {status === 'all' ? t.status : t.tabs[status]}
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t.tabs[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                icon={<X />}
                onClick={() => {
                  setSearch('')
                  setParams(new URLSearchParams(), { replace: true })
                }}
              >
                {t.clear}
              </Button>
            )}
          </div>
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.search}
            aria-label={t.search}
            icon={<Search />}
            boxClassName="h-10 w-full sm:w-[280px]"
          />
        </div>

        {list.isError ? (
          <div className="p-6">
            <QueryError error={list.error} onRetry={() => void list.refetch()} title={t.loadError} />
          </div>
        ) : data && data.items.length === 0 ? (
          <StateMessage
            type={hasFilters ? 'no-results' : 'empty'}
            title={hasFilters ? t.noResults : t.empty}
            description={hasFilters ? t.noResultsBody : t.emptyBody}
            action={
              !hasFilters && (
                <Button asChild icon={<CirclePlus />}>
                  <Link to={paths.newInspection}>{t.newInspection}</Link>
                </Button>
              )
            }
          />
        ) : (
          <InspectionTable
            items={data?.items}
            loading={list.isPending}
            skeletonRows={PAGE_SIZE}
            dateSort={sort}
            onDateSort={() => update({ sort: sort === 'desc' ? 'asc' : null }, false)}
          />
        )}

        {data && data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <p className="text-caption text-fg-secondary">{t.showing(formatNumber(from), formatNumber(to), formatNumber(data.total))}</p>
            <Pagination page={page} pageCount={pageCount} onPageChange={(p) => update({ page: String(p) }, false)} />
          </div>
        )}
      </Card>
    </PageContainer>
  )
}
