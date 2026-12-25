import { Bell, CalendarDays, Clock, Globe, SlidersHorizontal, User } from 'lucide-react'
import { useState } from 'react'
import { PageContainer } from '@/components/layout/PageContainer'
import { QueryError } from '@/components/shared/QueryState'
import { Card, CardHeader } from '@/components/ui/card'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toast'
import { formatDate, formatScore } from '@/lib/format'
import { useLocale, useMessages } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { usePreferences, useProfile, useUpdatePreferences } from '@/services/queries'
import type { ReportLanguage, UserPreferences } from '@/types/api'
import { ProfileCard } from '../components/ProfileCard'
import { SettingRow } from '../components/SettingRow'
import { CatalogManager } from '../components/CatalogManager'
import { settingsMessages } from '../settings-messages'

const SECTIONS = [
  { id: 'profile', Icon: User },
  { id: 'preferences', Icon: SlidersHorizontal },
  { id: 'language', Icon: Globe },
  { id: 'notifications', Icon: Bell },
] as const
const ZONES = ['Asia/Riyadh', 'Asia/Dubai', 'Africa/Cairo', 'UTC']
const NOTIFICATION_KEYS = ['analysis_complete', 'review_needed', 'analysis_failed', 'weekly_summary'] as const
const SAMPLE_DATE = '2026-12-16T06:14:00Z'

