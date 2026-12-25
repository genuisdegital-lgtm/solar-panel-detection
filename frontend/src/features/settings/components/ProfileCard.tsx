import { zodResolver } from '@hookform/resolvers/zod'
import { Briefcase, Check, ImageIcon, Mail, MapPin, User } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { useAuth } from '@/features/auth/auth-context'
import { useMessages } from '@/lib/i18n'
import { useUpdateProfile, useUploadAvatar } from '@/services/queries'
import type { UserProfile } from '@/types/api'
import { settingsMessages } from '../settings-messages'

const schema = z.object({
  full_name: z.string().trim().min(1, 'required').max(80),
  email: z.string().trim().min(1, 'required').email('email'),
  job_title: z.string().trim().min(1, 'required').max(60),
  default_site: z.string().trim().min(1, 'required').max(80),
})
type Values = z.infer<typeof schema>

const MAX_AVATAR = 2 * 1024 * 1024

/** Figma Settings (09): "الملف الشخصي" card. PATCH /api/v1/me and POST /api/v1/me/avatar. */
export function ProfileCard({ profile }: { profile: UserProfile }) {
  const t = useMessages(settingsMessages)
  const { updateUser } = useAuth()
  const update = useUpdateProfile()
  const upload = useUploadAvatar()
  const fileRef = useRef<HTMLInputElement>(null)

  const toValues = (p: UserProfile): Values => ({ full_name: p.full_name, email: p.email, job_title: p.job_title, default_site: p.default_site })
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toValues(profile) })
  useEffect(() => form.reset(toValues(profile)), [profile, form])
  const err = (key?: string) => (key ? t.errors[key as keyof typeof t.errors] : undefined)

  const onFile = (file: File | undefined) => {
    if (!file) return
    if (!['image/jpeg', 'image/png'].includes(file.type)) return toast('error', t.profile.photoType)
    if (file.size > MAX_AVATAR) return toast('error', t.profile.photoTooLarge)
    upload.mutate(file, {
      onSuccess: (next) => {
        updateUser(next)
        toast('success', t.profile.photoSaved)
      },
      onError: (error) => toast('error', t.saveFailed, error.message),
    })
  }

  return (
    <Card id="profile" className="flex scroll-mt-24 flex-col gap-5">
      <CardHeader title={t.profile.title} subtitle={t.profile.subtitle} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center overflow-hidden rounded-full bg-accent text-h3 text-fg" aria-hidden>
            {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="size-full object-cover" /> : profile.initials}
          </span>
          <div>
            <p className="text-body-strong text-fg">{profile.full_name}</p>
            <p className="text-caption text-fg-secondary">{profile.job_title}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Button variant="secondary" icon={<ImageIcon />} onClick={() => fileRef.current?.click()} loading={upload.isPending}>
            {t.profile.changePhoto}
          </Button>
          <span className="text-caption text-fg-muted">{t.profile.photoHint}</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              onFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
      </div>

      <form
        noValidate
        onSubmit={form.handleSubmit((values) =>
          update.mutate(values, {
            onSuccess: (next) => {
              updateUser(next)
              toast('success', t.profile.saved)
            },
            onError: (error) => toast('error', t.saveFailed, error.message),
          }),
        )}
        className="flex flex-col gap-4"
      >
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label={t.profile.fullName} error={err(form.formState.errors.full_name?.message)}>
            <Input icon={<User />} autoComplete="name" {...form.register('full_name')} />
          </FormField>
          <FormField label={t.profile.email} error={err(form.formState.errors.email?.message)}>
            <Input type="email" dir="ltr" icon={<Mail />} autoComplete="email" {...form.register('email')} />
          </FormField>
          <FormField label={t.profile.jobTitle} error={err(form.formState.errors.job_title?.message)}>
            <Input icon={<Briefcase />} autoComplete="organization-title" {...form.register('job_title')} />
          </FormField>
          <FormField label={t.profile.defaultSite} error={err(form.formState.errors.default_site?.message)}>
            <Input icon={<MapPin />} {...form.register('default_site')} />
          </FormField>
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" icon={<Check />} loading={update.isPending} disabled={!form.formState.isDirty}>
            {t.profile.save}
          </Button>
          <Button type="button" variant="ghost" disabled={!form.formState.isDirty} onClick={() => form.reset(toValues(profile))}>
            {t.profile.cancel}
          </Button>
        </div>
      </form>
    </Card>
  )
}
