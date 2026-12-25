import { Eye, FileText, MapPin, MoreHorizontal, RotateCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { paths } from '@/app/routes'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SortableHead, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, type SortDirection } from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import { StatusBadge } from '@/design-system/components'
import { cssVar } from '@/design-system/tokens'
import { defectLabels } from '@/design-system/tokens/domain'
import { defineMessages, useLocale, useMessages } from '@/lib/i18n'
import { formatDate } from '@/lib/format'
import { useDeleteInspection, useRetryInspection } from '@/services/queries'
import type { InspectionSummary } from '@/types/api'
import { statusOf } from '../status'

const messages = defineMessages({
  ar: {
    id: 'رقم الفحص',
    site: 'الموقع',
    date: 'التاريخ',
    defects: 'العيوب المكتشفة',
    status: 'الحالة',
    actions: 'إجراءات',
    panel: (p: string) => `لوح ${p}`,
    defectCount: (n: number) => (n === 1 ? 'عيب واحد' : n === 2 ? 'عيبان' : n <= 10 ? `${n} عيوب` : `${n} عيباً`),
    noDefects: 'بدون عيوب',
    view: 'عرض النتائج',
    report: 'فتح التقرير',
    retry: 'إعادة المحاولة',
    delete: 'حذف الفحص',
    moreFor: (id: string) => `إجراءات ${id}`,
    deleteTitle: 'حذف الفحص؟',
    deleteBody: (id: string) => `سيتم حذف ${id} وصورته ونتائجه نهائياً. لا يمكن التراجع عن هذا الإجراء.`,
    cancel: 'إلغاء',
    confirmDelete: 'حذف نهائياً',
    deleted: 'تم حذف الفحص',
    retried: 'تمت إعادة إرسال الفحص للتحليل',
    failed: 'تعذّر تنفيذ الإجراء',
  },
  en: {
    id: 'Inspection ID',
    site: 'Site',
    date: 'Date',
    defects: 'Defects found',
    status: 'Status',
    actions: 'Actions',
    panel: (p: string) => `Panel ${p}`,
    defectCount: (n: number) => (n === 1 ? '1 defect' : `${n} defects`),
    noDefects: 'No defects',
    view: 'View results',
    report: 'Open report',
    retry: 'Try again',
    delete: 'Delete inspection',
    moreFor: (id: string) => `Actions for ${id}`,
    deleteTitle: 'Delete inspection?',
    deleteBody: (id: string) => `${id}, its image and results will be permanently deleted. This cannot be undone.`,
    cancel: 'Cancel',
    confirmDelete: 'Delete permanently',
    deleted: 'Inspection deleted',
    retried: 'Inspection sent for analysis again',
    failed: 'The action failed',
  },
})

interface InspectionTableProps {
  items: InspectionSummary[] | undefined
  loading?: boolean
  /** Sort on the date column (history page only). */
  dateSort?: SortDirection
  onDateSort?: () => void
  skeletonRows?: number
}

/**
 * Figma: Table / Header (7:86) + Table / Inspection Row (7:98). Columns: ID 190 (thumbnail, ID over panel),
 * site, date 150, defects 170 (overlapping swatches + count), status 150, actions 56 ("more" menu).
 */
export function InspectionTable({ items, loading, dateSort, onDateSort, skeletonRows = 5 }: InspectionTableProps) {
  const t = useMessages(messages)
  const [toDelete, setToDelete] = useState<InspectionSummary | null>(null)
  const remove = useDeleteInspection()

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[190px]">{t.id}</TableHead>
            <TableHead>{t.site}</TableHead>
            {onDateSort ? (
              <SortableHead className="w-[150px]" sort={dateSort ?? false} onSort={onDateSort}>
                {t.date}
              </SortableHead>
            ) : (
              <TableHead className="w-[150px]">{t.date}</TableHead>
            )}
            <TableHead className="w-[170px]">{t.defects}</TableHead>
            <TableHead className="w-[150px]">{t.status}</TableHead>
            <TableHead className="w-14">
              <span className="sr-only">{t.actions}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && !items
            ? Array.from({ length: skeletonRows }, (_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-10 w-full" />
                  </TableCell>
                </TableRow>
              ))
            : items?.map((item) => <InspectionRow key={item.id} item={item} onDelete={() => setToDelete(item)} />)}
        </TableBody>
      </Table>

      <Dialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        {toDelete && (
          <DialogContent
            tone="danger"
            title={t.deleteTitle}
            description={t.deleteBody(toDelete.id)}
            footer={
              <>
                <DialogClose asChild>
                  <Button variant="secondary" className="flex-1">
                    {t.cancel}
                  </Button>
                </DialogClose>
                <Button
                  variant="danger"
                  className="flex-1"
                  icon={<Trash2 />}
                  loading={remove.isPending}
                  onClick={() =>
                    remove.mutate(toDelete.id, {
                      onSuccess: () => {
                        toast('success', t.deleted)
                        setToDelete(null)
                      },
                      onError: (error) => toast('error', t.failed, error.message),
                    })
                  }
                >
                  {t.confirmDelete}
                </Button>
              </>
            }
          />
        )}
      </Dialog>
    </>
  )
}

