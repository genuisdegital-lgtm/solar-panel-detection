import { Slider as SliderPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/**
 * Figma (Results, Settings): confidence-threshold slider. 6 px track (border/default), brand/primary range,
 * white thumb with a 2 px brand/primary border. Follows the document direction (fills from the right in RTL).
 */
export function Slider({ className, defaultValue, value, ...props }: ComponentProps<typeof SliderPrimitive.Root>) {
  const thumbs = (value ?? defaultValue ?? [0]).length
  return (
    <SliderPrimitive.Root
      className={cn('relative flex h-4 w-40 touch-none items-center select-none data-disabled:opacity-45', className)}
      defaultValue={defaultValue}
      value={value}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-border">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      {Array.from({ length: thumbs }, (_, i) => (
        <SliderPrimitive.Thumb
          key={i}
          className="block size-3.5 rounded-full border-2 border-primary bg-surface outline-none focus-visible:shadow-focus"
        />
      ))}
    </SliderPrimitive.Root>
  )
}
