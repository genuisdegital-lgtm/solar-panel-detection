# Phase 5: PDF reports

One report per **completed** inspection (French, A4): identification, verdict
("N défauts détectés" / "Aucun défaut"), the photo with numbered boxes, table of
detections, counts per type, image quality, AI disclaimer.

## Flow
```
React  POST /inspections/{id}/report ──> DB: report pending ──> Redis ──> worker
worker: claim -> read data -> download original -> draw boxes -> build PDF
        -> upload to bucket `results` ({org}/{inspection}/report.pdf) -> status ready
React  GET  /inspections/{id}/report            (poll until status = ready)
React  GET  /inspections/{id}/report/download   -> {url, expires_in, filename}  -> open url
```

## Endpoints (all need `Authorization: Bearer <user token>`)
| Method | Route | Answer |
|---|---|---|
| POST | `/api/v1/inspections/{id}/report` | **202** report being generated, **200** already ready. Idempotent: asking twice returns the same report. After a failure, asking again retries. |
| GET | `/api/v1/inspections/{id}/report` | `{id, inspection_id, status, file_size_bytes, summary, error_code, error_message, created_at, completed_at}` |
| GET | `/api/v1/inspections/{id}/report/download` | `{url, expires_in: 600, filename}` (do not store the url; `Cache-Control: no-store`) |

`status`: `pending -> processing -> ready | failed`.
`summary`: `{detection_count, defect_count, by_class, model_version, generated_at}`.

Errors: 401 no/invalid token · 404 inspection not visible to you (technician: a colleague's, other organization) or no report yet · 409 inspection not completed, photo to retake (`needs_retake`), or report not ready for download · 502 storage down.
Who: managers = whole organization, technicians = their own inspections.

## Guarantees
- A job delivered twice generates one PDF (`claim_report`).
- Redis down at request time: the API still answers 202; the sweeper re-sends old `pending` reports.
- Worker crash: re-sent after 15 min; after 3 attempts -> `failed` (`WORKER_CRASHED`).
- `error_message` is always safe text. Details stay in the worker log.
- All user/database text is escaped before it enters the PDF (a name like `<img src=...>` is printed, never interpreted, never fetched).

## Known limits
- Built-in PDF fonts: Latin (Windows-1252) only. Organization/panel/operator names in Arabic or emoji print as `?`. (Fix later: bundle a TTF font + Arabic shaping.)
- The report shows `Fiabilité limitée (*)` for classes whose test mAP50 < 0.5 (bird_drop, dust, clean today), from `ai_models.metrics`.
- Anomaly maps are not in the report yet (no anomaly model).
- Only `results` bucket upload / signed download were validated with mocks, not against real Supabase Storage yet.
