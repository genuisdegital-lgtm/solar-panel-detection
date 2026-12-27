# YOLO ↔ Backend API Readiness Audit — 2026-12-27

## Scope and safety

Read-only code audit on branch `integration/frontend-backend`. No application code, model weights, registry rows, quality thresholds, production environment variables, deployment, or pull-request state were changed. `AI_ENGINE=mock` remains the safe default; this audit does not authorize switching it to YOLO.

## Verified execution path

1. React's `http-client.ts` sends a multipart `POST /api/v1/inspections` request with image and inspection metadata.
2. `frontend_compat.py` accepts multipart, validates the image, stores it in Supabase Storage bucket `originals`, creates the inspection, and queues it when `start_analysis=true`.
3. `inspection_service.create` persists inspection/image metadata and calls `queue.enqueue_inspection`.
4. `queue.py` dispatches `process_inspection` through Celery/Redis. If Redis is unavailable, the inspection remains queued for the sweeper.
5. `worker/tasks.py` selects the engine once per worker process through `get_engine()`. `AI_ENGINE=mock` selects MockEngine; `AI_ENGINE=yolo` selects YoloEngine.
6. `processing_service.py` claims the job, downloads the original image from Storage, runs inference, validates the result, and persists it through the atomic `complete_inspection` SQL function.
7. The compatibility API reads persisted detections and maps bounding boxes to normalized coordinates for the React results viewer.

## Findings

### Resolved in branch: explicit YOLO-to-frontend class mapping

The previous class-contract blocker has been addressed on `integration/frontend-backend`. `backend/app/api/defect_mapping.py` now maps `bird_drop` to `bird`, preserves `dust`, `cover`, and `crack`, retains compatible legacy labels, and returns `None` for healthy classes (`clean`, `normal`) and unknown labels. The compatibility API only counts and emits detections whose model registry metadata explicitly marks them as defects; unsupported or healthy classes are not coerced to `crack`. The frontend defect token set now includes `cover` with Arabic/English labels.

Unit tests were added under the repository's configured pytest discovery path (`tests/test_defect_mapping.py`) to cover all six registered classes, legacy compatibility, and unknown labels. The earlier copy under `backend/tests/` was removed because `pytest.ini` only discovers `tests/`. The API module docstring was also corrected to describe the mapping behavior. Current CI runs for these latest commits are being checked; do not treat the mapping change as fully validated until the newest backend workflow completes successfully.

### Important: detector output and frontend coordinates are compatible

YOLO emits bounding boxes in original-image pixel coordinates. The worker validates/clamps them, and the compatibility endpoint converts them to normalized x/y/width/height using the original image dimensions. This is consistent with the frontend `BBox` type, which expects normalized coordinates.

### Notifications: database trigger path exists, but review semantics are limited

Migrations 010 and 012 create a status-change trigger for `analysis_complete`, `review_needed`, and `analysis_failed`, and respect the user's notification preferences. `review_needed` is currently selected only when pending rows exist in the `anomalies` table. The current YOLO engine returns `anomaly.score=null` and no anomaly regions, so ordinary YOLO detections alone will not create `review_needed`; they will result in `analysis_complete`. Confirm whether detections that need human review should also trigger `review_needed` before enabling the real engine.

### Operational condition: YOLO requires a separately configured worker

The API can enqueue jobs when `REDIS_URL` is configured, but actual inference requires a Celery worker running with `requirements-worker.txt`, access to Supabase Storage/DB, and matching `AI_ENGINE=yolo` configuration. A successful API deployment or queued inspection alone does not prove that a YOLO worker is running.

### Registry migration drift risk

`database/migrations/005_model_registry.sql` still contains the earlier weights SHA-256 value. The current registry/storage object was previously verified against SHA-256 `1ff0334343a2b8ef9f8c18a7ce795804dbde4b0c80cf89f4b55665d32667eb9f`. Re-applying migration 005 could restore the stale hash. Before any migration replay, reconcile the migration with the currently approved model artifact and registry value. This audit did not modify either.

## Readiness decision

**Not ready for YOLO activation yet.** The class-to-UI mapping blocker has been fixed in the integration branch, subject to latest CI confirmation. Review-trigger semantics, dedicated worker runtime, migration drift, and a non-production end-to-end test remain outstanding.

## Recommended next work

1. Confirm the new mapping tests and frontend build pass on the latest branch commit.
2. Add/confirm notification tests for review-worthy detections when no anomaly regions are persisted; product semantics must be agreed first.
3. Reconcile migration 005's SHA-256 with the approved artifact before any migration replay.
4. Prepare a non-production end-to-end test plan with a dedicated YOLO worker, without changing production configuration. Keep production on `mock` until explicitly approved.
