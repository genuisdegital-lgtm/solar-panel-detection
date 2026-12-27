# YOLO model-load smoke test

This is a manual, non-production check. It downloads the registered detector
weights from the private Supabase Storage bucket, verifies the SHA-256 through
`YoloEngine`, loads the model, and confirms the six class names against both
the expected contract and the database registry.

## Requirements

- Python 3.12
- Access to the Solar Panel Supabase project
- The Supabase URL and service-role key supplied as environment variables
- Enough local memory/disk for PyTorch and Ultralytics

## Run from the repository root

### PowerShell

```powershell
cd backend
python -m pip install -r requirements-worker.txt
$env:SUPABASE_URL = "https://YOUR_PROJECT.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "YOUR_SERVICE_ROLE_KEY"
$env:MODEL_CACHE_DIR = "$env:TEMP\solar-model-cache"
python scripts/smoke_test_yolo.py
```

### Linux / Codespaces

```bash
cd backend
python -m pip install -r requirements-worker.txt
export SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
export MODEL_CACHE_DIR="/tmp/solar-model-cache"
python scripts/smoke_test_yolo.py
```

Never commit the service-role key or put it in a tracked `.env` file. Prefer
Codespaces secrets or a local untracked environment file.

A successful run prints `YOLO_SMOKE_TEST_OK` with the model version and class
count. It does not run image inference and does not change `AI_ENGINE`,
Render, the database, or production data.
