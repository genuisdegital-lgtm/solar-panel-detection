import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Mail, MailCheck, RotateCw, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { useMessages } from '@/lib/i18n'
import { api } from '@/services/api'
import { authMessages } from '../auth-messages'
import { AuthHeading, AuthSplitLayout } from '../components/AuthSplitLayout'
import { BackLink } from '../components/BackLink'
import { forgotSchema, type ForgotValues } from '../schemas'

const RESEND_SECONDS = 45

/** Figma: Forgot password (07, 38:2065) and Reset link sent (07b, 38:2328) with the 00:45 resend countdown. */
export default function ForgotPasswordPage() {
  const t = useMessages(authMessages)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [remaining, setRemaining] = useState(0)

  const form = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } })
  const request = useMutation({
    mutationFn: (email: string) => api.auth.requestPasswordReset(email),
    onError: (error) => toast('error', t.forgot.failed, error.message),
  })

  useEffect(() => {
    if (remaining <= 0) return
    const timer = window.setTimeout(() => setRemaining((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [remaining])

  const send = (email: string, resend = false) =>
    request.mutate(email, {
      onSuccess: () => {
        setSentTo(email)
        setRemaining(RESEND_SECONDS)
        if (resend) toast('success', t.forgot.resent)
      },
    })

  const err = form.formState.errors.email?.message
  const countdown = `00:${String(remaining).padStart(2, '0')}`

  return (
    <AuthSplitLayout>
      {sentTo ? (
        <div className="flex flex-col gap-6">
          <span className="grid size-14 place-items-center rounded-full bg-success-soft text-success" aria-hidden>
            <MailCheck className="size-6" />
          </span>
          <AuthHeading back={<BackLink>{t.forgot.back}</BackLink>} title={t.forgot.sentTitle} subtitle={t.forgot.sentBody(sentTo)} />
          <p className="text-caption text-fg-secondary">{t.forgot.noEmail}</p>
          <Button variant="secondary" size="lg" icon={<RotateCw />} disabled={remaining > 0} loading={request.isPending} onClick={() => send(sentTo, true)}>
            {remaining > 0 ? <span aria-live="polite">{t.forgot.resendIn(countdown)}</span> : t.forgot.resend}
          </Button>
        </div>
      ) : (
        <form noValidate onSubmit={form.handleSubmit(({ email }) => send(email.trim()))} className="flex flex-col gap-6">
          <AuthHeading back={<BackLink>{t.forgot.back}</BackLink>} title={t.forgot.title} subtitle={t.forgot.subtitle} />
          <FormField label={t.email} error={err ? t.errors[err as keyof typeof t.errors] : undefined}>
            <Input type="email" autoComplete="email" dir="ltr" placeholder={t.emailPlaceholder} icon={<Mail />} {...form.register('email')} />
          </FormField>
          <Button type="submit" size="lg" icon={<Send className="rtl:-scale-x-100" />} loading={request.isPending}>
            {t.forgot.submit}
          </Button>
        </form>
      )}
    </AuthSplitLayout>
  )
}
