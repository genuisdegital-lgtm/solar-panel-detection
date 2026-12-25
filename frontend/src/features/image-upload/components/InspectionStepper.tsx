import { Check } from 'lucide-react'
import { Fragment } from 'react'
import { useMessages } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { uploadMessages } from '../upload-messages'

/**
 * Figma: Stepper (9:706). Card padding 18/24; 32 px circles (done: status/success + check, current: brand/primary
 * + number, upcoming: bg/canvas with border/strong), "الخطوة n" caption over the step title, 2 px connectors.
 */
export function InspectionStepper({ current, done }: { current: number; done: boolean[] }) {
  const t = useMessages(uploadMessages)
  return (
    <nav aria-label={t.stepsLabel} className="rounded-lg border border-border bg-surface px-6 py-[18px] shadow-sm">
      <ol className="flex items-center gap-3 overflow-x-auto">
        {t.steps.map((title, index) => {
          const isDone = done[index] ?? false
          const isCurrent = !isDone && index === current
          return (
            <Fragment key={title}>
              {index > 0 && <li aria-hidden className={cn('h-0.5 min-w-6 flex-1 rounded-[1px]', done[index - 1] ? 'bg-primary' : 'bg-border')} />}
              <li className="flex shrink-0 items-center gap-2.5" aria-current={isCurrent ? 'step' : undefined}>
                <span
                  className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-full text-label',
                    isDone && 'bg-success text-on-dark',
                    isCurrent && 'bg-primary text-on-dark',
                    !isDone && !isCurrent && 'border border-border-strong bg-canvas text-fg-muted',
                  )}
                >
                  {isDone ? <Check className="size-4" strokeWidth={3} aria-hidden /> : index + 1}
                </span>
                <span className="flex flex-col">
                  <span className="text-caption text-fg-muted">{t.step(index + 1)}</span>
                  <span className={cn('text-body-strong whitespace-nowrap', isDone || isCurrent ? 'text-fg' : 'text-fg-muted')}>{title}</span>
                </span>
              </li>
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
