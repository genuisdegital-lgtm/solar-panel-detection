import { Check } from 'lucide-react'
import { Checkbox as CheckboxPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Figma: Checkbox (36:331). 18 px, radius 5. Checked: brand/primary + white check. Unchecked: 1.5 px border/strong. */
export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        'peer inline-flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] border-border-strong bg-surface',
        'outline-none transition-colors focus-visible:shadow-focus',
        'data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-on-dark',
        'disabled:cursor-not-allowed disabled:opacity-45 aria-invalid:border-danger',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator>
        <Check className="size-3" strokeWidth={3} aria-hidden />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}
