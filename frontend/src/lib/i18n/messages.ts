import { useLocale } from './locale-context'
import type { Locale } from './locale'

/**
 * Typed per-feature message dictionaries. Define the Arabic object first; the English one must have the same keys.
 *
 *   const messages = defineMessages({ ar: { title: 'التقارير' }, en: { title: 'Reports' } })
 *   const t = useMessages(messages)
 */
export function defineMessages<T extends Record<string, unknown>>(dict: { ar: T; en: { [K in keyof T]: T[K] } }) {
  return dict as Record<Locale, T>
}

export function useMessages<T>(dict: Record<Locale, T>): T {
  return dict[useLocale().locale]
}
