import { Switch as SwitchPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/**
 * Figma: Switch (36:326). 34×20 track, 16 px white thumb.
 * On: brand/primary. Off: border/strong. Disabled: 45% opacity.
 * Thumb position follows the approved Figma design: off = left, on = right, in both directions
 * (the track is laid out LTR on purpose).
 */
export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      dir="ltr"
      className={cn(
        'group inline-flex h-5 w-[34px] shrink-0 items-center rounded-full bg-border-strong p-0.5 outline-none transition-colors',
        'focus-visible:shadow-focus data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          'block size-4 rounded-full bg-surface shadow-sm transition-transform',
          'data-[state=checked]:translate-x-3.5',
        )}
      />
    </SwitchPrimitive.Root>
  )
}
