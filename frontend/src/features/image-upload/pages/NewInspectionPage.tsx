import { zodResolver } from '@hookform/resolvers/zod'
import { Cpu, Layers, MapPin, Save } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { z } from 'zod'
import { paths } from '@/app/routes'
import { PageContainer } from '@/components/layout/PageContainer'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from '@/components/ui/toast'
import { useAuth } from '@/features/auth/auth-context'
import { useMessages } from '@/lib/i18n'
import { useCreateInspection, useLookups } from '@/services/queries'
import { ImageDropzone, type SelectedImage } from '../components/ImageDropzone'
import { InspectionStepper } from '../components/InspectionStepper'
import { QualityCard } from '../components/QualityCard'
import { analyseImage, validateFile, type QualityReport } from '../image-quality'
import { uploadMessages } from '../upload-messages'

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const schema = z.object({
  site: z.string().min(1, 'siteRequired'),
  panel_id: z
    .string()
    .trim()
    .min(1, 'panelRequired')
    .max(20)
    .regex(/^[A-Za-z0-9-]+$/, 'panelFormat'),
  panel_type: z.string().min(1, 'typeRequired'),
  inspected_on: z
    .string()
    .min(1, 'dateRequired')
    .refine((v) => v <= today(), 'dateFuture'),
})
type Values = z.infer<typeof schema>

/**
 * Figma: New Inspection (03, 9:613). Metadata + one photo, local quality checks, then
 * POST /api/v1/inspections (multipart). The processing screen takes over after creation.
 */
export default function NewInspectionPage() {
  const t = useMessages(uploadMessages)
  const navigate = useNavigate()
  const { user } = useAuth()
  const lookups = useLookups()
  const create = useCreateInspection()

  const [image, setImage] = useState<SelectedImage | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [report, setReport] = useState<QualityReport | null>(null)
  const [analysing, setAnalysing] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const previewRef = useRef<string | null>(null)

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: { site: '', panel_id: '', panel_type: '', inspected_on: today() },
  })
  const values = useWatch({ control: form.control })
  const metadataDone = schema.safeParse(values).success

  // Default site from the profile once the site list is known.
  useEffect(() => {
    if (!lookups.data || form.getValues('site')) return
    const match = lookups.data.sites.find((s) => user && s.startsWith(user.default_site))
    if (match) form.setValue('site', match)
    if (!form.getValues('panel_type') && lookups.data.panel_types[0]) form.setValue('panel_type', lookups.data.panel_types[0])
  }, [lookups.data, user, form])

  // Release the preview object URL when it changes or the page closes.
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
  }, [])

  const clearImage = () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = null
    setImage(null)
    setReport(null)
    setProgress(null)
  }

  const selectFile = async (file: File) => {
    const invalid = validateFile(file)
    if (invalid) {
      setProblem(t.upload.problems[invalid])
      return
    }
    clearImage()
    setProblem(null)
    const previewUrl = URL.createObjectURL(file)
    previewRef.current = previewUrl
    setImage({ file, previewUrl })
    setAnalysing(true)
    try {
      const result = await analyseImage(file)
      if (previewRef.current !== previewUrl) return
      setReport(result)
      if (result.resolution === 'fail') setProblem(t.upload.problems.resolution)
    } catch {
      setProblem(t.upload.problems.unreadable)
    } finally {
      setAnalysing(false)
    }
  }

  const imageUsable = Boolean(image && report && report.resolution !== 'fail' && !analysing)
  const done = [metadataDone, Boolean(image), imageUsable, false]
  const current = done.findIndex((d) => !d)

  const submit = (startAnalysis: boolean) =>
    form.handleSubmit((v) => {
      if (!image) {
        setProblem(t.upload.required)
        return
      }
      if (!imageUsable) return
      setProgress(0)
      create.mutate(
        { input: { ...v, panel_id: v.panel_id.toUpperCase(), image: image.file, start_analysis: startAnalysis }, onProgress: setProgress },
        {
          onSuccess: (detail) => {
            toast('success', startAnalysis ? t.created : t.draftSaved)
            navigate(paths.inspection(detail.id), { replace: true })
          },
          onError: (error) => {
            setProgress(null)
            toast('error', t.createFailed, error.message)
          },
        },
      )
    })()

  const err = (key?: string) => (key ? t.errors[key as keyof typeof t.errors] : undefined)
  const busy = create.isPending

  return (
    <PageContainer>
      <InspectionStepper current={current === -1 ? 3 : current} done={done} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="flex flex-col gap-4">
            <CardHeader title={t.metadata.title} subtitle={t.metadata.subtitle} />
            <div className="grid gap-4 md:grid-cols-2">
              <FormField label={t.metadata.site} error={err(form.formState.errors.site?.message)}>
                <Controller
                  control={form.control}
                  name="site"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={busy}>
                      <SelectTrigger icon={<MapPin />} onBlur={field.onBlur}>
                        <SelectValue placeholder={t.metadata.sitePlaceholder} />
                      </SelectTrigger>
                      <SelectContent>
                        {lookups.data?.sites.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
              <FormField label={t.metadata.panelId} error={err(form.formState.errors.panel_id?.message)}>
                <Input icon={<Layers />} dir="ltr" placeholder="A-14" autoComplete="off" disabled={busy} {...form.register('panel_id')} />
              </FormField>
              <FormField label={t.metadata.panelType} error={err(form.formState.errors.panel_type?.message)}>
                <Controller
                  control={form.control}
                  name="panel_type"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={busy}>
                      <SelectTrigger icon={<Cpu />} onBlur={field.onBlur}>
                        <SelectValue placeholder={t.metadata.panelTypePlaceholder} />
                      </SelectTrigger>
                      <SelectContent>
                        {lookups.data?.panel_types.map((p) => (
                          <SelectItem key={p} value={p}>
                            {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
              <FormField label={t.metadata.date} error={err(form.formState.errors.inspected_on?.message)}>
                <Input type="date" max={today()} disabled={busy} {...form.register('inspected_on')} />
              </FormField>
            </div>
          </Card>

          <ImageDropzone image={image} onSelect={selectFile} onRemove={clearImage} problem={problem} uploadProgress={progress} disabled={busy} />
        </div>

        <QualityCard image={image} report={report} analysing={analysing} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-6 py-4 shadow-sm">
        <Button variant="secondary" onClick={() => navigate(-1)} disabled={busy}>
          {t.actions.back}
        </Button>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" icon={<Cpu />} onClick={() => submit(true)} loading={busy && create.variables?.input.start_analysis === true} disabled={busy}>
            {t.actions.start}
          </Button>
          <Button variant="ghost" icon={<Save />} onClick={() => submit(false)} loading={busy && create.variables?.input.start_analysis === false} disabled={busy}>
            {t.actions.draft}
          </Button>
        </div>
      </div>
    </PageContainer>
  )
}
