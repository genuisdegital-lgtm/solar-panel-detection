import { RotateCw } from 'lucide-react'
import { isRouteErrorResponse, useRouteError } from 'react-router'
import { Button } from '@/components/ui/button'
import { StateMessage } from '@/components/ui/state-message'
import { defineMessages, useMessages } from '@/lib/i18n'

const messages = defineMessages({
  ar: { title: 'تعذّر تحميل الصفحة', reload: 'إعادة تحميل الصفحة' },
  en: { title: 'Something went wrong', reload: 'Reload page' },
})

/** Render or chunk-loading errors in a route, shown with the Figma "State Message / Error". */
export function RouteError() {
  const error = useRouteError()
  const t = useMessages(messages)
  const detail = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : String(error)

  return (
    <div className="grid min-h-[60dvh] place-items-center p-8">
      <StateMessage
        type="error"
        title={t.title}
        description={detail}
        action={
          <Button variant="secondary" icon={<RotateCw />} onClick={() => window.location.reload()}>
            {t.reload}
          </Button>
        }
      />
    </div>
  )
}
