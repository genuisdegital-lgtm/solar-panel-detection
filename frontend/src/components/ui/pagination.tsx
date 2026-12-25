import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { pageItems } from './page-items'

interface PaginationProps {
  page: number
  pageCount: number
  onPageChange: (page: number) => void
  className?: string
}

const itemClasses =
  'inline-flex min-w-8 items-center justify-center rounded-[8px] border border-border bg-surface px-3 py-1.5 text-label text-fg outline-none hover:bg-subtle focus-visible:shadow-focus disabled:pointer-events-none disabled:opacity-45'

/**
 * Figma (History, Reports): page buttons padding 6/12, radius 8. Active: brand/primary + white.
 * Others: white with border. السابق / التالي at the ends.
 */
export function Pagination({ page, pageCount, onPageChange, className }: PaginationProps) {
  const { locale } = useLocale()
  const t = locale === 'ar' ? { prev: 'السابق', next: 'التالي', nav: 'ترقيم الصفحات' } : { prev: 'Previous', next: 'Next', nav: 'Pagination' }

  return (
    <nav aria-label={t.nav} className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <button type="button" className={itemClasses} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        {t.prev}
      </button>
      {pageItems(page, pageCount).map((item, index) =>
        item === 'ellipsis' ? (
          <span key={`e${index}`} className={cn(itemClasses, 'pointer-events-none')} aria-hidden>
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            aria-current={item === page ? 'page' : undefined}
            className={cn(itemClasses, item === page && 'border-primary bg-primary text-on-dark hover:bg-primary')}
            onClick={() => onPageChange(item)}
          >
            {item.toLocaleString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US')}
          </button>
        ),
      )}
      <button type="button" className={itemClasses} disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>
        {t.next}
      </button>
    </nav>
  )
}
