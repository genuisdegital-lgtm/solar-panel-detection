# Solar AI Inspection System

A web platform that inspects photos of solar panels: it detects visible defects (dust, bird droppings,
cracks, covered areas), shows them on the image and produces inspection reports.

| Folder | Content |
|---|---|
| `frontend/` | React + TypeScript website (Arabic and English) |
| `backend/` | FastAPI API and Celery worker that runs the analysis |
| `database/migrations/` | Supabase / PostgreSQL schema, security rules and functions |
| `tests/` | Backend tests |
| `docs/` | API, AI contract, worker and report notes |
| `datasets/external/` | Small sample of public images for evaluation |
| `render.yaml` | Render deployment of the API and the worker |

By default the worker uses `AI_ENGINE=mock`, which returns fake results. See
[`docs/phase4_worker.md`](docs/phase4_worker.md) for the real YOLO model.

## Run on your PC

Install Git, Node.js 22 and, for the backend, Python 3.12. The commands below are for Windows Command Prompt.

### Website with sample data (no keys needed)

```bat
git clone https://github.com/genuisdegital-lgtm/solar-panel-detection.git
cd solar-panel-detection\frontend
npm ci
echo VITE_API_MODE=mock> .env.local
npm run dev
```

Open http://localhost:5173 and sign in with any valid email format and any password.
Other modes are in [`frontend/README.md`](frontend/README.md).

### Backend

From the repository root:

```bat
cd backend
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```

Fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `backend\.env` before the last command. Get them privately
from the project owner. API pages: http://localhost:8000/docs

Without `REDIS_URL` and a running worker, new inspections stay `queued`.

### Checks before a pull request

```bat
rem from the repository root, with the backend environment active
pytest -q

rem from frontend
npm run lint
npm run build
```

## Contribute

`main` is protected: every change needs a pull request approved by a teammate.

1. `git switch main`, then `git pull`
2. `git switch -c feature/short-name` (or `fix/`, `docs/`)
3. Commit, then `git push -u origin feature/short-name`
4. Open a pull request, ask for a review and wait for the checks
5. Merge, then delete the branch

Rules:

- Never commit `.env` files, passwords, keys or `.pt` model weights.
- Agree on changes to [`frontend/API_CONTRACT.md`](frontend/API_CONTRACT.md) before coding.
- For a database change, add a new numbered migration. Do not edit an old one.
