import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import { Card, CardHeader } from '@/components/ui/card'
import { DefectSwatch } from '@/design-system/components'
import { cssVar, type DefectClass } from '@/design-system/tokens'
import { defectLabels } from '@/design-system/tokens/domain'
import { useLocale, useMessages } from '@/lib/i18n'
import { formatNumber } from '@/lib/format'
import { dashboardMessages } from '../dashboard-messages'

/** Figma: "توزيع العيوب حسب النوع" donut, total in the centre, legend with percentages. */
export function DefectDistributionCard({ data }: { data: { class: DefectClass; count: number }[] }) {
  const t = useMessages(dashboardMessages)
  const { locale } = useLocale()
  const total = data.reduce((sum, d) => sum + d.count, 0)

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader title={t.distribution.title} subtitle={t.distribution.subtitle(formatNumber(total))} />
      <div className="relative mx-auto size-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="count" nameKey="class" innerRadius={62} outerRadius={96} startAngle={90} endAngle={-270} stroke="var(--bg-surface)" strokeWidth={2} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.class} fill={cssVar(`defect-${d.class}`)} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-data text-fg">{formatNumber(total)}</span>
          <span className="text-caption text-fg-secondary">{t.distribution.unit}</span>
        </div>
      </div>
      <ul className="flex flex-col gap-2.5">
        {data.map((d) => (
          <li key={d.class} className="flex items-center justify-between gap-2 text-body">
            <span className="flex items-center gap-2 text-fg">
              <DefectSwatch type={d.class} />
              {defectLabels[d.class].full[locale]}
            </span>
            <span className="text-fg-secondary tabular-nums">{total ? Math.round((d.count / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
