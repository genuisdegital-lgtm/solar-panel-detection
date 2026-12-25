import { createContext, useContext } from 'react'
import type { Direction, Locale } from './locale'

export interface LocaleContextValue {
  locale: Locale
  dir: Direction
  setLocale: (locale: Locale) => void
}

export const LocaleContext = createContext<LocaleContextValue | null>(null)

export function useLocale(): LocaleContextValue {
  const value = useContext(LocaleContext)
  if (!value) throw new Error('useLocale must be used inside <LocaleProvider>')
  return value
}
