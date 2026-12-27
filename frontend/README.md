# Solar AI Inspection — Frontend

React frontend for the Solar AI Inspection System. **Figma is the visual source of truth**
(file `TNHr554ugSsIXRMuksq8Af`). Frontend only: no AI analysis runs in this app.
It uses the real backend by default and switches to a built-in mock API with one setting.

**Backend developer: start with [`API_CONTRACT.md`](./API_CONTRACT.md).**

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # strict TypeScript
npm run lint       # oxlint
npm run build      # type-check + production build to dist/
```

Requires Node 20.19 or newer.

### Mock or real backend

Settings live in `frontend/.env.local` (never committed). Restart `npm run dev` after changing it.

| `.env.local` | Result |
|---|---|
| `VITE_API_MODE=mock` | In-browser sample data. Any valid email format and any password signs in. |
| Copy of `.env.example` | Real API on the team's Render server, through the Vite proxy. |
| Copy of `.env.example` with `VITE_DEV_PROXY_TARGET=http://localhost:8000` | Real API running on your PC. |

Without a `.env.local`, the app uses the real API at `/api/v1`, proxied to `http://localhost:8000`.

In mock mode a blue notice on the results page says the data is sample data. Upload a file whose name
contains `fail` to see the failed-analysis screen.

## Screens

| Route | Figma | Notes |
|---|---|---|
| `/login`, `/forgot-password`, `/reset-password?token=` | 01, 07, 07b, 08 | Only for signed-out users |
| `/dashboard` | 02 | KPIs, review queue, charts, latest inspections |
| `/inspections` | 05 | Tabs, filters, search, sort, pagination (all kept in the URL) |
| `/inspections/new` | 03 | Metadata form, drag-and-drop or camera upload, local image checks |
| `/inspections/:id` | 04, 11, 12 | Results with DetectionViewer, or processing / failed / draft state |
| `/reports` | 10 | Report list |
| `/reports/:id` | 06 | A4 preview, sections, language, PDF / print / email |
| `/settings` | 09 | Profile, preferences, language & region, notifications |

## DetectionViewer

`src/features/detection/`: image → anomaly heatmap (Canvas) → bounding boxes (SVG, normalized 0–1 coordinates)
→ tags (HTML). View modes, layer switches, confidence threshold, selection synced with the side lists, zoom
(buttons, Ctrl + wheel, + / − / 0 keys) and pan (drag or arrow keys). Anomaly scores are shown as raw scores,
never as percentages.

## Stack

Vite · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui (Radix) · Lucide · React Router ·
TanStack Query · React Hook Form · Zod · Recharts · SVG / Canvas.

## Structure

```
src/
  app/              App, providers, router (lazy routes), route paths
  components/       ui/ (shadcn-based primitives), layout/ (shell), shared/
  design-system/    tokens/ (Figma tokens: tokens.css + typed helpers), components/
  features/         auth, dashboard, inspections, image-upload, detection, anomalies, reports, settings
  services/         api/ (SolarApi contract, http client), mock/ (mock client + data), queries/ (TanStack Query hooks)
  hooks/ types/ lib/ assets/
  styles/globals.css   Tailwind entry: Figma tokens → Tailwind theme, Cairo font
```

## Design tokens

- Colors are Figma variables, in `src/design-system/tokens/tokens.css` with Figma names
  (`bg/canvas` → `--bg-canvas`).
- Tailwind utilities: `bg-canvas`, `bg-surface`, `bg-sidebar`, `text-fg`, `text-fg-secondary`,
  `text-fg-muted`, `bg-primary`, `bg-accent` (amber), `text-success`, `bg-defect-crack`, and so on.
- Text styles use the Figma names: `text-display`, `text-h1`, `text-h2`, `text-h3`, `text-body-lg`, `text-body`,
  `text-body-strong`, `text-caption`, `text-label`, `text-overline`, `text-data`. Each one sets size, line height and weight.
- Radius: `rounded-sm` 6, `rounded-md` 10, `rounded-lg` 14, `rounded-full`. Shadows: `shadow-sm`
  (Shadow/sm), `shadow-md` (Shadow/md), `shadow-floating`, `shadow-focus`.
- In this project **`accent` means Figma's amber brand accent**, not shadcn's hover color.

## Design-system components (Phase 3)

- `src/components/ui/`: generic primitives styled to Figma: Button, Input, Textarea, FormField, Checkbox,
  Switch, Slider, Select, Card, CountPill, Tabs, SegmentedControl, Table (+ SortableHead), Pagination, Progress,
  Skeleton, StateMessage, Dialog, DropdownMenu, Tooltip, Toast (`toast()` + `<Toaster />`).
- `src/design-system/components/`: Solar AI parts: StatusBadge, DefectTag, DefectSwatch, StatCard, NavItem.
- Each file names its Figma component and node ID in a comment.
- Preview: run `npm run dev` and open `/design-system`. This route exists only in development builds.

## Language and direction

Arabic (RTL) is the default; English (LTR) is supported. `LocaleProvider` sets `lang` and `dir` on
`<html>` and remembers the choice. Use logical utilities (`ps-*`, `pe-*`, `ms-*`, `me-*`,
`start-*`, `end-*`, `text-start`) instead of left/right.
