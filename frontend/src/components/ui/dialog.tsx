import { AlertTriangle, X } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

interface DialogContentProps extends Omit<ComponentProps<typeof DialogPrimitive.Content>, 'title'> {
  title: ReactNode
  description?: ReactNode
  /** Figma Dialog Type. `danger` adds the 40 px danger icon tile. */
  tone?: 'default' | 'danger'
  /** Footer buttons, in reading order (primary action last). */
  footer?: ReactNode
}

/**
 * Figma: Dialog (37:432) over a bg/sidebar 50% scrim. Width 480, padding 24, gap 24, radius 14, Shadow/md.
 * Header: optional icon tile, title H2, body Body text/secondary, close (x) at the end. Footer: buttons, gap 12.
 * Esc and clicking the scrim close it (Radix).
 */
export function DialogContent({
  title,
  description,
  tone = 'default',
  footer,
  children,
  className,
  ...props
}: DialogContentProps) {
  const { locale } = useLocale()
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        className={cn(
          'fixed inset-0 z-50 bg-sidebar/50',
          'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
        )}
      />
      <DialogPrimitive.Content
        className={cn(
          'fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 flex-col gap-6',
          'rounded-lg bg-surface p-6 shadow-md outline-none',
          'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
          className,
        )}
        {...props}
      >
        <div className="flex items-start gap-4">
          {tone === 'danger' && (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
              <AlertTriangle className="size-5" aria-hidden />
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <DialogPrimitive.Title className="text-h2 text-fg">{title}</DialogPrimitive.Title>
            {description ? (
              <DialogPrimitive.Description className="text-body text-fg-secondary">{description}</DialogPrimitive.Description>
            ) : (
              <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close
            className="rounded-sm text-fg-muted outline-none hover:text-fg focus-visible:shadow-focus"
            aria-label={locale === 'ar' ? 'إغلاق' : 'Close'}
          >
            <X className="size-[18px]" aria-hidden />
          </DialogPrimitive.Close>
        </div>
        {children}
        {footer && <div className="flex items-center gap-3">{footer}</div>}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}
