import type { ReactNode } from 'react'

/** Figma Settings row: label (Body/Strong) + hint (Caption) at the start, control at the end, divider between rows. */
export function SettingRow({ id, label, hint, children }: { id: string; label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-4 last:border-b-0 last:pb-0">
      <div className="min-w-0 flex-1 basis-60">
        <label htmlFor={id} id={`${id}-label`} className="text-body-strong text-fg">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="text-caption text-fg-secondary">
            {hint}
          </p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}
