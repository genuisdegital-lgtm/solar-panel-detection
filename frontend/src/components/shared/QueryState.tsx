import { RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { StateMessage } from '@/components/ui/state-message'
import { useLocale } from '@/lib/i18n'
import { ApiError } from '@/services/api'

/** Standard error card for a failed query, with a retry button (Figma State Message / Error). */
export function QueryError({ error, onRetry, title, notFound }: { error: unknown; onRetry?: () => void; title?: ReactNode; notFound?: ReactNode }) {
  const { locale } = useLocale()
  const is404 = error instanceof ApiError && error.status === 404
  if (is404 && notFound) return <>{notFound}</>
  return (
    <Card>
      <StateMessage
        type="error"
        title={title ?? (locale === 'ar' ? 'تعذّر تحميل البيانات' : 'Could not load data')}
        description={error instanceof Error ? error.message : undefined}
        action={
          onRetry && (
            <Button variant="secondary" icon={<RotateCw />} onClick={onRetry}>
              {locale === 'ar' ? 'إعادة المحاولة' : 'Try again'}
            </Button>
          )
        }
      />
    </Card>
  )
}
