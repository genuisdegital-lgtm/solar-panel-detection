import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Figma app screens: content padding 32, gap 24, 1112 px wide at the 1440 frame. */
export function PageContainer({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mx-auto flex w-full max-w-[1112px] flex-col gap-6 p-4 sm:p-8 print:max-w-none print:p-0 [&>*]:min-w-0', className)} {...props} />
}
