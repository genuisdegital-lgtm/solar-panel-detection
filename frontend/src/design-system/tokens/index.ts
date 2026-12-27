/**
 * Typed access to the Figma tokens defined in tokens.css.
 * Values live only in CSS; TypeScript refers to them by variable name so there is one source of truth.
 * SVG and Recharts can take `cssVar(...)` directly; Canvas needs `readToken(...)` to get the resolved color.
 */
export const defectClasses = ['dust', 'bird', 'leaves', 'crack', 'surface', 'cover', 'anomaly'] as const
export type DefectClass = (typeof defectClasses)[number]

export type ColorToken =
  | 'bg-canvas'
  | 'bg-surface'
  | 'bg-subtle'
  | 'bg-sidebar'
  | 'bg-sidebar-active'
  | 'border-default'
  | 'border-strong'
  | 'text-primary'
  | 'text-secondary'
  | 'text-muted'
  | 'text-on-dark'
  | 'text-on-dark-muted'
  | 'brand-primary'
  | 'brand-primary-hover'
  | 'brand-primary-soft'
  | 'brand-accent'
  | 'brand-accent-soft'
  | `status-${'success' | 'warning' | 'danger' | 'info'}`
  | `status-${'success' | 'warning' | 'danger' | 'info'}-soft`
  | `defect-${DefectClass}`
  | `panel-${'cell' | 'frame' | 'line'}`
  | `heat-${'high' | 'mid' | 'low'}`

/** `var(--token)` string for use in style props, SVG attributes and Recharts. */
export function cssVar(token: ColorToken): string {
  return `var(--${token})`
}

/** Resolved token value (e.g. "#d97706") for Canvas drawing. Call after the stylesheet has loaded. */
export function readToken(token: ColorToken, element: Element = document.documentElement): string {
  return getComputedStyle(element).getPropertyValue(`--${token}`).trim()
}
