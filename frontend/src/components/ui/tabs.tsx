import { Tabs as TabsPrimitive } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const Tabs = TabsPrimitive.Root
export const TabsContent = TabsPrimitive.Content

/** Figma (History, Reports): tab row with a bottom border, padding 0/24, gap 24. */
export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn('flex items-center gap-6 border-b border-border px-6', className)} {...props} />
}

interface TabsTriggerProps extends ComponentProps<typeof TabsPrimitive.Trigger> {
  count?: ReactNode
}

/**
 * Tab with optional count. Padding 14 vertical, gap 8. Active: 2 px brand/primary bottom border,
 * Body/Strong brand/primary, count pill brand/primary + white. Inactive: text/secondary, count on bg/canvas.
 */
export function TabsTrigger({ className, count, children, ...props }: TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'group -mb-px inline-flex items-center gap-2 border-b-2 border-transparent py-3.5 text-body text-fg-secondary outline-none',
        'hover:text-fg focus-visible:shadow-focus',
        'data-[state=active]:border-primary data-[state=active]:text-body-strong data-[state=active]:text-primary',
        className,
      )}
      {...props}
    >
      {children}
      {count != null && (
        <span
          className={cn(
            'rounded-full bg-canvas px-2 py-px text-label text-fg-secondary',
            'group-data-[state=active]:bg-primary group-data-[state=active]:text-on-dark',
          )}
        >
          {count}
        </span>
      )}
    </TabsPrimitive.Trigger>
  )
}
