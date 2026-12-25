"""Process ONE inspection (runs inside the Celery worker, but knows nothing about Celery).

    claim (queued -> processing)  ->  download original  ->  run AI engine
    -> validate result  ->  save everything in one transaction (completed)

Safe to call twice for the same inspection (the broker may deliver a job twice):
`claim` lets only one caller proceed, and saving results replaces older rows.
"""

import logging
import os
import shutil
import tempfile
from enum import Enum
from uuid import UUID

import httpx
from postgrest.exceptions import APIError
from storage3.exceptions import StorageApiError

from app.core.config import get_settings
from app.repositories import inspection_repo
from app.services import storage_service
from app.worker.engines.base import Engine, InferenceError
from app.worker.result import to_db_payload

logger = logging.getLogger(__name__)

_ALLOWED_EXT = {".jpg", ".jpeg", ".png"}
_GENERIC_ERROR = "The analysis failed. Please try again."


class Outcome(str, Enum):
    COMPLETED = "completed"
    SKIPPED = "skipped"  # nothing to do (already done, running elsewhere, exhausted)
    RETRY = "retry"  # back to 'queued': the task must be retried later
    FAILED = "failed"  # final


def _download_original(job: dict, workdir: str) -> str:
    ext = os.path.splitext(job["storage_path"])[1].lower()
    if ext not in _ALLOWED_EXT:  # also guarantees a safe local file name
        raise InferenceError("INVALID_IMAGE", "The file is not a supported image.")
    dest = os.path.join(workdir, f"original{ext}")
    settings = get_settings()
    try:
        storage_service.download_to_file(
            job["storage_bucket"], job["storage_path"], dest,
            max_bytes=settings.max_image_bytes, timeout=settings.download_timeout_seconds,
        )
    except FileNotFoundError:
        raise InferenceError("FILE_NOT_FOUND", "The uploaded image was not found.")
    except ValueError:
        raise InferenceError("INVALID_IMAGE", "The image is too large.")
    except (httpx.HTTPError, RuntimeError, StorageApiError) as exc:
        logger.error("Storage unavailable while downloading: %s", type(exc).__name__)
        raise InferenceError("STORAGE_UNAVAILABLE", "Image storage is temporarily unavailable.", retryable=True)
    return dest


def process(inspection_id: UUID, engine: Engine) -> Outcome:
    settings = get_settings()
    job = inspection_repo.claim(
        inspection_id,
        max_attempts=settings.max_attempts,
        stale_minutes=settings.processing_stale_minutes,
    )
    if job is None:
        logger.info("Inspection %s skipped (not claimable)", inspection_id)
        return Outcome.SKIPPED

    attempts = int(job["attempts"])
    workdir = tempfile.mkdtemp(prefix="inspection_")  # unique per job, removed in finally
    try:
        image_path = _download_original(job, workdir)
        raw = engine.run_inference(image_path)
        payload = to_db_payload(raw)
        if not inspection_repo.complete(inspection_id, payload):
            logger.warning("Inspection %s was no longer 'processing' when saving", inspection_id)
            return Outcome.SKIPPED
        logger.info("Inspection %s completed (attempt %s)", inspection_id, attempts)
        return Outcome.COMPLETED

    except InferenceError as exc:
        return _record_failure(inspection_id, exc.code, exc.message, exc.retryable, attempts)
    except APIError as exc:  # database trouble while saving: worth another try
        logger.error("Database error for inspection %s: %s", inspection_id, exc.code)
        return _record_failure(inspection_id, "DATABASE_ERROR", _GENERIC_ERROR, True, attempts)
    except Exception:
        # Unknown bug / engine crash. Log the details (server side only),
        # tell the user nothing technical.
        logger.exception("Unexpected error while processing inspection %s", inspection_id)
        return _record_failure(inspection_id, "INFERENCE_FAILED", _GENERIC_ERROR, True, attempts)
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


def _record_failure(inspection_id: UUID, code: str, message: str, retryable: bool, attempts: int) -> Outcome:
    requeue = retryable and attempts < get_settings().max_attempts
    try:
        inspection_repo.fail(inspection_id, code=code, message=message, requeue=requeue)
    except Exception:
        # Could not even record the failure: the sweeper closes it later
        # ('processing' is considered lost after processing_stale_minutes).
        logger.exception("Could not record the failure of inspection %s", inspection_id)
        return Outcome.RETRY if requeue else Outcome.FAILED
    logger.warning("Inspection %s %s (%s)", inspection_id, "will retry" if requeue else "failed", code)
    return Outcome.RETRY if requeue else Outcome.FAILED


def sweep() -> int:
    """Re-send jobs the broker may have lost. Returns how many were re-sent."""
    from app.services.queue import enqueue_inspection  # local import: avoids a cycle

    s = get_settings()
    closed = inspection_repo.fail_exhausted(
        stale_minutes=s.processing_stale_minutes, max_attempts=s.max_attempts)
    if closed:
        logger.warning("%s inspection(s) closed as failed (worker crashed every time)", closed)
    ids = inspection_repo.list_stale(
        grace_seconds=s.queued_grace_seconds,
        stale_minutes=s.processing_stale_minutes,
        max_attempts=s.max_attempts,
    )
    for i in ids:
        enqueue_inspection(UUID(i))
    return len(ids)
