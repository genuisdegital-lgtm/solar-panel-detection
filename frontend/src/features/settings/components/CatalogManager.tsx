import { Cpu, MapPin, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import { useLocale } from '@/lib/i18n'
import { api } from '@/services/api'
import type { CatalogItem } from '@/services/api/types'

export function CatalogManager() {
  const { locale } = useLocale()
  const ar = locale === 'ar'
  const queryClient = useQueryClient()
  const [site, setSite] = useState('')
  const [panelType, setPanelType] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const catalog = useQuery({ queryKey: ['settings', 'catalog'], queryFn: () => api.listCatalog() })

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['settings', 'catalog'] }),
      queryClient.invalidateQueries({ queryKey: ['lookups'] }),
    ])
  }
  const add = useMutation({
    mutationFn: (input: { kind: 'site' | 'panel_type'; value: string }) => api.createCatalogItem(input),
    onSuccess: async () => { await refresh(); toast('success', ar ? 'تمت إضافة الخيار' : 'Option added') },
    onError: (error) => toast('error', ar ? 'تعذرت الإضافة' : 'Could not add option', error.message),
  })
  const update = useMutation({
    mutationFn: ({ id, value }: { id: string; value: string }) => api.updateCatalogItem(id, value),
    onSuccess: async () => { setEditing(null); await refresh(); toast('success', ar ? 'تم تحديث الخيار' : 'Option updated') },
    onError: (error) => toast('error', ar ? 'تعذر التحديث' : 'Could not update option', error.message),
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteCatalogItem(id),
    onSuccess: async () => { await refresh(); toast('success', ar ? 'تم حذف الخيار' : 'Option deleted') },
    onError: (error) => toast('error', ar ? 'تعذر الحذف' : 'Could not delete option', error.message),
  })

  const addItem = (kind: 'site' | 'panel_type', value: string, clear: () => void) => {
    const clean = value.trim()
    if (!clean) return
    add.mutate({ kind, value: clean }, { onSuccess: clear })
  }
  const group = (kind: CatalogItem['kind']) => (catalog.data ?? []).filter((item) => item.kind === kind)

  const renderGroup = (kind: CatalogItem['kind'], items: CatalogItem[]) => {
    const title = kind === 'site' ? (ar ? 'المواقع والمحطات' : 'Sites / stations') : (ar ? 'أنواع الألواح' : 'Panel types')
    const Icon = kind === 'site' ? MapPin : Cpu
    return (
      <div className="flex min-w-0 flex-col gap-3" key={kind}>
        <div className="flex items-center gap-2 text-body-strong text-fg"><Icon className="size-4" />{title}<span className="text-caption text-fg-muted">({items.length})</span></div>
        <div className="flex flex-col gap-2">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-2 rounded-md border border-border px-3 py-2">
              {editing === item.id ? (
                <>
                  <Input value={editValue} onChange={(event) => setEditValue(event.target.value)} className="text-sm" autoFocus />
                  <Button size="icon" variant="ghost" aria-label={ar ? 'حفظ' : 'Save'} loading={update.isPending} onClick={() => update.mutate({ id: item.id, value: editValue })}><Save /></Button>
                  <Button size="icon" variant="ghost" aria-label={ar ? 'إلغاء' : 'Cancel'} onClick={() => setEditing(null)}><X /></Button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 text-body text-fg">{item.value}</span>
                  <Button size="icon" variant="ghost" aria-label={ar ? 'تعديل' : 'Edit'} onClick={() => { setEditing(item.id); setEditValue(item.value) }}><Pencil /></Button>
                  <Button size="icon" variant="ghost" aria-label={ar ? 'حذف' : 'Delete'} disabled={remove.isPending} onClick={() => {
                    if (window.confirm(ar ? 'هل تريد حذف هذا الخيار؟' : 'Delete this option?')) remove.mutate(item.id)
                  }}><Trash2 /></Button>
                </>
              )}
            </div>
          ))}
          {!items.length && <p className="text-caption text-fg-muted">{ar ? 'لا توجد خيارات بعد.' : 'No options added yet.'}</p>}
        </div>
      </div>
    )
  }

  return (
    <Card id="catalog" className="flex scroll-mt-24 flex-col gap-5">
      <CardHeader
        title={ar ? 'إدارة المواقع وأنواع الألواح' : 'Sites & panel types'}
        subtitle={ar ? 'تظهر الخيارات التي تضيفها هنا تلقائياً في نموذج الفحص الجديد.' : 'Options added here become available in the New Inspection form.'}
      />
      {catalog.isError && <p role="alert" className="text-sm text-danger">{catalog.error.message}</p>}
      {catalog.isLoading ? <Skeleton className="h-32 rounded-md" /> : (
        <div className="grid gap-6 md:grid-cols-2">
          {renderGroup('site', group('site'))}
          {renderGroup('panel_type', group('panel_type'))}
        </div>
      )}
      <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
        <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); addItem('site', site, () => setSite('')) }}>
          <label className="min-w-0 flex-1 text-caption text-fg-secondary">
            {ar ? 'إضافة موقع / محطة' : 'Add site / station'}
            <Input value={site} onChange={(event) => setSite(event.target.value)} maxLength={160} placeholder={ar ? 'مثال: محطة الطاقة الشمسية 1' : 'e.g. Solar station 1'} className="mt-1" />
          </label>
          <Button type="submit" icon={<Plus />} loading={add.isPending} disabled={!site.trim()}>{ar ? 'إضافة' : 'Add'}</Button>
        </form>
        <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); addItem('panel_type', panelType, () => setPanelType('')) }}>
          <label className="min-w-0 flex-1 text-caption text-fg-secondary">
            {ar ? 'إضافة نوع لوح' : 'Add panel type'}
            <Input value={panelType} onChange={(event) => setPanelType(event.target.value)} maxLength={160} placeholder="Monocrystalline 550W" className="mt-1" />
          </label>
          <Button type="submit" icon={<Plus />} loading={add.isPending} disabled={!panelType.trim()}>{ar ? 'إضافة' : 'Add'}</Button>
        </form>
      </div>
    </Card>
  )
}
