# Solar AI — API contract for the backend

> **للزميل في الباك إند:** هذا الملف يصف كل ما تحتاجه الواجهة من الخادم. الواجهة تعمل الآن ببيانات وهمية
> (`VITE_API_MODE=mock`). عند جاهزية الخادم: نفّذ المسارات أدناه بنفس أسماء الحقول (snake_case)، ثم شغّل
> الواجهة بـ `VITE_API_MODE=http`. لا حاجة لتعديل أي صفحة.

The frontend talks to the backend only through `src/services/api/types.ts` (`SolarApi`). Two implementations exist:

| File | Used when | What it does |
|---|---|---|
| `src/services/mock/mock-client.ts` | `VITE_API_MODE=mock` (default) | In-browser data, simulated latency and processing |
| `src/services/api/http-client.ts` | `VITE_API_MODE=http` | Real HTTP calls to the FastAPI backend |

The exact JSON types are in **`src/types/api.ts`** (the source of truth for this document). Field names are snake_case.

## 1. Connecting the frontend

```bash
cp .env.example .env.local
# .env.local
VITE_API_MODE=http
VITE_API_BASE_URL=/api/v1                # or https://api.example.com/api/v1
VITE_DEV_PROXY_TARGET=http://localhost:8000   # npm run dev forwards /api to this host
```

- With the dev proxy, the browser calls the same origin, so no CORS is needed in development.
  If the frontend is served from another origin in production, allow it in FastAPI `CORSMiddleware`.
- Auth: every request sends `Authorization: Bearer <access_token>` (the token from `POST /auth/login`).
- A **401** response signs the user out and returns them to the login screen.
- Errors: FastAPI style `{"detail": "message", "code": "OPTIONAL_CODE"}`. The UI shows `detail`; some screens react to `code` (below).

## 2. Endpoints

All paths are relative to `VITE_API_BASE_URL` (default `/api/v1`).

