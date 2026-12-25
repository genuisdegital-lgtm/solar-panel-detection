import { useEffect } from 'react'
import { Outlet } from 'react-router'
import { useLocale } from '@/lib/i18n'
import { useRouteHandle } from './use-route-handle'

/** Auth screens (01, 07, 07b, 08) have no app shell; this only keeps the document title in sync. */
export function AuthLayout() {
  const handle = useRouteHandle()
  const { locale } = useLocale()
  useEffect(() => {
    document.title = handle ? `${handle.title[locale]} · Solar AI` : 'Solar AI'
  }, [handle, locale])
  return <Outlet />
}
