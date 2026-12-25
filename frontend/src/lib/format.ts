import type { Locale } from './i18n'

/**
 * Formatting that matches the Figma copy: Western digits in both languages ("1,248", "16 ديسمبر 2026"),
 * Arabic month names in Arabic, times in the user's time zone.
 */
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
const AR_MONTHS_SHORT = ['ينا', 'فبر', 'مار', 'أبر', 'ماي', 'يون', 'يول', 'أغس', 'سبت', 'أكت', 'نوف', 'ديس']
let TIME_ZONE = 'Asia/Riyadh'
let DATE_STYLE: 'long' | 'short' = 'long'

/** Applies the user's date preferences (Settings → اللغة والمنطقة). Called by the app shell. */
export function setFormatSettings(settings: { timeZone: string; dateStyle: 'long' | 'short' }) {
  TIME_ZONE = settings.timeZone
  DATE_STYLE = settings.dateStyle
}

function parts(iso: string) {
  const date = new Date(iso)
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
  const map = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]))
  return {
    year: Number(map.year),
    month: Number(map.month) - 1,
    day: Number(map.day),
    hour: map.hour ?? '',
    minute: map.minute ?? '',
    pm: map.dayPeriod === 'PM',
  }
}

/** "16 ديسمبر 2026" / "16 December 2026" (or "16/12/2026" with the short date preference) */
export function formatDate(iso: string, locale: Locale, style: 'long' | 'short' = DATE_STYLE): string {
  const p = parts(iso)
  if (style === 'short') return `${String(p.day).padStart(2, '0')}/${String(p.month + 1).padStart(2, '0')}/${p.year}`
  if (locale === 'ar') return `${p.day} ${AR_MONTHS[p.month]} ${p.year}`
  return new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))
}

/** "16 ديسمبر 2026، 09:14 ص" / "16 December 2026, 9:14 AM" */
export function formatDateTime(iso: string, locale: Locale): string {
  const p = parts(iso)
  if (locale === 'ar') return `${formatDate(iso, locale)}، ${p.hour.padStart(2, '0')}:${p.minute} ${p.pm ? 'م' : 'ص'}`
  return `${formatDate(iso, locale)}, ${p.hour}:${p.minute} ${p.pm ? 'PM' : 'AM'}`
}

/** "3 ديس" / "3 Dec" (chart axes) */
export function formatShortDate(isoDate: string, locale: Locale): string {
  const [, m, d] = isoDate.split('-').map(Number)
  if (locale === 'ar') return `${d} ${AR_MONTHS_SHORT[(m ?? 1) - 1]}`
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${isoDate}T00:00:00Z`))
}

/** "ديسمبر 2026" for a YYYY-MM value */
export function formatMonth(yyyyMm: string, locale: Locale): string {
  const [y, m] = yyyyMm.split('-').map(Number)
  if (locale === 'ar') return `${AR_MONTHS[(m ?? 1) - 1]} ${y}`
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, 1)))
}

const numberFormat = new Intl.NumberFormat('en-US')

/** "1,248" in both languages */
export function formatNumber(value: number): string {
  return numberFormat.format(value)
}

/** 0.94 → "94%" (confidence and ratios; never use for anomaly scores) */
export function formatPercent(ratio: number, digits = 0): string {
  return `${(ratio * 100).toFixed(digits)}%`
}

/** Signed change: 12 → "+12%", -8 → "-8%" */
export function formatDelta(value: number, unit = '%'): string {
  return `${value > 0 ? '+' : ''}${value}${unit}`
}

/** Raw 0–1 score with two decimals: 0.81 → "0.81" (anomaly scores, thresholds) */
export function formatScore(value: number): string {
  return value.toFixed(2)
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`
  return `${Math.max(1, Math.round(bytes / 1024))}KB`
}
