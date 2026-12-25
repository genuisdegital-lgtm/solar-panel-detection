import { Bell, Globe, Menu, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { paths } from '@/app/routes'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useLocale, useMessages } from '@/lib/i18n'
import { formatDateTime } from '@/lib/format'
import { useMarkNotificationsRead, useNotifications } from '@/services/queries'
import { Breadcrumbs } from './Breadcrumbs'
import { useRouteHandle } from './use-route-handle'
import { layoutMessages } from './layout-messages'

const iconButton =
  'relative grid size-10 shrink-0 place-items-center rounded-md text-fg-secondary outline-none hover:bg-subtle focus-visible:shadow-focus [&_svg]:size-[18px]'

/**
 * Figma: Topbar (5:291). 72 high, bg/surface, bottom border, horizontal padding 32.
 * Start: breadcrumb above the H2 title. End: search (300×40), bell with unread dot, language button.
 */
export function AppHeader({ onOpenMenu }: { onOpenMenu: () => void }) {
  const t = useMessages(layoutMessages)
  const { locale, setLocale } = useLocale()
  const handle = useRouteHandle()

  return (
    <header className="sticky top-0 z-30 flex h-[var(--topbar-height)] shrink-0 items-center gap-3 border-b border-border bg-surface px-4 sm:px-8 print:hidden">
      <button type="button" className={`${iconButton} -ms-2 lg:hidden`} onClick={onOpenMenu} aria-label={t.openMenu}>
        <Menu />
      </button>

      <div className="min-w-0 flex-1">
        <div className="hidden sm:block">
          <Breadcrumbs />
        </div>
        <h1 className="truncate text-h2 text-fg">{handle?.title[locale]}</h1>
      </div>

      <GlobalSearch />
      <NotificationsMenu />
      <button
        type="button"
        onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
        aria-label={t.switchLanguage}
        className="flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-border px-3 text-label text-fg-secondary outline-none hover:bg-subtle focus-visible:shadow-focus [&_svg]:size-4"
      >
        <Globe aria-hidden />
        <span lang={locale === 'ar' ? 'en' : 'ar'}>{t.languageButton}</span>
      </button>
    </header>
  )
}

/** Searches inspections: sends the query to the history page (?q=). */
function GlobalSearch() {
  const t = useMessages(layoutMessages)
  const navigate = useNavigate()
  const [value, setValue] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const q = value.trim()
    navigate(q ? `${paths.inspections}?q=${encodeURIComponent(q)}` : paths.inspections)
  }

  return (
    <form role="search" onSubmit={submit} className="hidden w-[300px] md:block">
      <Input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t.searchPlaceholder}
        aria-label={t.search}
        icon={<Search />}
        boxClassName="h-10 border-transparent bg-canvas"
      />
    </form>
  )
}

function NotificationsMenu() {
  const t = useMessages(layoutMessages)
  const { locale } = useLocale()
  const { data } = useNotifications()
  const markRead = useMarkNotificationsRead()
  const unread = data?.filter((n) => !n.read).length ?? 0

  return (
    <DropdownMenu onOpenChange={(open) => !open && unread > 0 && markRead.mutate()}>
      <DropdownMenuTrigger className={iconButton} aria-label={unread ? `${t.notifications} (${unread})` : t.notifications}>
        <Bell />
        {unread > 0 && <span className="absolute end-2.5 top-2.5 size-2 rounded-full bg-danger ring-2 ring-surface" aria-hidden />}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80">
        <p className="px-3 py-2 text-body-strong text-fg">{t.notifications}</p>
        <DropdownMenuSeparator />
        {data && data.length === 0 && <p className="px-3 py-4 text-body text-fg-muted">{t.noNotifications}</p>}
        {data?.map((n) => (
          <DropdownMenuItem key={n.id} asChild className="items-start">
            <Link to={paths.inspection(n.inspection_id)}>
              <span
                className={`mt-2 size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : n.kind === 'analysis_failed' ? 'bg-danger' : n.kind === 'review_needed' ? 'bg-warning' : 'bg-success'}`}
                aria-hidden
              />
              <span className="flex min-w-0 flex-col">
                <span className={n.read ? 'text-fg-secondary' : 'text-fg'}>{t.notification[n.kind](n.inspection_id)}</span>
                <span className="text-caption text-fg-muted">{formatDateTime(n.created_at, locale)}</span>
              </span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