function InspectionRow({ item, onDelete }: { item: InspectionSummary; onDelete: () => void }) {
  const t = useMessages(messages)
  const { locale } = useLocale()
  const navigate = useNavigate()
  const retry = useRetryInspection()
  const status = statusOf(item)

  return (
    <TableRow className="hover:bg-subtle">
      <TableCell>
        <Link to={paths.inspection(item.id)} className="flex items-center gap-3 rounded-sm outline-none focus-visible:shadow-focus">
          <span className="size-10 shrink-0 overflow-hidden rounded-[8px] bg-panel-cell">
            {item.thumbnail_url && <img src={item.thumbnail_url} alt="" className="size-full object-cover" loading="lazy" />}
          </span>
          <span className="flex flex-col">
            <span className="text-body-strong text-fg" dir="ltr">
              {item.id}
            </span>
            <span className="text-caption text-fg-muted">{t.panel(item.panel_id)}</span>
          </span>
        </Link>
      </TableCell>
      <TableCell className="max-w-0 min-w-[180px]">
        <span className="flex items-center gap-1.5 text-fg">
          <MapPin className="size-4 shrink-0 text-fg-muted" aria-hidden />
          <span className="truncate">{item.site}</span>
        </span>
      </TableCell>
      <TableCell className="text-fg-secondary">{formatDate(item.inspected_at, locale)}</TableCell>
      <TableCell>
        {item.defect_count === null ? (
          <span className="text-fg-muted">—</span>
        ) : item.defect_count === 0 ? (
          <span className="text-fg-secondary">{t.noDefects}</span>
        ) : (
          <span className="flex items-center gap-2">
            <span className="flex ps-1.5" aria-hidden>
              {item.defect_classes.slice(0, 3).map((c) => (
                <span key={c} className="-ms-1.5 size-3.5 rounded-full ring-2 ring-surface" style={{ backgroundColor: cssVar(`defect-${c}`) }} />
              ))}
            </span>
            <span className="text-fg" title={item.defect_classes.map((c) => defectLabels[c].short[locale]).join('، ')}>
              {t.defectCount(item.defect_count)}
            </span>
          </span>
        )}
      </TableCell>
      <TableCell>
        <StatusBadge status={status} />
      </TableCell>
      <TableCell className="px-3">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t.moreFor(item.id)}
            className="grid size-8 place-items-center rounded-sm text-fg-secondary outline-none hover:bg-subtle focus-visible:shadow-focus data-[state=open]:bg-subtle"
          >
            <MoreHorizontal className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem icon={<Eye />} onSelect={() => navigate(paths.inspection(item.id))}>
              {t.view}
            </DropdownMenuItem>
            {item.report_id && (
              <DropdownMenuItem icon={<FileText />} onSelect={() => item.report_id && navigate(paths.report(item.report_id))}>
                {t.report}
              </DropdownMenuItem>
            )}
            {item.state === 'failed' && (
              <DropdownMenuItem
                icon={<RotateCw />}
                onSelect={() =>
                  retry.mutate(item.id, {
                    onSuccess: () => toast('success', t.retried),
                    onError: (error) => toast('error', t.failed, error.message),
                  })
                }
              >
                {t.retry}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={<Trash2 />} destructive onSelect={onDelete}>
              {t.delete}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  )
}
