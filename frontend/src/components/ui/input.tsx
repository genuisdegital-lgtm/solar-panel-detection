import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { fieldBoxClasses } from './field-classes'

/** Figma: Input (4:58) field. Styles live in field-classes.ts (shared with Select). */
export interface InputProps extends ComponentProps<'input'> {
  /** Icon at the start of the field. */
  icon?: ReactNode
  /** Element at the end of the field, e.g. a show-password toggle. */
  endAdornment?: ReactNode
  /** Classes for the outer field box. */
  boxClassName?: string
}

export function Input({ className, boxClassName, icon, endAdornment, type = 'text', ...props }: InputProps) {
  return (
    <div className={cn(fieldBoxClasses, boxClassName)}>
      {icon}
      <input
        type={type}
        className={cn(
          'min-w-0 flex-1 bg-transparent outline-none placeholder:text-fg-muted disabled:cursor-not-allowed',
          className,
        )}
        {...props}
      />
      {endAdornment}
    </div>
  )
}
