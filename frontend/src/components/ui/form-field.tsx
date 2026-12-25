import { XCircle } from 'lucide-react'
import { useId, type ReactElement, type ReactNode } from 'react'
import { cloneElement, isValidElement } from 'react'
import { cn } from '@/lib/utils'

interface ControlProps {
  id?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

export interface FormFieldProps {
  label: ReactNode
  /** Helper text (Caption/12, text/secondary). */
  helper?: ReactNode
  /** Error message. Replaces the helper and marks the control invalid (Figma Input State=Error). */
  error?: ReactNode
  /** Content at the end of the label row, e.g. a "forgot password" link. */
  labelAction?: ReactNode
  className?: string
  /** A single control (Input, Textarea, Select trigger…). It receives id and aria attributes. */
  children: ReactElement<ControlProps>
}

/** Figma: Input (4:58) label + helper/error. Label is Label/12 text/primary, gap 6. */
export function FormField({ label, helper, error, labelAction, className, children }: FormFieldProps) {
  const autoId = useId()
  const controlId = children.props.id ?? autoId
  const messageId = `${controlId}-message`
  const hasMessage = Boolean(error || helper)

  const control = isValidElement(children)
    ? cloneElement(children, {
        id: controlId,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': hasMessage ? messageId : undefined,
      })
    : children

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={controlId} className="text-label text-fg">
          {label}
        </label>
        {labelAction}
      </div>
      {control}
      {error ? (
        <p id={messageId} role="alert" className="flex items-center gap-1.5 text-caption text-danger">
          <XCircle className="size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : helper ? (
        <p id={messageId} className="text-caption text-fg-secondary">
          {helper}
        </p>
      ) : null}
    </div>
  )
}
