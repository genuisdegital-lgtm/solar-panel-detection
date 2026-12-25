import { Link } from 'react-router'
import { paths } from '@/app/routes'
import { Button } from '@/components/ui/button'
import { StateMessage } from '@/components/ui/state-message'
import { PageContainer } from '@/components/layout/PageContainer'
import { defineMessages, useMessages } from '@/lib/i18n'

const messages = defineMessages({
  ar: { title: 'الصفحة غير موجودة', description: 'الرابط الذي فتحته غير صحيح أو تم حذف الصفحة.', back: 'العودة إلى لوحة التحكم' },
  en: { title: 'Page not found', description: 'The link is wrong or the page was removed.', back: 'Back to dashboard' },
})

export default function NotFoundPage() {
  const t = useMessages(messages)
  return (
    <PageContainer>
      <StateMessage
        type="no-results"
        title={t.title}
        description={t.description}
        action={
          <Button asChild variant="secondary">
            <Link to={paths.dashboard}>{t.back}</Link>
          </Button>
        }
      />
    </PageContainer>
  )
}
