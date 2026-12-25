import { Check, ChevronDown } from 'lucide-react'
import { Select as SelectPrimitive } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { fieldBoxClasses } from './field-classes'

export const Select = SelectPrimitive.Root
export const SelectGroup = SelectPrimitive.Group
export const SelectValue = SelectPrimitive.Value

interface SelectTriggerProps extends ComponentProps<typeof SelectPrimitive.Trigger> {
  /** Leading icon. */
  icon?: ReactNode
  /**
   * `field`: full-width form select that looks like Input (Settings).
   * `chip`: compact filter chip (History filters): padding 9/12, Label/12 text/secondary, 16 px icon.
   */
  appearance?: 'field' | 'chip'
}

export function SelectTrigger({ className, icon, appearance = 'field', children, ...props }: SelectTriggerProps) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        appearance === 'field'
          ? cn(fieldBoxClasses, 'text-start focus-visible:border-primary focus-visible:shadow-focus aria-invalid:border-danger')
          : cn(
              'inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-[9px] text-label text-fg-secondary',
              'outline-none hover:bg-subtle focus-visible:shadow-focus data-[state=open]:border-primary',
              '[&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-fg-secondary',
            ),
        'disabled:cursor-not-allowed disabled:opacity-45 data-placeholder:text-fg-muted',
        className,
      )}
      {...props}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <SelectPrimitive.Icon asChild>
        <ChevronDown className="!size-3.5 shrink-0 text-fg-muted" aria-hidden />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

/** Open list. Uses the Figma Dropdown Menu styling (37:382): surface, 1 px border, radius 10, Shadow/md, padding 6. */
export function SelectContent({
  className,
  children,
  position = 'popper',
  ...props
}: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position={position}
        sideOffset={6}
        className={cn(
          'z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden',
          'rounded-md border border-border bg-surface p-1.5 shadow-md',
          'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="flex flex-col gap-0.5">{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}

/** Figma: Menu Item (37:345). Padding 8/12, radius 8, Body 14. Hover bg/subtle; selected brand/primary-soft + check. */
export function SelectItem({ className, children, ...props }: ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        'relative flex cursor-default items-center gap-2 rounded-[8px] px-3 py-2 text-body text-fg outline-none select-none',
        'data-highlighted:bg-subtle data-[state=checked]:bg-primary-soft data-[state=checked]:text-primary',
        'data-disabled:pointer-events-none data-disabled:opacity-45',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="ms-auto">
        <Check className="size-4" aria-hidden />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}