/** Figma: Settings (09, 39:2619). Preferences save as soon as they change (no save button in Figma). */
export default function SettingsPage() {
  const t = useMessages(settingsMessages)
  const { locale, setLocale } = useLocale()
  const profile = useProfile()
  const preferences = usePreferences()
  const updatePrefs = useUpdatePreferences()
  const [active, setActive] = useState<(typeof SECTIONS)[number]['id']>('profile')
  const [threshold, setThreshold] = useState<number | null>(null)

  const save = (patch: Partial<UserPreferences>) => {
    if (!preferences.data) return
    updatePrefs.mutate(
      { ...preferences.data, ...patch },
      {
        onSuccess: () => toast('success', t.savedPrefs),
        onError: (error) => toast('error', t.saveFailed, error.message),
      },
    )
  }

  const prefs = preferences.data
  const languageOptions = (['ar', 'bilingual', 'en'] as ReportLanguage[]).map((value) => ({ value, label: t.languages[value] }))

  return (
    <PageContainer>
      <div>
        <h2 className="text-h1 text-fg">{t.title}</h2>
        <p className="text-body text-fg-secondary">{t.subtitle}</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <Card className="min-w-0 p-2 lg:sticky lg:top-[calc(var(--topbar-height)+24px)]">
          <nav aria-label={t.navLabel}>
            <ul className="flex gap-1 overflow-x-auto lg:flex-col">
              {SECTIONS.map(({ id, Icon }) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    onClick={() => setActive(id)}
                    aria-current={active === id ? 'true' : undefined}
                    className={cn(
                      'flex items-center gap-2.5 rounded-md px-3 py-2.5 text-body whitespace-nowrap outline-none focus-visible:shadow-focus [&_svg]:size-4',
                      active === id ? 'bg-primary-soft text-body-strong text-primary' : 'text-fg-secondary hover:bg-subtle hover:text-fg',
                    )}
                  >
                    <Icon aria-hidden />
                    {t.nav[id]}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </Card>

        <div className="flex min-w-0 flex-col gap-6">
          {profile.isError && <QueryError error={profile.error} onRetry={() => void profile.refetch()} title={t.loadError} />}
          {profile.data ? <ProfileCard profile={profile.data} /> : !profile.isError && <Skeleton className="h-[320px] rounded-lg" />}

          {preferences.isError && <QueryError error={preferences.error} onRetry={() => void preferences.refetch()} title={t.loadError} />}
          {!prefs && !preferences.isError && <Skeleton className="h-[600px] rounded-lg" />}
          {prefs && (
            <>
              <Card id="preferences" className="flex scroll-mt-24 flex-col gap-2">
                <CardHeader title={t.preferences.title} subtitle={t.preferences.subtitle} />
                <SettingRow id="pref-threshold" label={t.preferences.threshold} hint={t.preferences.thresholdHint}>
                  <div className="flex items-center gap-3">
                    <Slider
                      id="pref-threshold"
                      className="w-40"
                      min={0.05}
                      max={0.95}
                      step={0.05}
                      value={[threshold ?? prefs.confidence_threshold]}
                      onValueChange={([v]) => v !== undefined && setThreshold(Math.round(v * 100) / 100)}
                      onValueCommit={([v]) => {
                        if (v === undefined) return
                        save({ confidence_threshold: Math.round(v * 100) / 100 })
                        setThreshold(null)
                      }}
                      aria-labelledby="pref-threshold-label"
                    />
                    <span className="w-8 text-label text-fg tabular-nums">{formatScore(threshold ?? prefs.confidence_threshold)}</span>
                  </div>
                </SettingRow>
                <SettingRow id="pref-language" label={t.preferences.reportLanguage} hint={t.preferences.reportLanguageHint}>
                  <SegmentedControl
                    value={prefs.default_report_language}
                    onValueChange={(v) => save({ default_report_language: v })}
                    options={languageOptions}
                    aria-label={t.preferences.reportLanguage}
                  />
                </SettingRow>
                <SettingRow id="pref-heatmap" label={t.preferences.heatmap} hint={t.preferences.heatmapHint}>
                  <Switch
                    id="pref-heatmap"
                    checked={prefs.show_heatmap_by_default}
                    onCheckedChange={(v) => save({ show_heatmap_by_default: v })}
                    aria-describedby="pref-heatmap-hint"
                  />
                </SettingRow>
              </Card>

              <Card id="language" className="flex scroll-mt-24 flex-col gap-2">
                <CardHeader title={t.language.title} subtitle={t.language.subtitle} />
                <SettingRow id="lang-interface" label={t.language.interface} hint={t.language.interfaceHint}>
                  <SegmentedControl
                    value={locale}
                    onValueChange={(v) => {
                      setLocale(v)
                      save({ interface_language: v })
                    }}
                    options={[
                      { value: 'ar', label: 'العربية' },
                      { value: 'en', label: 'English' },
                    ]}
                    aria-label={t.language.interface}
                  />
                </SettingRow>
                <SettingRow id="lang-date" label={t.language.dateFormat} hint={t.language.dateFormatHint}>
                  <Select value={prefs.date_format} onValueChange={(v) => save({ date_format: v as UserPreferences['date_format'] })}>
                    <SelectTrigger id="lang-date" icon={<CalendarDays />} className="w-[200px]" aria-labelledby="lang-date-label">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="long">{formatDate(SAMPLE_DATE, locale, 'long')}</SelectItem>
                      <SelectItem value="short">{formatDate(SAMPLE_DATE, locale, 'short')}</SelectItem>
                    </SelectContent>
                  </Select>
                </SettingRow>
                <SettingRow id="lang-zone" label={t.language.timeZone} hint={t.language.timeZoneHint}>
                  <Select value={prefs.time_zone} onValueChange={(v) => save({ time_zone: v })}>
                    <SelectTrigger id="lang-zone" icon={<Clock />} className="w-[200px]" aria-labelledby="lang-zone-label">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ZONES.map((z) => (
                        <SelectItem key={z} value={z}>
                          {t.language.zones[z]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </SettingRow>
              </Card>

              <Card id="notifications" className="flex scroll-mt-24 flex-col gap-2">
                <CardHeader title={t.notifications.title} subtitle={t.notifications.subtitle} />
                {NOTIFICATION_KEYS.map((key) => (
                  <SettingRow key={key} id={`notify-${key}`} label={t.notifications[key]} hint={t.notifications[`${key}Hint`]}>
                    <Switch
                      id={`notify-${key}`}
                      checked={prefs.notifications[key]}
                      onCheckedChange={(v) => save({ notifications: { ...prefs.notifications, [key]: v } })}
                      aria-describedby={`notify-${key}-hint`}
                    />
                  </SettingRow>
                ))}
              </Card>
              <CatalogManager />
            </>
          )}
        </div>
      </div>
    </PageContainer>
  )
}
