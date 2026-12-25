import { CalendarDays, CheckCircle2, Download, Eye, FileText, Globe, MapPin, MoreHorizontal, Search, ScanSearch, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { paths } from '@/app/routes'
import { PageContainer } from '@/components/layout/PageContainer'
import { QueryError } from '@/components/shared/QueryState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Pagination } from '@/components/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { StateMessage } from '@/components/ui/state-message'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from '@/components/ui/toast'
import { Tooltip } from '@/components/ui/tooltip'
import { StatusBadge } from '@/design-system/components'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { downloadBlob } from '@/lib/download'
import { formatDate, formatMonth, formatNumber } from '@/lib/format'
import { useLocale, useMessages } from '@/lib/i18n'
import { api } from '@/services/api'
import { useLookups, useReports } from '@/services/queries'
import type { ReportLanguage, ReportListQuery, ReportState } from '@/types/api'
import { reportMessages } from '../report-messages'

const STATES = ['all', 'issued', 'draft'] as const
const LANGUAGES: ReportLanguage[] = ['ar', 'bilingual', 'en']
const PAGE_SIZE = 9
const ALL = 'all'

function recentMonths(): string[] {
  const now = new Date()
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}

/** Figma: Reports (10, 40:2832). Data: GET /api/v1/reports?state=&language=&site=&month=&q=&page= */
export default function ReportsPage() {
  const t = useMessages(reportMessages)
  const { locale } = useLocale()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const lookups = useLookups()

  const state = STATES.find((s) => s === params.get('state')) ?? 'all'
  const language = LANGUAGES.find((l) => l === params.get('language'))
  const site = params.get('site') ?? ''
  const month = params.get('month') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const qParam = params.get('q') ?? ''
  const [search, setSearch] = useState(qParam)
  const debounced = useDebouncedValue(search)

  const update = (changes: Record<string, string | null>, resetPage = true) =>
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

  useEffect(() => {
    if (debounced.trim() !== qParam) update({ q: debounced.trim() || null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  const query: ReportListQuery = {
    page,
    page_size: PAGE_SIZE,
    state: state as 'all' | ReportState,
    language,
    site: site || undefined,
    month: month || undefined,
    q: qParam || undefined,
  }
  const reports = useReports(query)
  const data = reports.data
  const hasFilters = Boolean(state !== 'all' || language || site || month || qParam)
  const pageCount = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1
  const from = data && data.total > 0 ? (page - 1) * PAGE_SIZE + 1 : 0
  const to = data ? Math.min(page * PAGE_SIZE, data.total) : 0

  const [exporting, setExporting] = useState(false)
  const exportCsv = async () => {
    setExporting(true)
    try {
      downloadBlob(await api.exportReportsCsv({ ...query, page: undefined, page_size: undefined }), `reports-${new Date().toISOString().slice(0, 10)}.csv`)
      toast('success', t.list.exported)
    } catch (error) {
      toast('error', t.list.exportFailed, error instanceof Error ? error.message : undefined)
    } finally {
      setExporting(false)
    }
  }

  return (
    <PageContainer>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-h1 text-fg">{t.list.title}</h2>
          <p className="text-body text-fg-secondary">{t.list.subtitle(formatNumber(data?.counts.all ?? 0))}</p>
        </div>
        <Button variant="secondary" icon={<Download />} onClick={exportCsv} loading={exporting}>
          {t.list.exportCsv}
        </Button>
      </div>

      <Card className="flex flex-col gap-0 overflow-hidden p-0">
        <Tabs value={state} onValueChange={(v) => update({ state: v })}>
          <TabsList aria-label={t.list.tabsLabel}>
            {STATES.map((s) => (
              <TabsTrigger key={s} value={s} count={data ? formatNumber(data.counts[s]) : undefined}>
                {t.list.tabs[s]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={month || ALL} onValueChange={(v) => update({ month: v })}>
              <SelectTrigger appearance="chip" icon={<CalendarDays />} aria-label={t.list.month}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t.list.allMonths}</SelectItem>
                {recentMonths().map((m) => (
                  <SelectItem key={m} value={m}>
                    {formatMonth(m, locale)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={site || ALL} onValueChange={(v) => update({ site: v })}>
              <SelectTrigger appearance="chip" icon={<MapPin />} aria-label={t.list.site} className="max-w-[260px]">
                {site ? t.list.sitePrefix(site) : t.list.siteAll}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t.list.siteAll}</SelectItem>
                {lookups.data?.sites.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={language ?? ALL} onValueChange={(v) => update({ language: v })}>
              <SelectTrigger appearance="chip" icon={<Globe />} aria-label={t.list.language}>
                {language ? t.languages[language] : t.list.language}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t.list.allLanguages}</SelectItem>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l} value={l}>
                    {t.languages[l]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={state} onValueChange={(v) => update({ state: v })}>
              <SelectTrigger appearance="chip" icon={<CheckCircle2 />} aria-label={t.list.state}>
                {state === 'all' ? t.list.state : t.list.tabs[state]}
              </SelectTrigger>
              <SelectContent>
                {STATES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t.list.tabs[s]}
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
                {t.list.clear}
              </Button>
            )}
          </div>
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.list.search}
            aria-label={t.list.search}
            icon={<Search />}
            boxClassName="h-10 w-full sm:w-[280px]"
          />
        </div>

        {reports.isError ? (
          <div className="p-6">
            <QueryError error={reports.error} onRetry={() => void reports.refetch()} title={t.list.loadError} />
          </div>
        ) : data && data.items.length === 0 ? (
          <StateMessage
            type={hasFilters ? 'no-results' : 'empty'}
            title={hasFilters ? t.list.noResults : t.list.empty}
            description={hasFilters ? t.list.noResultsBody : t.list.emptyBody}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[200px]">{t.list.columns.id}</TableHead>
                <TableHead>{t.list.columns.site}</TableHead>
                <TableHead className="w-[150px]">{t.list.columns.issued}</TableHead>
                <TableHead className="w-[140px]">{t.list.columns.language}</TableHead>
                <TableHead className="w-[120px]">{t.list.columns.state}</TableHead>
                <TableHead className="w-[96px]">
                  <span className="sr-only">{t.list.columns.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!data
                ? Array.from({ length: PAGE_SIZE }, (_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={6}>
                        <Skeleton className="h-10 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
                : data.items.map((report) => (
                    <TableRow key={report.id} className="hover:bg-subtle">
                      <TableCell>
                        <Link to={paths.report(report.id)} className="flex items-center gap-3 rounded-sm outline-none focus-visible:shadow-focus">
                          <span className="grid size-10 shrink-0 place-items-center rounded-[8px] bg-primary-soft text-primary">
                            <FileText className="size-5" aria-hidden />
                          </span>
                          <span className="flex flex-col" dir="ltr">
                            <span className="text-start text-body-strong text-fg">{report.id}</span>
                            <span className="text-start text-caption text-fg-muted">{report.inspection_id}</span>
                          </span>
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-0 min-w-[180px]">
                        <span className="flex items-center gap-1.5 text-fg">
                          <MapPin className="size-4 shrink-0 text-fg-muted" aria-hidden />
                          <span className="truncate">{report.site}</span>
                        </span>
                      </TableCell>
                      <TableCell className="text-fg-secondary">{formatDate(report.issued_at, locale)}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1.5 text-fg">
                          <Globe className="size-4 text-fg-muted" aria-hidden />
                          {t.languages[report.language]}
                        </span>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={report.state === 'issued' ? 'completed' : 'draft'} />
                      </TableCell>
                      <TableCell className="px-3">
                        <div className="flex items-center gap-1">
                          <Tooltip content={t.list.download(report.id)}>
                            <button
                              type="button"
                              aria-label={t.list.download(report.id)}
                              onClick={() => navigate(`${paths.report(report.id)}?download=1`)}
                              className="grid size-8 place-items-center rounded-sm text-fg-secondary outline-none hover:bg-subtle focus-visible:shadow-focus"
                            >
                              <Download className="size-[18px]" />
                            </button>
                          </Tooltip>
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              aria-label={t.list.more(report.id)}
                              className="grid size-8 place-items-center rounded-sm text-fg-secondary outline-none hover:bg-subtle focus-visible:shadow-focus data-[state=open]:bg-subtle"
                            >
                              <MoreHorizontal className="size-5" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                              <DropdownMenuItem icon={<Eye />} onSelect={() => navigate(paths.report(report.id))}>
                                {t.list.open}
                              </DropdownMenuItem>
                              <DropdownMenuItem icon={<ScanSearch />} onSelect={() => navigate(paths.inspection(report.inspection_id))}>
                                {t.list.openInspection}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        )}

        {data && data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <p className="text-caption text-fg-secondary">{t.list.showing(formatNumber(from), formatNumber(to), formatNumber(data.total))}</p>
            <Pagination page={page} pageCount={pageCount} onPageChange={(p) => update({ page: String(p) }, false)} />
          </div>
        )}
      </Card>
    </PageContainer>
  )
}
