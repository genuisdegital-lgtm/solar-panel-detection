import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { setFormatSettings } from '@/lib/format'
import { useLocale } from '@/lib/i18n'
import { usePreferences } from '@/services/queries'
import { AppHeader } from './AppHeader'
import { AppSidebar, MobileSidebar } from './AppSidebar'
import { useRouteHandle } from './use-route-handle'

/** App shell for screens 02–06 and 09–12: sidebar + topbar + scrolling content. */
export function MainLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()
  const handle = useRouteHandle()
  const { locale } = useLocale()
  const preferences = usePreferences()
  // Applied during render so every page below formats dates with the current preference.
  if (preferences.data) setFormatSettings({ timeZone: preferences.data.time_zone, dateStyle: preferences.data.date_format })

  useEffect(() => {
    document.title = handle ? `${handle.title[locale]} · Solar AI` : 'Solar AI'
  }, [handle, locale])

  // Back to the top on page change (the content area is the document).
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="flex min-h-dvh bg-canvas">
      <AppSidebar />
      <MobileSidebar open={menuOpen} onOpenChange={setMenuOpen} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader onOpenMenu={() => setMenuOpen(true)} />
        <main id="main" className="flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
