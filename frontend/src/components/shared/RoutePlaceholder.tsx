import { useMatches } from 'react-router'
import type { RouteHandle } from '@/app/routes'
import { useLocale } from '@/lib/i18n'

function isRouteHandle(value: unknown): value is RouteHandle {
  return typeof value === 'object' && value !== null && 'title' in value && 'figma' in value
}

/**
 * Temporary page body used until each screen is built (Phase 5).
 * Shows the route's title and its Figma frame, plus a working language switch to check RTL/LTR.
 */
export function RoutePlaceholder() {
  const { locale, dir, setLocale } = useLocale()
  const handle = useMatches()
    .map((match) => match.handle)
    .filter(isRouteHandle)
    .at(-1)

  const title = handle?.title[locale] ?? ''
  const nextLocale = locale === 'ar' ? 'en' : 'ar'

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-2 px-8">
      <p className="text-overline text-fg-muted uppercase">Solar AI</p>
      <h1 className="text-h1 text-fg">{title}</h1>
      <p className="text-body text-fg-secondary">
        {locale === 'ar' ? 'هذه الشاشة قيد البناء. إطار Figma:' : 'This screen is not built yet. Figma frame:'}{' '}
        <span className="text-caption">{handle?.figma}</span>
      </p>
      <p className="text-caption text-fg-muted">
        lang={locale} · dir={dir}
      </p>
      <button
        type="button"
        onClick={() => setLocale(nextLocale)}
        className="mt-4 self-start rounded-md border border-border bg-surface px-3 py-1.5 text-label text-fg hover:bg-subtle"
      >
        {nextLocale === 'en' ? 'English' : 'العربية'}
      </button>
    </main>
  )
}
