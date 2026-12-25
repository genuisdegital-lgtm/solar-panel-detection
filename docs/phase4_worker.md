# Phase 4: AI worker (Celery + Redis)

```
React ──upload──> Storage(originals)
API  POST /inspections ──> DB: status=queued ──> Redis (Celery)
Worker: claim (processing) -> download original -> run_inference -> validate -> save (completed)
```

## Run (from backend/, venv active)
    # terminal 1: API
    uvicorn app.main:app --reload
    # terminal 2: worker
    Windows:  celery -A app.worker.celery_app worker --pool=solo -l info
    Linux:    celery -A app.worker.celery_app worker -l info --concurrency=1
    # terminal 3: sweeper (celery beat). On Windows, -B is NOT supported: run it separately.
    celery -A app.worker.celery_app beat -l info   (Linux can use -B on the worker instead)

## .env
    REDIS_URL=rediss://default:<password>@<host>.upstash.io:6379
    AI_ENGINE=mock        # then yolo, after: pip install -r requirements-worker.txt

## Guarantees
- A job delivered twice is processed once (SQL `claim_inspection`).
- Results are saved in ONE transaction (`complete_inspection`); a retry replaces old rows.
- Redis down when the API enqueues: the API still answers 201; the sweeper (every 120 s) re-sends old `queued` jobs.
- A worker that crashes: the job is re-sent after 15 min; after 3 attempts it becomes `failed` (`WORKER_CRASHED`).
- Failed quality gate = `completed` + `needs_retake` (not `failed`).
- `error_message` is always a safe, generic text. Details go to the worker log only.
- `best.pt` is a pickle: it is loaded only if its SHA-256 equals `ai_models.weights_sha256`, and its classes must equal `ai_model_classes`.

## Provisional (to agree with the AI engineer)
- Quality gate: blur (variance of Laplacian) < 50 -> IMAGE_TOO_BLURRY; shortest side < 640 px -> LOW_RESOLUTION. (`app/worker/engines/yolo.py`)
- Confidence threshold 0.25 (`YOLO_CONFIDENCE`).
- No anomaly model yet: `anomaly_score` stays null. Anomaly maps are not uploaded yet.
