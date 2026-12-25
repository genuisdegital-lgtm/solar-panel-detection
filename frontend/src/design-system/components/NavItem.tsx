import { NavLink, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface NavItemProps {
  to: string
  icon: ReactNode
  children: ReactNode
  end?: boolean
  /** Custom active rule when the URL match is not enough. */
  isActiveOverride?: (pathname: string) => boolean
}

/**
 * Figma: Nav Item (4:109). Padding 10/14, gap 12, radius/md, 20 px icon, Body/Strong 14.
 * Default: text/on-dark-muted. Active: bg/sidebar-active, white text, and a 3×24 brand/accent bar (radius 2)
 * on the outer edge (inline start: right in RTL, left in LTR). Figma defines no hover; only the text brightens.
 */
export function NavItem({ to, icon, children, end, isActiveOverride }: NavItemProps) {
  const { pathname } = useLocation()
  return (
    <NavLink to={to} end={end} className={({ isActive }) => navItemClasses(isActiveOverride ? isActiveOverride(pathname) : isActive)}>
      {({ isActive: matched }) => {
        const isActive = isActiveOverride ? isActiveOverride(pathname) : matched
        return (
          <>
            {icon}
            <span className="truncate">{children}</span>
            {isActive && (
              <span className="absolute start-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-[2px] bg-accent" aria-hidden />
            )}
          </>
        )
      }}
    </NavLink>
  )
}

function navItemClasses(isActive: boolean) {
  return cn(
    'relative flex items-center gap-3 rounded-md px-3.5 py-2.5 text-body-strong outline-none transition-colors',
    'focus-visible:shadow-[0_0_0_2px_var(--brand-accent)] [&_svg]:size-5 [&_svg]:shrink-0',
    isActive ? 'bg-sidebar-active text-on-dark' : 'text-on-dark-muted hover:text-on-dark',
  )
}
