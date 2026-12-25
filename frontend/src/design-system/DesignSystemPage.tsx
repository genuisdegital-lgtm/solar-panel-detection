import {
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Layers,
  Lock,
  Mail,
  MapPin,
  MoreHorizontal,
  PlusCircle,
  RefreshCw,
  ScanLine,
  Trash2,
  Upload,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { CountPill } from '@/components/ui/count-pill'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Pagination } from '@/components/ui/pagination'
import { Progress } from '@/components/ui/progress'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
import { StateMessage } from '@/components/ui/state-message'
import { Switch } from '@/components/ui/switch'
import { SortableHead, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, type SortDirection } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toast'
import { Tooltip } from '@/components/ui/tooltip'
import { DefectTag, NavItem, StatCard, StatusBadge } from '@/design-system/components'
import { cssVar, defectClasses } from '@/design-system/tokens'
import { inspectionStatuses } from '@/design-system/tokens/domain'
import { useLocale } from '@/lib/i18n'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-5">
      <CardHeader title={title} />
      {children}
    </Card>
  )
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>
}

const variants = ['primary', 'secondary', 'ghost', 'danger', 'accent'] as const

/** Internal page that renders every Phase 3 component and state, for side-by-side comparison with Figma. */
export default function DesignSystemPage() {
  const { locale, setLocale } = useLocale()
  const ar = locale === 'ar'
  const [threshold, setThreshold] = useState([0.5])
  const [view, setView] = useState<'boxes' | 'heatmap' | 'both'>('both')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<SortDirection>('desc')
  const [notify, setNotify] = useState(true)
  const [remember, setRemember] = useState<boolean>(true)

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="flex items-center justify-between border-b border-border bg-surface px-8 py-4">
        <div>
          <p className="text-caption text-fg-muted">{ar ? 'داخلي — للمقارنة مع Figma' : 'Internal — for comparison with Figma'}</p>
          <h1 className="text-h2 text-fg">{ar ? 'نظام التصميم' : 'Design system'}</h1>
        </div>
        <SegmentedControl
          aria-label={ar ? 'اللغة' : 'Language'}
          value={locale}
          onValueChange={setLocale}
          options={[
            { value: 'ar', label: 'العربية' },
            { value: 'en', label: 'English' },
          ]}
        />
      </header>

      <main className="mx-auto flex max-w-[1112px] flex-col gap-6 p-8">
        <Section title="Button">
          {(['default', 'disabled', 'loading'] as const).map((state) => (
            <Row key={state}>
              <span className="w-16 text-caption text-fg-muted">{state}</span>
              {variants.map((variant) => (
                <Button
                  key={variant}
                  variant={variant}
                  icon={<PlusCircle />}
                  disabled={state === 'disabled'}
                  loading={state === 'loading'}
                  onClick={() => toast('info', ar ? 'تم الضغط على الزر' : 'Button pressed', variant)}
                >
                  {ar ? 'فحص جديد' : 'New inspection'}
                </Button>
              ))}
            </Row>
          ))}
          <Row>
            <Button size="lg" className="w-[400px]" icon={<Lock />}>
              {ar ? 'تسجيل الدخول' : 'Sign in'}
            </Button>
            <Button variant="secondary" size="sm">
              {ar ? 'ليس عيباً' : 'Not a defect'}
            </Button>
          </Row>
        </Section>

        <Section title="Input · Textarea · Select">
          <div className="grid grid-cols-2 gap-5">
            <FormField label={ar ? 'البريد الإلكتروني' : 'Email'} helper={ar ? 'استخدم بريد العمل' : 'Use your work email'}>
              <Input icon={<Mail />} defaultValue="technician@solar-co.sa" dir="ltr" />
            </FormField>
            <FormField label={ar ? 'كلمة المرور' : 'Password'} error={ar ? 'كلمة المرور غير صحيحة' : 'Incorrect password'}>
              <Input icon={<Lock />} type="password" defaultValue="password" />
            </FormField>
            <FormField label={ar ? 'رقم اللوح' : 'Panel number'}>
              <Input icon={<ScanLine />} placeholder="PNL-B-14" disabled />
            </FormField>
            <FormField label={ar ? 'المنطقة الزمنية' : 'Time zone'}>
              <Select defaultValue="riyadh">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="riyadh">{ar ? 'الرياض (GMT+3)' : 'Riyadh (GMT+3)'}</SelectItem>
                  <SelectItem value="dubai">{ar ? 'دبي (GMT+4)' : 'Dubai (GMT+4)'}</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label={ar ? 'ملاحظات' : 'Notes'} className="col-span-2">
              <Textarea placeholder={ar ? 'أضف ملاحظة للمراجع…' : 'Add a note for the reviewer…'} />
            </FormField>
          </div>
          <Row>
            <Select>
              <SelectTrigger appearance="chip" icon={<MapPin />} className="w-auto">
                <SelectValue placeholder={ar ? 'الموقع: الكل' : 'Site: all'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="r1">{ar ? 'محطة الرياض 1' : 'Riyadh Station 1'}</SelectItem>
                <SelectItem value="j">{ar ? 'محطة جدة' : 'Jeddah Station'}</SelectItem>
              </SelectContent>
            </Select>
            <Select>
              <SelectTrigger appearance="chip" icon={<Calendar />} className="w-auto">
                <SelectValue placeholder={ar ? 'ديسمبر 2026' : 'December 2026'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dec">{ar ? 'ديسمبر 2026' : 'December 2026'}</SelectItem>
                <SelectItem value="nov">{ar ? 'نوفمبر 2026' : 'November 2026'}</SelectItem>
              </SelectContent>
            </Select>
          </Row>
        </Section>

        <Section title="Checkbox · Switch · Slider · Segmented control · Progress">
          <Row>
            <label className="flex items-center gap-2 text-body text-fg">
              <Checkbox checked={remember} onCheckedChange={(v) => setRemember(v === true)} />
              {ar ? 'تذكرني' : 'Remember me'}
            </label>
            <Checkbox disabled />
            <Switch checked={notify} onCheckedChange={setNotify} aria-label={ar ? 'الإشعارات' : 'Notifications'} />
            <Switch disabled aria-label="disabled" />
            <Slider value={threshold} onValueChange={setThreshold} min={0} max={1} step={0.05} aria-label={ar ? 'عتبة الثقة' : 'Confidence threshold'} />
            <span className="text-label text-fg">{threshold[0]?.toFixed(2)}</span>
          </Row>
          <Row>
            <SegmentedControl
              aria-label={ar ? 'طريقة العرض' : 'View'}
              value={view}
              onValueChange={setView}
              options={[
                { value: 'boxes', label: ar ? 'الصناديق' : 'Boxes', icon: <ScanLine /> },
                { value: 'heatmap', label: ar ? 'الخريطة الحرارية' : 'Heatmap', icon: <Layers /> },
                { value: 'both', label: ar ? 'معاً' : 'Both', icon: <Eye /> },
              ]}
            />
            <Progress value={62} className="w-60" aria-label="upload" />
            <Progress value={88} color={cssVar('status-success')} className="w-60" aria-label="quality" />
          </Row>
        </Section>

        <Section title="Status Badge · Defect Tag · Count pill">
          <Row>
            {inspectionStatuses.map((s) => (
              <StatusBadge key={s} status={s} />
            ))}
            <CountPill>12</CountPill>
          </Row>
          <Row>
            {defectClasses.map((d) => (
              <DefectTag key={d} type={d} />
            ))}
          </Row>
        </Section>

        <Section title="Stat Card">
          <div className="grid grid-cols-4 gap-6">
            <StatCard title={ar ? 'إجمالي الفحوصات' : 'Total inspections'} value="1,248" caption={ar ? 'مقارنة بالشهر الماضي' : 'vs last month'} icon={<FileText />} delta="+12%" />
            <StatCard title={ar ? 'عيوب مكتشفة' : 'Defects found'} value="342" caption={ar ? 'عبر 6 فئات' : 'across 6 classes'} icon={<FileText />} delta="-8%" direction="down" sentiment="good" />
            <StatCard title="Up / Bad" value="27" icon={<FileText />} delta="+5%" direction="up" sentiment="bad" />
            <StatCard title="Down / Bad" value="91%" icon={<FileText />} delta="-3%" direction="down" sentiment="bad" />
          </div>
        </Section>

        <Section title="Nav Item">
          <nav className="flex w-[264px] flex-col gap-1.5 rounded-lg bg-sidebar p-4">
            <NavItem to="/design-system" icon={<FileText />}>
              {ar ? 'نظام التصميم (نشط)' : 'Design system (active)'}
            </NavItem>
            <NavItem to="/dashboard" icon={<Layers />}>
              {ar ? 'لوحة التحكم' : 'Dashboard'}
            </NavItem>
          </nav>
        </Section>

        <Card className="overflow-hidden p-0">
          <Tabs defaultValue="all">
            <TabsList>
              <TabsTrigger value="all" count="186">{ar ? 'الكل' : 'All'}</TabsTrigger>
              <TabsTrigger value="issued" count="171">{ar ? 'صادر' : 'Issued'}</TabsTrigger>
              <TabsTrigger value="draft" count="15">{ar ? 'مسودة' : 'Draft'}</TabsTrigger>
            </TabsList>
          </Tabs>
          <Table>
            <TableHeader>
              <TableRow className="border-b-0">
                <TableHead>{ar ? 'رقم التقرير' : 'Report ID'}</TableHead>
                <TableHead className="w-full">{ar ? 'الموقع' : 'Site'}</TableHead>
                <SortableHead sort={sort} onSort={() => setSort(sort === 'desc' ? 'asc' : sort === 'asc' ? false : 'desc')}>
                  {ar ? 'تاريخ الإصدار' : 'Issued'}
                </SortableHead>
                <TableHead>{ar ? 'الحالة' : 'Status'}</TableHead>
                <TableHead>
                  <span className="sr-only">{ar ? 'إجراءات' : 'Actions'}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[
                ['RPT-2026-0148', ar ? 'محطة الرياض 1 — الصف B' : 'Riyadh Station 1 — Row B', 'completed'],
                ['RPT-2026-0142', ar ? 'محطة الرياض 1 — الصف A' : 'Riyadh Station 1 — Row A', 'draft'],
              ].map(([id, site, status]) => (
                <TableRow key={id}>
                  <TableCell className="text-body-strong">{id}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <MapPin className="size-4 text-fg-muted" aria-hidden />
                      {site}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-fg-secondary">{ar ? '16 ديسمبر 2026' : '16 December 2026'}</TableCell>
                  <TableCell>
                    <StatusBadge status={status as 'completed' | 'draft'} />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Tooltip content={ar ? 'تنزيل PDF' : 'Download PDF'}>
                        <Button variant="ghost" size="icon" aria-label={ar ? 'تنزيل PDF' : 'Download PDF'} onClick={() => toast('success', ar ? 'بدأ التنزيل' : 'Download started')}>
                          <Download className="text-fg-secondary" />
                        </Button>
                      </Tooltip>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={ar ? 'المزيد' : 'More'}>
                            <MoreHorizontal className="text-fg-secondary" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem icon={<Eye />}>{ar ? 'عرض التفاصيل' : 'View details'}</DropdownMenuItem>
                          <DropdownMenuItem icon={<Download />}>{ar ? 'تنزيل التقرير' : 'Download report'}</DropdownMenuItem>
                          <DropdownMenuItem icon={<RefreshCw />}>{ar ? 'إعادة التحليل' : 'Re-analyse'}</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem destructive icon={<Trash2 />}>{ar ? 'حذف الفحص' : 'Delete inspection'}</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex items-center justify-between px-6 py-4">
            <span className="text-caption text-fg-secondary">{ar ? 'عرض 1–9 من 186 تقريراً' : 'Showing 1–9 of 186 reports'}</span>
            <Pagination page={page} pageCount={21} onPageChange={setPage} />
          </div>
        </Card>

        <Section title="Dialog · Toast · Tooltip">
          <Row>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="secondary" icon={<CheckCircle2 />}>{ar ? 'نافذة تأكيد' : 'Confirm dialog'}</Button>
              </DialogTrigger>
              <DialogContent
                title={ar ? 'اعتماد نتائج الفحص؟' : 'Approve inspection results?'}
                description={ar ? 'سيتم اعتماد 5 عيوب ومنطقتي شذوذ تمت مراجعتهما، ولن يمكن تعديل النتائج بعد إصدار التقرير.' : '5 defects and 2 reviewed anomaly regions will be approved. Results cannot be edited after the report is issued.'}
                footer={
                  <>
                    <DialogClose asChild>
                      <Button>{ar ? 'اعتماد النتائج' : 'Approve results'}</Button>
                    </DialogClose>
                    <DialogClose asChild>
                      <Button variant="secondary">{ar ? 'إلغاء' : 'Cancel'}</Button>
                    </DialogClose>
                  </>
                }
              />
            </Dialog>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="danger" icon={<Trash2 />}>{ar ? 'نافذة حذف' : 'Delete dialog'}</Button>
              </DialogTrigger>
              <DialogContent
                tone="danger"
                title={ar ? 'حذف الفحص INS-2026-0144؟' : 'Delete inspection INS-2026-0144?'}
                description={ar ? 'سيتم حذف الصورة والنتائج والتقرير المرتبط نهائياً. لا يمكن التراجع عن هذا الإجراء.' : 'The image, results and linked report will be permanently deleted. This cannot be undone.'}
                footer={
                  <>
                    <DialogClose asChild>
                      <Button variant="danger">{ar ? 'حذف الفحص' : 'Delete inspection'}</Button>
                    </DialogClose>
                    <DialogClose asChild>
                      <Button variant="secondary">{ar ? 'إلغاء' : 'Cancel'}</Button>
                    </DialogClose>
                  </>
                }
              />
            </Dialog>
            <Button variant="secondary" onClick={() => toast('success', ar ? 'تم حفظ التغييرات' : 'Changes saved', ar ? 'تم تحديث ملفك الشخصي بنجاح.' : 'Your profile was updated.')}>Toast · success</Button>
            <Button variant="secondary" onClick={() => toast('error', ar ? 'تعذّر رفع الصورة' : 'Upload failed', ar ? 'تحقق من اتصالك ثم حاول مرة أخرى.' : 'Check your connection and try again.')}>Toast · error</Button>
            <Button variant="secondary" onClick={() => toast('warning', ar ? 'انعكاس شمسي في الصورة' : 'Sun glare in image', ar ? 'قد تقل دقة النتائج في الزاوية العليا.' : 'Results may be less accurate in the top corner.')}>Toast · warning</Button>
            <Tooltip content={ar ? 'يتم إخفاء الاكتشافات ذات الثقة الأقل من هذه القيمة' : 'Detections below this confidence are hidden'}>
              <Button variant="ghost" icon={<Upload />}>Tooltip</Button>
            </Tooltip>
          </Row>
        </Section>

        <Section title="Skeleton · State Message">
          <div className="grid grid-cols-4 gap-6">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
                <div className="flex justify-between">
                  <Skeleton className="size-[42px] rounded-md" />
                  <Skeleton className="h-5 w-12 rounded-full" />
                </div>
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-3 w-32" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3">
            <StateMessage
              type="empty"
              title={ar ? 'لا توجد فحوصات بعد' : 'No inspections yet'}
              description={ar ? 'ابدأ بفحص أول لوح شمسي لرؤية النتائج والإحصائيات هنا.' : 'Inspect your first panel to see results and statistics here.'}
              action={<Button icon={<PlusCircle />}>{ar ? 'فحص جديد' : 'New inspection'}</Button>}
            />
            <StateMessage
              type="no-results"
              title={ar ? 'لا توجد نتائج مطابقة' : 'No matching results'}
              description={ar ? 'جرّب تعديل الفلاتر أو البحث بكلمة مختلفة.' : 'Try changing the filters or searching for something else.'}
              action={<Button variant="secondary">{ar ? 'مسح الفلاتر' : 'Clear filters'}</Button>}
            />
            <StateMessage
              type="error"
              title={ar ? 'تعذّر تحميل البيانات' : 'Could not load data'}
              description={ar ? 'حدث خطأ أثناء الاتصال بالخادم. تحقق من اتصالك ثم أعد المحاولة.' : 'Something went wrong reaching the server. Check your connection and retry.'}
              action={<Button variant="secondary" icon={<RefreshCw />}>{ar ? 'إعادة المحاولة' : 'Retry'}</Button>}
            />
          </div>
        </Section>
      </main>
    </div>
  )
}
