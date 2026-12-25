import { Cpu, Globe, Lock, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { DetectionCanvas, type OverlayBox } from '@/features/detection/components/DetectionCanvas'
import { useLocale, useMessages } from '@/lib/i18n'
import { authMessages } from '../auth-messages'

/** Static illustration from the Figma brand panel (bird, crack and dust boxes). Not an analysis result. */
const PREVIEW_IMAGE = { url: '/mock/panel-a14.svg', width: 720, height: 440, filename: 'panel-a14.svg' }
const PREVIEW_BOXES: OverlayBox[] = [
  { id: 'bird', type: 'bird', value: 0.91, bbox: { x: 0.204, y: 0.183, width: 0.084, height: 0.09 } },
  { id: 'crack', type: 'crack', value: 0.88, bbox: { x: 0.137, y: 0.571, width: 0.154, height: 0.221 } },
  { id: 'dust', type: 'dust', value: 0.94, bbox: { x: 0.632, y: 0.582, width: 0.304, height: 0.314 } },
]

/**
 * Figma: Login (01, 6:2) and the auth screens 07, 07b, 08. Form side (620 px, white) at the inline start;
 * brand panel (bg/sidebar, padding 56/64) on the other side. The brand panel is hidden below 1024 px.
 */
export function AuthSplitLayout({ children }: { children: ReactNode }) {
  const t = useMessages(authMessages)
  const { locale, setLocale } = useLocale()

  return (
    <div className="flex min-h-dvh bg-surface">
      <div className="flex w-full flex-col px-6 py-8 sm:px-12 lg:w-[620px] lg:shrink-0 lg:py-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-md bg-accent text-fg [&_svg]:size-[22px]" aria-hidden>
              <Sun />
            </span>
            <span className="text-h3 text-fg">Solar AI</span>
          </div>
          <button
            type="button"
            onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
            aria-label={t.switchLanguage}
            className="flex h-8 items-center gap-1.5 rounded-sm border border-border px-3 text-caption text-fg outline-none hover:bg-subtle focus-visible:shadow-focus [&_svg]:size-4"
          >
            <Globe aria-hidden />
            <span lang={locale === 'ar' ? 'en' : 'ar'}>{t.languageButton}</span>
          </button>
        </div>

        <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">{children}</main>

        <p className="flex items-center justify-center gap-1.5 text-caption text-fg-muted">
          <Lock className="size-3.5" aria-hidden />
          {t.footer}
        </p>
      </div>

      <aside className="hidden flex-1 flex-col justify-between gap-10 overflow-hidden bg-sidebar px-16 py-14 lg:flex" aria-label="Solar AI">
        <div className="flex flex-col gap-3">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-label text-accent" dir="ltr">
            <Cpu className="size-4" aria-hidden />
            {t.brand.models}
          </span>
          <h2 className="text-display text-on-dark">
            {t.brand.headline1}
            <br />
            {t.brand.headline2}
          </h2>
          <p className="max-w-[520px] text-body-lg text-on-dark-muted">{t.brand.description}</p>
        </div>

        <div className="w-full max-w-[560px] rounded-[12px] bg-panel-frame p-5 shadow-[0_24px_48px_-8px_rgb(0_0_0/0.35)]">
          <DetectionCanvas image={PREVIEW_IMAGE} boxes={PREVIEW_BOXES} showHeatmap={false} imageAlt={t.brand.previewAlt} className="rounded-[3px]" />
        </div>

        <dl className="flex gap-12">
          {t.brand.stats.map((stat) => (
            <div key={stat.label}>
              <dt className="sr-only">{stat.label}</dt>
              <dd className="text-h1 text-on-dark">{stat.value}</dd>
              <dd className="text-caption text-on-dark-muted">{stat.label}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  )
}

export function AuthHeading({ title, subtitle, back }: { title: ReactNode; subtitle: ReactNode; back?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      {back}
      <h1 className="text-h1 text-fg">{title}</h1>
      <p className="text-body text-fg-secondary">{subtitle}</p>
    </div>
  )
}
