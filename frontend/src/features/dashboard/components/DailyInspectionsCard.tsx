import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardHeader } from '@/components/ui/card'
import { useLocale, useMessages } from '@/lib/i18n'
import { formatShortDate } from '@/lib/format'
import { dashboardMessages } from '../dashboard-messages'

const axisTick = { fontSize: 11, fill: 'var(--text-muted)', fontFamily: 'inherit' }

/**
 * Figma: "الفحوصات اليومية" grouped bars (healthy = brand/primary, with defects = brand/accent), 18 px bars,
 * top radius 4, y axis 0–100 step 25 on the inline-start side, dates run left to right in both languages.
 */
export function DailyInspectionsCard({ data }: { data: { date: string; healthy: number; defective: number }[] }) {
  const t = useMessages(dashboardMessages)
  const { locale, dir } = useLocale()
  const max = Math.max(100, ...data.map((d) => Math.max(d.healthy, d.defective)))
  const top = Math.ceil(max / 25) * 25

  return (
    <Card className="flex min-w-0 flex-col gap-4">
      <CardHeader
        title={t.daily.title}
        subtitle={t.daily.subtitle}
        action={
          <ul className="flex items-center gap-4 text-caption text-fg-secondary">
            <li className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-primary" aria-hidden />
              {t.daily.healthy}
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-accent" aria-hidden />
              {t.daily.defective}
            </li>
          </ul>
        }
      />
      <div className="min-h-[260px] flex-1" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={4} barCategoryGap="25%" margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-default)" />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => formatShortDate(d, locale)}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              interval={1}
            />
            <YAxis
              orientation={dir === 'rtl' ? 'right' : 'left'}
              domain={[0, top]}
              ticks={Array.from({ length: top / 25 + 1 }, (_, i) => i * 25)}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={32}
            />
            <Tooltip
              cursor={{ fill: 'var(--bg-subtle)' }}
              labelFormatter={(d) => formatShortDate(String(d), locale)}
              formatter={(value, name) => [value, name === 'healthy' ? t.daily.healthy : t.daily.defective]}
              contentStyle={{ borderRadius: 10, border: '1px solid var(--border-default)', fontFamily: 'inherit', fontSize: 12, direction: dir }}
            />
            <Bar dataKey="healthy" fill="var(--brand-primary)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
            <Bar dataKey="defective" fill="var(--brand-accent)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
