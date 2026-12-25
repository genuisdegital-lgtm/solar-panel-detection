export const locales = ['ar', 'en'] as const
export type Locale = (typeof locales)[number]
export type Direction = 'rtl' | 'ltr'

export const defaultLocale: Locale = 'ar'
export const localeStorageKey = 'solar-ai.locale'

export function directionOf(locale: Locale): Direction {
  return locale === 'ar' ? 'rtl' : 'ltr'
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (locales as readonly string[]).includes(value)
}

/** A string in both interface languages. */
export type Localized = Record<Locale, string>
