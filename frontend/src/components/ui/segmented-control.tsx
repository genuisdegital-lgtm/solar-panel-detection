import { ToggleGroup } from 'radix-ui'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
  icon?: ReactNode
}

interface SegmentedControlProps<T extends string> {
  value: T
  onValueChange: (value: T) => void
  options: readonly SegmentedOption<T>[]
  'aria-label': string
  className?: string
}

/**
 * Figma (Results view mode, Report language, Settings): track bg/canvas, padding 4, radius 10, gap 2.
 * Active item: white, radius 8, Shadow/sm, Label/12 text/primary. Inactive: text/secondary.
 */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  className,
  ...aria
}: SegmentedControlProps<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(next) => {
        // A single-select toggle group emits "" when the active item is pressed again; keep the selection.
        const match = options.find((option) => option.value === next)
        if (match) onValueChange(match.value)
      }}
      className={cn('inline-flex items-center gap-0.5 rounded-md bg-canvas p-1', className)}
      {...aria}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1 text-label text-fg-secondary outline-none',
            'hover:text-fg focus-visible:shadow-focus [&_svg]:size-3.5',
            'data-[state=on]:bg-surface data-[state=on]:text-fg data-[state=on]:shadow-sm',
          )}
        >
          {option.icon}
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
