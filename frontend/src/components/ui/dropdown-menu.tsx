import { DropdownMenu as MenuPrimitive } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const DropdownMenu = MenuPrimitive.Root
export const DropdownMenuTrigger = MenuPrimitive.Trigger

/** Figma: Dropdown Menu (37:382). Surface, 1 px border, radius 10, Shadow/md, padding 6, gap 2, min width 222. */
export function DropdownMenuContent({ className, sideOffset = 6, align = 'end', ...props }: ComponentProps<typeof MenuPrimitive.Content>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(
          'z-50 flex min-w-[222px] flex-col gap-0.5 rounded-md border border-border bg-surface p-1.5 shadow-md',
          'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
          className,
        )}
        {...props}
      />
    </MenuPrimitive.Portal>
  )
}

interface DropdownMenuItemProps extends ComponentProps<typeof MenuPrimitive.Item> {
  icon?: ReactNode
  /** Figma State=Destructive: status/danger text. */
  destructive?: boolean
}

/** Figma: Menu Item (37:345). Padding 8/12, gap 8, radius 8, Body 14, 16 px icon at the start. Hover: bg/subtle. */
export function DropdownMenuItem({ className, icon, destructive, children, ...props }: DropdownMenuItemProps) {
  return (
    <MenuPrimitive.Item
      className={cn(
        'flex cursor-default items-center gap-2 rounded-[8px] px-3 py-2 text-body outline-none select-none',
        '[&_svg]:size-4 [&_svg]:shrink-0 data-highlighted:bg-subtle data-disabled:pointer-events-none data-disabled:opacity-45',
        destructive ? 'text-danger' : 'text-fg',
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </MenuPrimitive.Item>
  )
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof MenuPrimitive.Separator>) {
  return <MenuPrimitive.Separator className={cn('my-0.5 h-px bg-border', className)} {...props} />
}
