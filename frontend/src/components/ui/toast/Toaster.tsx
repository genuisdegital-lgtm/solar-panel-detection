import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { Toast as ToastPrimitive } from 'radix-ui'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { dismissToast, useToasts, type ToastType } from './toast-store'

const tones: Record<ToastType, { tile: string; Icon: typeof Info }> = {
  success: { tile: 'bg-success-soft text-success', Icon: CheckCircle2 },
  error: { tile: 'bg-danger-soft text-danger', Icon: XCircle },
  info: { tile: 'bg-info-soft text-info', Icon: Info },
  warning: { tile: 'bg-warning-soft text-warning', Icon: AlertTriangle },
}

/**
 * Figma: Toast (36:444). 360 wide, padding 12/14, gap 12, radius 10, 1 px border, Shadow/md.
 * 32 px round icon tile, title Body/Strong, description Caption text/secondary, close at the end.
 * Placement (approved): top corner at the inline end (top-left in RTL, top-right in LTR).
 */
export function Toaster() {
  const items = useToasts()
  const { locale } = useLocale()

  return (
    <ToastPrimitive.Provider swipeDirection={locale === 'ar' ? 'left' : 'right'} label={locale === 'ar' ? 'إشعار' : 'Notification'}>
      {items.map((item) => {
        const { tile, Icon } = tones[item.type]
        return (
          <ToastPrimitive.Root
            key={item.id}
            type={item.type === 'error' ? 'foreground' : 'background'}
            duration={item.type === 'error' ? Infinity : 5000}
            onOpenChange={(open) => {
              if (!open) dismissToast(item.id)
            }}
            className={cn(
              'flex w-[360px] max-w-[calc(100vw-2rem)] items-start gap-3 rounded-md border border-border bg-surface px-3.5 py-3 shadow-md',
              'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
            )}
          >
            <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', tile)}>
              <Icon className="size-[18px]" aria-hidden />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <ToastPrimitive.Title className="text-body-strong text-fg">{item.title}</ToastPrimitive.Title>
              {item.description && (
                <ToastPrimitive.Description className="text-caption text-fg-secondary">{item.description}</ToastPrimitive.Description>
              )}
            </div>
            <ToastPrimitive.Close
              className="rounded-sm text-fg-muted outline-none hover:text-fg focus-visible:shadow-focus"
              aria-label={locale === 'ar' ? 'إغلاق' : 'Close'}
            >
              <X className="size-4" aria-hidden />
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        )
      })}
      <ToastPrimitive.Viewport className="fixed top-4 end-4 z-[60] flex flex-col gap-3 outline-none" />
    </ToastPrimitive.Provider>
  )
}
