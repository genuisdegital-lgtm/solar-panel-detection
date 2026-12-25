import { Fragment } from 'react'
import { Link, useParams } from 'react-router'
import { homeCrumb, paths } from '@/app/routes'
import { useLocale, useMessages } from '@/lib/i18n'
import { layoutMessages } from './layout-messages'
import { useRouteHandle } from './use-route-handle'


/** Figma Topbar breadcrumb: Caption, text/muted, "الرئيسية / لوحة التحكم". */
export function Breadcrumbs() {
  const handle = useRouteHandle()
  const { locale } = useLocale()
  const t = useMessages(layoutMessages)
  const params = useParams()
  if (!handle) return null
  const current = (handle.crumbParam && params[handle.crumbParam]) || handle.title[locale]

  const trail: { to: string; title: string }[] = [{ to: paths.dashboard, title: homeCrumb[locale] }]
  if (handle.parent) trail.push({ to: handle.parent.to, title: handle.parent.title[locale] })

  return (
    <nav aria-label={t.breadcrumb}>
      <ol className="flex flex-wrap items-center gap-1 text-caption text-fg-muted">
        {trail.map((crumb) => (
          <Fragment key={crumb.to}>
            <li>
              <Link to={crumb.to} className="rounded-sm outline-none hover:text-fg-secondary focus-visible:shadow-focus">
                {crumb.title}
              </Link>
            </li>
            <li aria-hidden>/</li>
          </Fragment>
        ))}
        <li aria-current="page">{current}</li>
      </ol>
    </nav>
  )
}
