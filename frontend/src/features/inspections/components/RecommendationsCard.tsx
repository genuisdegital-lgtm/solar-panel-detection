import { AlertTriangle, Info, XCircle } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/card'
import { useMessages } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { Recommendation } from '@/types/api'
import { inspectionMessages } from '../inspection-messages'

const toneIcon = {
  warning: { Icon: AlertTriangle, cls: 'text-warning' },
  danger: { Icon: XCircle, cls: 'text-danger' },
  info: { Icon: Info, cls: 'text-primary' },
} as const

/** Figma: "التوصيات المقترحة". Items on bg/subtle, radius 10, icon in the status colour, title + caption. */
export function RecommendationsCard({ recommendations, children }: { recommendations: Recommendation[]; children?: React.ReactNode }) {
  const t = useMessages(inspectionMessages)
  return (
    <Card className="flex flex-col gap-4">
      <CardHeader title={t.recommendations.title} />
      <ul className="flex flex-col gap-3">
        {recommendations.map((item) => {
          const { Icon, cls } = toneIcon[item.tone]
          return (
            <li key={item.id} className="flex items-start gap-3 rounded-md bg-subtle p-4">
              <Icon className={cn('mt-0.5 size-5 shrink-0', cls)} aria-hidden />
              <div>
                <p className="text-body-strong text-fg">{item.title}</p>
                <p className="text-caption text-fg-secondary">{item.detail}</p>
              </div>
            </li>
          )
        })}
      </ul>
      {children}
    </Card>
  )
}
