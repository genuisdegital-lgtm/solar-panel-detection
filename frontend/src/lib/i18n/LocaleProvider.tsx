import { Direction } from 'radix-ui'
import { useCallback, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { defaultLocale, directionOf, isLocale, localeStorageKey, type Locale } from './locale'
import { LocaleContext, type LocaleContextValue } from './locale-context'

function initialLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(localeStorageKey)
    if (isLocale(stored)) return stored
  } catch {
    // Storage can be unavailable (private mode); fall back to Arabic.
  }
  return defaultLocale
}

/**
 * Owns the interface language. Sets `lang` and `dir` on <html> so the whole document,
 * including portals (dialogs, menus, toasts), follows the language direction.
 */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale)
  const dir = directionOf(locale)

  useLayoutEffect(() => {
    const root = document.documentElement
    root.lang = locale
    root.dir = dir
  }, [locale, dir])

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    try {
      window.localStorage.setItem(localeStorageKey, next)
    } catch {
      // Ignore storage failures; the choice still applies for this session.
    }
  }, [])

  const value = useMemo<LocaleContextValue>(() => ({ locale, dir, setLocale }), [locale, dir, setLocale])

  return (
    <LocaleContext.Provider value={value}>
      {/* Radix primitives (menus, sliders, tabs) read direction from here for keyboard and layout. */}
      <Direction.Provider dir={dir}>{children}</Direction.Provider>
    </LocaleContext.Provider>
  )
}
