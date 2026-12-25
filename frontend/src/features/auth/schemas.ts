import { z } from 'zod'

/** Error messages are message keys, resolved by the page in the current language. */
export const emailSchema = z.string().trim().min(1, 'emailRequired').email('emailInvalid')

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'passwordRequired'),
  remember: z.boolean(),
})
export type LoginValues = z.infer<typeof loginSchema>

export const forgotSchema = z.object({ email: emailSchema })
export type ForgotValues = z.infer<typeof forgotSchema>

export const passwordRules = {
  length: (v: string) => v.length >= 8,
  cases: (v: string) => /[a-z]/.test(v) && /[A-Z]/.test(v),
  symbol: (v: string) => /[\d\W_]/.test(v),
} as const

export const resetSchema = z
  .object({
    password: z
      .string()
      .min(1, 'passwordRequired')
      .refine((v) => Object.values(passwordRules).every((rule) => rule(v)), 'passwordWeak'),
    confirm: z.string(),
  })
  .refine((values) => values.password === values.confirm, { path: ['confirm'], message: 'mismatch' })
export type ResetValues = z.infer<typeof resetSchema>
