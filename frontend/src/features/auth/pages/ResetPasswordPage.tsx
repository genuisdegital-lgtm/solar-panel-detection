import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Check, CheckCircle2, Circle } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate, useSearchParams } from 'react-router'
import { paths } from '@/app/routes'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { toast } from '@/components/ui/toast'
import { useMessages } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { api } from '@/services/api'
import { authMessages } from '../auth-messages'
import { AuthHeading, AuthSplitLayout } from '../components/AuthSplitLayout'
import { BackLink } from '../components/BackLink'
import { PasswordInput } from '../components/PasswordInput'
import { passwordRules, resetSchema, type ResetValues } from '../schemas'

/** Figma: Reset password (08, 38:2588). The reset token comes from the email link (?token=…). */
export default function ResetPasswordPage() {
  const t = useMessages(authMessages)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''

  const form = useForm<ResetValues>({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' }, mode: 'onTouched' })
  const password = useWatch({ control: form.control, name: 'password' })
  const reset = useMutation({
    mutationFn: (values: ResetValues) => api.auth.resetPassword({ token, password: values.password }),
    onSuccess: () => {
      toast('success', t.reset.done, t.reset.doneBody)
      navigate(paths.login, { replace: true })
    },
    onError: (error) => toast('error', t.reset.failed, error.message),
  })
  const err = (key?: string) => (key ? t.errors[key as keyof typeof t.errors] : undefined)

  return (
    <AuthSplitLayout>
      <form noValidate onSubmit={form.handleSubmit((values) => reset.mutate(values))} className="flex flex-col gap-6">
        <AuthHeading back={<BackLink>{t.reset.back}</BackLink>} title={t.reset.title} subtitle={t.reset.subtitle} />
        {!token && (
          <p role="alert" className="rounded-md bg-warning-soft px-4 py-3 text-caption text-warning">
            {t.reset.missingToken}
          </p>
        )}
        <div className="flex flex-col gap-4">
          <FormField label={t.reset.password} error={err(form.formState.errors.password?.message)}>
            <PasswordInput autoComplete="new-password" {...form.register('password')} />
          </FormField>
          <FormField label={t.reset.confirm} error={err(form.formState.errors.confirm?.message)}>
            <PasswordInput autoComplete="new-password" {...form.register('confirm')} />
          </FormField>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-caption text-fg-secondary">{t.reset.rulesTitle}</p>
          <ul className="flex flex-col gap-1.5">
            {(Object.keys(passwordRules) as (keyof typeof passwordRules)[]).map((rule) => {
              const ok = passwordRules[rule](password)
              return (
                <li key={rule} className={cn('flex items-center gap-2 text-caption', ok ? 'text-fg' : 'text-fg-secondary')}>
                  {ok ? <CheckCircle2 className="size-4 text-success" aria-hidden /> : <Circle className="size-4 text-fg-muted" aria-hidden />}
                  {t.reset.rules[rule]}
                </li>
              )
            })}
          </ul>
        </div>

        <Button type="submit" size="lg" icon={<Check />} loading={reset.isPending} disabled={!token}>
          {t.reset.submit}
        </Button>
      </form>
    </AuthSplitLayout>
  )
}