### Auth (Supabase Auth or your own; the UI only needs these calls)

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/auth/login` | `{email, password, remember}` | `Session` = `{access_token, user: UserProfile}` |
| POST | `/auth/magic-link` | `{email}` | 204 |
| POST | `/auth/password/forgot` | `{email}` | 204 (send an email with a link to `/reset-password?token=…`) |
| POST | `/auth/password/reset` | `{token, password}` | 204. Error code `TOKEN_EXPIRED` for a bad token |
| POST | `/auth/logout` | — | 204 |

Password rules checked in the UI before sending: at least 8 characters, an uppercase and a lowercase letter, a digit or symbol.

### Lookups

| GET | `/lookups` | → `{sites: string[], panel_types: string[]}` (site and panel-type pickers and filters) |
|---|---|---|

### Dashboard

| GET | `/dashboard/statistics?period_days=7\|30\|90` | → `DashboardStatistics` |
|---|---|---|

`DashboardStatistics`: `total_inspections {value, delta_pct}`, `healthy_ratio {value 0–1, delta_pct}`,
`defects_found {value, delta_pct, class_count}`, `pending_review {value, delta}`,
`defect_distribution [{class, count}]`, `daily [{date: "YYYY-MM-DD", healthy, defective}]` (14 days),
`review_queue [ReviewQueueItem]` (3 items shown), `recent [InspectionSummary]` (5 newest).

### Inspections

| Method | Path | Notes |
|---|---|---|
| GET | `/inspections` | Query: `page`, `page_size` (UI uses 9), `status` = `needs_review\|processing\|completed\|failed` (omitted = all), `site`, `defect_class`, `month` (YYYY-MM), `q` (searches ID, panel, site), `sort` = `inspected_at:desc\|inspected_at:asc`. → `{items: InspectionSummary[], total, page, page_size, counts: {all, needs_review, processing, completed, failed}}`. **`counts` ignore `status`** but respect the other filters (they label the tabs). |
| GET | `/inspections/export.csv` | Same filters, returns a CSV file |
| POST | `/inspections` | **multipart/form-data**: `image` (file), `panel_id`, `site`, `panel_type`, `inspected_on` (YYYY-MM-DD), `start_analysis` (`true` = queue for analysis, `false` = save as draft). → `InspectionDetail` (state `queued` or `draft`). The UI shows upload progress. |
| GET | `/inspections/{id}` | → `InspectionDetail`. **The UI polls this every 1.5 s while `state` is `queued` or `processing`.** |
| GET | `/inspections/{id}/results` | → `InspectionResults`. Only for `state = completed`; otherwise 409 `NOT_READY`. |
| POST | `/inspections/{id}/retry` | Re-queue a failed (or draft) inspection → `InspectionDetail` |
| POST | `/inspections/{id}/cancel` | Stop processing; the UI expects the inspection to become `draft` → 204 |
| DELETE | `/inspections/{id}` | Delete inspection, image and results → 204 |
| PATCH | `/inspections/{id}/anomalies/{region_id}` | `{decision: "pending"\|"confirmed"\|"not_defect"\|"manual", manual_class?: YoloClass}` → `AnomalyRegion` |
| PUT | `/inspections/{id}/notes` | `{technician_notes}` → 204 |
| POST | `/inspections/{id}/approve` | → `{report_id}`. Return **409 `REVIEW_INCOMPLETE`** while any anomaly region is still `pending`. |

Processing lifecycle (`InspectionDetail.state`): `draft` → `queued` → `processing` → `completed` | `failed`.

- While processing, send `progress: {percent 0–100, step}` with `step` = `upload | detection | anomaly | results`.
- On failure, send `error: {code, message, step}`, e.g. `{"code": "ANALYSIS_TIMEOUT", "message": "…", "step": "anomaly"}`.
- `needs_review = true` when anomaly regions or low-confidence detections wait for a person.
- `report_id` is set once results exist (the report starts as a draft and becomes issued after approval).
- `models: {detector: {name, version}, anomaly: {name, version}}` is shown on the processing screen.

### Reports

| Method | Path | Notes |
|---|---|---|
| GET | `/reports` | Query: `page`, `page_size`, `state` = `issued\|draft`, `language` = `ar\|en\|bilingual`, `site`, `month`, `q`. → `{items: ReportSummary[], total, page, page_size, counts: {all, issued, draft}}` |
| GET | `/reports/export.csv` | Same filters, CSV |
| GET | `/reports/{id}` | → `Report` = `ReportSummary` + `inspection` + `results` + `supervisor` |
| GET | `/reports/{id}/pdf?language=ar\|en\|bilingual&sections=summary,annotated_image,…` | → `application/pdf`. The PDF should match the on-screen A4 preview (Figma screen 06). Until this exists the UI falls back to the browser print dialog when it gets **501**. |
| POST | `/reports/{id}/email` | `{to, language}` → 204 |

Section keys: `summary, annotated_image, anomaly_map, defects_table, recommendations, technician_notes, raw_json`.

### Profile, preferences, notifications

| Method | Path | Body / response |
|---|---|---|
| GET | `/me` | → `UserProfile` (`id, full_name, email, job_title, default_site, initials, avatar_url`) |
| PATCH | `/me` | `{full_name, email, job_title, default_site}` → `UserProfile` |
| POST | `/me/avatar` | multipart `avatar` (JPG/PNG ≤ 2 MB) → `UserProfile` |
| GET | `/me/preferences` | → `UserPreferences` |
| PUT | `/me/preferences` | full `UserPreferences` → `UserPreferences` |
| GET | `/notifications` | → `Notification[]` (`kind` = `analysis_complete\|review_needed\|analysis_failed`, `inspection_id`, `created_at`, `read`) |
| POST | `/notifications/read` | mark all as read → 204 |

`UserPreferences`: `confidence_threshold` (0.05–0.95), `default_report_language`, `show_heatmap_by_default`,
`interface_language`, `date_format` (`long|short`), `time_zone` (IANA, e.g. `Asia/Riyadh`), `notifications {analysis_complete, review_needed, analysis_failed, weekly_summary}`.

## 3. Model output rules (important)

1. **Bounding boxes are normalized to the original image**: `bbox = {x, y, width, height}`, each 0–1, origin top-left,
   relative to `image.width × image.height` (the original pixel size, also sent in `ImageInfo`).
   Convert YOLO output with `x = (cx − w/2) / W`, `y = (cy − h/2) / H`, `width = w / W`, `height = h / H`.
2. **YOLO confidence** (`Detection.confidence`, 0–1) is shown as a percentage and filtered by the confidence threshold.
3. **Anomaly score** (`AnomalyRegion.score`, `anomaly.map.values`) is the **raw, uncalibrated** EfficientAD/PatchCore score
   scaled to 0–1. The UI shows it as a number ("0.81"), **never as a probability or percentage**. Keep it separate from
   YOLO confidence and from `severity`.
4. **Heatmap**: `anomaly.map = {width, height, values}` is a coarse grid (the mock uses 64 × 40) covering the whole image,
   row-major, values 0–1. The UI smooths and colours it; values ≤ 0.2 are drawn transparent.
5. `severity` (`high|medium|low`) and `area_ratio` (share of panel area, 0–1) come from the backend's rules.
6. `health.index` (0–100), `estimated_loss_pct` and `recommended_action` are **estimates**; the UI labels them so.
7. `YoloClass` = `dust | bird | leaves | crack | surface`. `anomaly` is used only for anomaly regions.
   If your model has fewer classes, just never send the missing ones; the UI keeps the legend.
8. `image.url` must be loadable by the browser (signed Supabase Storage URL or a public URL). Same for `thumbnail_url`.

## 4. Example `InspectionResults`

```json
{
  "inspection_id": "INS-2026-0148",
  "image": { "url": "https://…/IMG_20261216_0912.jpg", "width": 3960, "height": 2420, "filename": "IMG_20261216_0912.jpg", "size_bytes": 4404019 },
  "models": { "detector": { "name": "YOLOv8", "version": "v1.3" }, "anomaly": { "name": "EfficientAD", "version": "v0.9" } },
  "processing_time_ms": 2400,
  "confidence_threshold": 0.5,
  "detections": [
    { "id": "det_1", "class": "dust", "confidence": 0.94, "bbox": { "x": 0.632, "y": 0.582, "width": 0.304, "height": 0.314 }, "area_ratio": 0.186, "severity": "medium" }
  ],
  "anomaly": {
    "map": { "width": 64, "height": 40, "values": [0.02, 0.03, "… 2560 numbers …"] },
    "regions": [
      { "id": "anm_1", "bbox": { "x": 0.763, "y": 0.117, "width": 0.179, "height": 0.227 }, "score": 0.81, "label": "المنطقة 1", "description": "…", "decision": "pending", "manual_class": null }
    ]
  },
  "health": { "index": 72, "estimated_loss_pct": 7.5, "recommended_action": "تنظيف + فحص التشقق" },
  "recommendations": [ { "id": "rec_1", "tone": "warning", "title": "تنظيف اللوح خلال 48 ساعة", "detail": "…" } ],
  "technician_notes": "",
  "approved": false
}
```

## 5. What the mock simulates (to reproduce in the backend)

- New inspection: `queued` for ~1.5 s, then `processing` with steps and percent, then `completed`.
- A file whose name contains `fail` ends in `failed` with `ANALYSIS_TIMEOUT` (to demo the error screen).
- Approving with pending regions returns 409 `REVIEW_INCOMPLETE`.
- `GET /reports/{id}/pdf` returns 501 (no PDF renderer in the browser).
