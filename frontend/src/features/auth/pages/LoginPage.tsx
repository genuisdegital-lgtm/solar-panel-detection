import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Mail } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { useMutation } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router'
import { paths } from '@/app/routes'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { useMessages } from '@/lib/i18n'
import { api } from '@/services/api'
import { authMessages } from '../auth-messages'
import { useAuth } from '../auth-context'
import { AuthHeading, AuthSplitLayout } from '../components/AuthSplitLayout'
import { PasswordInput } from '../components/PasswordInput'
import { emailSchema, loginSchema, type LoginValues } from '../schemas'

/** Figma: Login (01, 6:2). Authentication itself is done by the backend; the mock accepts any valid input. */
export default function LoginPage() {
  const t = useMessages(authMessages)
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? paths.dashboard

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', remember: true },
  })
  const err = (key?: string) => (key ? t.errors[key as keyof typeof t.errors] : undefined)

  const login = useMutation({
    mutationFn: (values: LoginValues) => api.auth.login(values),
    onSuccess: (session, values) => {
      signIn(session, values.remember)
      navigate(from, { replace: true })
    },
    onError: (error) => toast('error', t.login.failed, error.message),
  })

  const magic = useMutation({
    mutationFn: (email: string) => api.auth.requestMagicLink(email),
    onSuccess: (_data, email) => toast('success', t.login.magicSent, t.login.magicSentBody(email)),
    onError: (error) => toast('error', t.login.failed, error.message),
  })

  const sendMagicLink = async () => {
    const valid = await form.trigger('email')
    const email = form.getValues('email')
    if (valid && emailSchema.safeParse(email).success) magic.mutate(email.trim())
  }

  return (
    <AuthSplitLayout>
      <form noValidate onSubmit={form.handleSubmit((values) => login.mutate(values))} className="flex flex-col gap-6">
        <AuthHeading title={t.login.title} subtitle={t.login.subtitle} />

        <div className="flex flex-col gap-4">
          <FormField label={t.email} error={err(form.formState.errors.email?.message)}>
            <Input type="email" autoComplete="email" dir="ltr" placeholder={t.emailPlaceholder} icon={<Mail />} {...form.register('email')} />
          </FormField>
          <FormField label={t.password} error={err(form.formState.errors.password?.message)}>
            <PasswordInput autoComplete="current-password" placeholder="••••••••" {...form.register('password')} />
          </FormField>

          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-body text-fg">
              <Controller
                control={form.control}
                name="remember"
                render={({ field }) => <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />}
              />
              {t.login.remember}
            </label>
            <Link to={paths.forgotPassword} className="rounded-sm text-body-strong text-primary outline-none hover:text-primary-hover focus-visible:shadow-focus">
              {t.login.forgot}
            </Link>
          </div>
        </div>

        <Button type="submit" size="lg" icon={<ArrowLeft className="ltr:-scale-x-100" />} loading={login.isPending}>
          {t.login.submit}
        </Button>

        <div className="flex items-center gap-3 text-caption text-fg-muted" role="separator">
          <span className="h-px flex-1 bg-border" />
          {t.login.or}
          <span className="h-px flex-1 bg-border" />
        </div>

        <Button type="button" variant="secondary" size="lg" icon={<Mail />} onClick={sendMagicLink} loading={magic.isPending}>
          {t.login.magicLink}
        </Button>
      </form>
    </AuthSplitLayout>
  )
}
