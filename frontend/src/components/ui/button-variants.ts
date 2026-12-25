import { cva } from 'class-variance-authority'

/**
 * Figma: Button (4:33). Variant = Primary | Secondary | Ghost | Danger | Accent,
 * State = Default | Hover | Disabled | Loading. Height 42 (Secondary 44 with its border), padding 10/18,
 * gap 8, radius/md, 18 px icon, Body/Strong 14. Icon sits at the start (right in RTL).
 */
export const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-body-strong',
    'transition-colors outline-none focus-visible:shadow-focus',
    'disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45',
    '[&_svg]:pointer-events-none [&_svg]:size-[18px] [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary: 'bg-primary text-on-dark hover:bg-primary-hover',
        secondary: 'border border-border-strong bg-surface text-fg hover:bg-subtle',
        ghost: 'text-primary hover:bg-primary-soft',
        danger: 'bg-danger text-on-dark hover:bg-danger/88',
        accent: 'bg-accent text-fg hover:bg-accent/88',
      },
      size: {
        /** 42 px (44 for Secondary): padding 10/18 */
        md: 'px-[18px] py-2.5',
        /** 48 px full-width form button on the login screens: padding 13 */
        lg: 'px-[18px] py-[13px]',
        /** compact buttons, e.g. the anomaly decision row: padding 7/8 */
        sm: 'px-2 py-[7px]',
        /** square icon-only button */
        icon: 'size-10 p-0',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)
