import type { CSSProperties } from 'react'
import { cssVar, type DefectClass } from '@/design-system/tokens'
import { defectLabels } from '@/design-system/tokens/domain'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * Figma: Defect Tag (4:93). Radius 6, padding 4/10, gap 8, 10 px swatch (radius 3), Label/12 text/primary.
 * Background = defect color at 10%, border = defect color at 40%.
 */
export function DefectTag({
  type,
  label = 'full',
  className,
}: {
  type: DefectClass
  label?: 'full' | 'short'
  className?: string
}) {
  const { locale } = useLocale()
  const color = cssVar(`defect-${type}`)
  const style = {
    '--defect': color,
    backgroundColor: 'color-mix(in srgb, var(--defect) 10%, transparent)',
    borderColor: 'color-mix(in srgb, var(--defect) 40%, transparent)',
  } as CSSProperties

  return (
    <span
      className={cn('inline-flex items-center gap-2 rounded-sm border px-2.5 py-1 text-label text-fg', className)}
      style={style}
    >
      <span className="size-2.5 shrink-0 rounded-[3px] bg-(--defect)" aria-hidden />
      {defectLabels[type][label][locale]}
    </span>
  )
}

/** Small color swatch for a defect class (legends, overlapping swatches in tables). */
export function DefectSwatch({ type, className }: { type: DefectClass; className?: string }) {
  return (
    <span
      className={cn('inline-block size-2.5 shrink-0 rounded-[3px]', className)}
      style={{ backgroundColor: cssVar(`defect-${type}`) }}
      aria-hidden
    />
  )
}
