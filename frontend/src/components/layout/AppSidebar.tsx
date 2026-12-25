import { Dialog as DialogPrimitive } from 'radix-ui'
import { FileText, History, LayoutDashboard, LogOut, CirclePlus, SlidersHorizontal, Sun, X } from 'lucide-react'
import { useNavigate } from 'react-router'
import { paths } from '@/app/routes'
import { Tooltip } from '@/components/ui/tooltip'
import { NavItem } from '@/design-system/components'
import { useAuth } from '@/features/auth/auth-context'
import { useLocale, useMessages } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { layoutMessages } from './layout-messages'

/**
 * Figma: Sidebar (5:208). 264 wide, bg/sidebar, padding 24/16/20, item gap 6.
 * Docked on the inline-start edge (right in Arabic, left in English).
 */
function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const t = useMessages(layoutMessages)
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await signOut()
    navigate(paths.login, { replace: true })
  }

  return (
    <div className="flex h-full flex-col gap-1.5 bg-sidebar px-4 pt-6 pb-5">
      <div className="flex items-center gap-3 px-2 pb-6">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-accent text-fg [&_svg]:size-6" aria-hidden>
          <Sun />
        </span>
        <div className="min-w-0">
          <p className="text-h3 text-on-dark">{t.product}</p>
          <p className="truncate text-caption text-on-dark-muted">{t.productTagline}</p>
        </div>
      </div>

      <p className="px-3.5 pb-1.5 text-overline text-on-dark-muted">{t.mainMenu}</p>
      <nav aria-label={t.mainMenu} className="flex flex-col gap-1.5" onClick={onNavigate}>
        <NavItem to={paths.dashboard} icon={<LayoutDashboard />}>
          {t.nav.dashboard}
        </NavItem>
        <NavItem to={paths.newInspection} icon={<CirclePlus />} end>
          {t.nav.newInspection}
        </NavItem>
        <InspectionsNavItem label={t.nav.history} />
        <NavItem to={paths.reports} icon={<FileText />}>
          {t.nav.reports}
        </NavItem>
        <NavItem to={paths.settings} icon={<SlidersHorizontal />}>
          {t.nav.settings}
        </NavItem>
      </nav>

      <div className="flex-1" />

      {user && (
        <div className="flex items-center gap-3 rounded-[12px] bg-sidebar-active p-3">
          <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-accent text-label text-fg" aria-hidden>
            {user.avatar_url ? <img src={user.avatar_url} alt="" className="size-full object-cover" /> : user.initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-body-strong text-on-dark">{user.full_name}</p>
            <p className="truncate text-caption text-on-dark-muted">{user.job_title}</p>
          </div>
          <Tooltip content={t.signOut}>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label={t.signOut}
              className="grid size-8 place-items-center rounded-sm text-on-dark-muted outline-none hover:text-on-dark focus-visible:shadow-[0_0_0_2px_var(--brand-accent)] [&_svg]:size-[18px] rtl:[&_svg]:-scale-x-100"
            >
              <LogOut />
            </button>
          </Tooltip>
        </div>
      )}
    </div>
  )
}

/** "سجل الفحوصات" stays active on inspection detail pages but not on /inspections/new. */
function InspectionsNavItem({ label }: { label: string }) {
  return (
    <NavItem to={paths.inspections} icon={<History />} isActiveOverride={(pathname) => pathname.startsWith('/inspections') && pathname !== paths.newInspection}>
      {label}
    </NavItem>
  )
}

/** Desktop: always visible at ≥1024 px. */
export function AppSidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[var(--sidebar-width)] shrink-0 lg:block print:hidden">
      <SidebarContent />
    </aside>
  )
}

/** Below 1024 px: the same sidebar as an off-canvas drawer (not in Figma, which is desktop-only). */
export function MobileSidebar({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useMessages(layoutMessages)
  const { dir } = useLocale()
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-sidebar/50 lg:hidden data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          dir={dir}
          className={cn(
            'fixed inset-y-0 start-0 z-50 w-[var(--sidebar-width)] max-w-[85vw] outline-none lg:hidden',
            'data-[state=open]:animate-in data-[state=open]:duration-200',
            dir === 'rtl' ? 'data-[state=open]:slide-in-from-right' : 'data-[state=open]:slide-in-from-left',
          )}
        >
          <DialogPrimitive.Title className="sr-only">{t.mainMenu}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{t.productTagline}</DialogPrimitive.Description>
          <SidebarContent onNavigate={() => onOpenChange(false)} />
          <DialogPrimitive.Close
            aria-label={t.closeMenu}
            className="absolute end-3 top-3 grid size-8 place-items-center rounded-sm text-on-dark-muted outline-none hover:text-on-dark focus-visible:shadow-[0_0_0_2px_var(--brand-accent)]"
          >
            <X className="size-[18px]" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
