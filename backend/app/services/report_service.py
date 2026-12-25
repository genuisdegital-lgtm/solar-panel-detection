"""Reports: request / status / download (API side) and generation (worker side).

Visibility is the same as for inspections: managers see the whole organization,
technicians only their own inspections; anything else is a 404.
"""

import logging
import os
import shutil
import tempfile
from datetime import datetime, timezone
from uuid import UUID

import httpx
from fastapi import HTTPException
from postgrest.exceptions import APIError
from storage3.exceptions import StorageApiError

from app.core.config import get_settings
from app.repositories import (
    image_repo, inspection_repo, model_repo, organization_repo, panel_repo, profile_repo, report_repo,
)
from app.reports.annotate import annotate_image
from app.reports.errors import ReportError
from app.reports.pdf import LOW_RELIABILITY_MAP50, build_pdf, summarize
from app.schemas.report import ReportDownload, ReportOut, ReportStatus
from app.schemas.user import CurrentUser
from app.services import inspection_service, queue, storage_service
from app.services.processing_service import Outcome

logger = logging.getLogger(__name__)
_GENERIC_ERROR = "The report could not be generated. Please try again."
REPORT_BUCKET = "results"


# =========================================================== API side ====
def _not_found(what: str = "Report not found") -> HTTPException:
    return HTTPException(status_code=404, detail=what)


def request(inspection_id: UUID, user: CurrentUser) -> ReportOut:
    """Ask for the report of an inspection (idempotent: asking twice gives the same report)."""
    row = inspection_service.get_visible(inspection_id, user)
    if row["status"] != "completed":
        raise HTTPException(status_code=409, detail="The inspection is not completed yet")
    if row.get("quality_passed") is not True:
        raise HTTPException(status_code=409, detail="No report for an image that must be retaken")

    try:
        res = report_repo.request(inspection_id, UUID(str(row["organization_id"])), user.id)
    except APIError as exc:
        if exc.code == "55000":
            raise HTTPException(status_code=409, detail="The inspection is not ready for a report")
        if exc.code == "P0002":
            raise _not_found("Inspection not found")
        raise
    if res["created"]:
        queue.enqueue_report(UUID(str(res["id"])))
    report = report_repo.get_by_inspection(inspection_id)
    return ReportOut.model_validate(report)


def get(inspection_id: UUID, user: CurrentUser) -> ReportOut:
    inspection_service.get_visible(inspection_id, user)
    report = report_repo.get_by_inspection(inspection_id)
    if report is None:
        raise _not_found()
    return ReportOut.model_validate(report)


def download_link(inspection_id: UUID, user: CurrentUser) -> ReportDownload:
    inspection_service.get_visible(inspection_id, user)
    report = report_repo.get_by_inspection(inspection_id)
    if report is None:
        raise _not_found()
    if report["status"] != ReportStatus.ready.value or not report.get("storage_path"):
        raise HTTPException(status_code=409, detail="The report is not ready yet")

    ttl = get_settings().signed_url_ttl_seconds
    filename = f"rapport-inspection-{str(inspection_id)[:8]}.pdf"
    try:
        url = storage_service.signed_download_url(report["storage_bucket"], report["storage_path"], ttl, filename)
    except Exception as exc:
        logger.error("Could not sign the report link: %s", type(exc).__name__)
        raise HTTPException(status_code=502, detail="Storage is temporarily unavailable")
    return ReportDownload(url=url, expires_in=ttl, filename=filename)


# ========================================================= worker side ====
def _collect(job: dict) -> dict:
    """Everything the PDF shows, read from the database."""
    inspection_id = UUID(str(job["inspection_id"]))
    org_id = UUID(str(job["organization_id"]))
    row = inspection_repo.get(inspection_id)
    if row is None:
        raise ReportError("INSPECTION_NOT_FOUND", "The inspection no longer exists.")

    classes: dict[int, dict] = {}
    metrics: dict = {}
    if row.get("detector_model_id"):
        model_id = UUID(str(row["detector_model_id"]))
        classes = {c["class_id"]: c for c in model_repo.list_classes(model_id)}
        metrics = model_repo.get_metrics(model_id)

    detections = []
    for d in inspection_repo.list_detections(inspection_id):
        known = classes.get(d["class_id"])
        detections.append({
            "index": d["detection_index"] + 1,  # 1-based for humans
            "class_id": d["class_id"],
            "class_name": d["class_name"],
            "label_fr": known["label_fr"] if known else None,
            "confidence": float(d["confidence"]),
            "bbox": [d["x1"], d["y1"], d["x2"], d["y2"]],
            "is_defect": known["is_defect"] if known else True,  # unknown = possible problem
        })

    per_class = metrics.get("per_class", {}) if isinstance(metrics, dict) else {}
    low = {name for name, m in per_class.items()
           if isinstance(m, dict) and m.get("map50") is not None and m["map50"] < LOW_RELIABILITY_MAP50}

    operator = profile_repo.get_full_name(UUID(str(row["created_by"]))) if row.get("created_by") else None
    panel = panel_repo.get_label(UUID(str(row["panel_id"])), org_id) if row.get("panel_id") else None
    return {
        "inspection_id": inspection_id,
        "organization_name": organization_repo.get_name(org_id) or "—",
        "panel_label": panel,
        "operator_name": operator,
        "model_version": row.get("detector_version"),
        "completed_at": row.get("completed_at"),
        "blur_score": float(row["blur_score"]) if row.get("blur_score") is not None else None,
        "quality_warnings": row.get("quality_warnings") or [],
        "detections": detections,
        "low_reliability": low,
    }


def _fetch_original(inspection_id: UUID, workdir: str) -> tuple[str, tuple[int, int] | None]:
    originals = [i for i in image_repo.list_for_inspection(inspection_id) if i["kind"] == "original"]
    if not originals:
        raise ReportError("FILE_NOT_FOUND", "The original image of this inspection was not found.")
    img = originals[0]
    ext = os.path.splitext(img["storage_path"])[1].lower()
    if ext not in (".jpg", ".jpeg", ".png"):
        raise ReportError("INVALID_IMAGE", "The original image is not a supported image.")
    dest = os.path.join(workdir, f"original{ext}")  # local name never comes from the storage path
    s = get_settings()
    try:
        storage_service.download_to_file(
            img["storage_bucket"], img["storage_path"], dest,
            max_bytes=s.max_image_bytes, timeout=s.download_timeout_seconds,
        )
    except FileNotFoundError:
        raise ReportError("FILE_NOT_FOUND", "The original image was not found.")
    except ValueError:
        raise ReportError("INVALID_IMAGE", "The original image is too large.")
    except (httpx.HTTPError, RuntimeError, StorageApiError) as exc:
        logger.error("Storage unavailable (report download): %s", type(exc).__name__)
        raise ReportError("STORAGE_UNAVAILABLE", "Image storage is temporarily unavailable.", retryable=True)
    size = (img["width"], img["height"]) if img.get("width") and img.get("height") else None
    return dest, size


def generate(report_id: UUID) -> Outcome:
    s = get_settings()
    job = report_repo.claim(report_id, max_attempts=s.max_attempts, stale_minutes=s.processing_stale_minutes)
    if job is None:
        logger.info("Report %s skipped (not claimable)", report_id)
        return Outcome.SKIPPED

    attempts = int(job["attempts"])
    workdir = tempfile.mkdtemp(prefix="report_")
    try:
        data = _collect(job)
        path, ref_size = _fetch_original(data["inspection_id"], workdir)
        boxes = [{"index": d["index"], "bbox": d["bbox"], "class_id": d["class_id"], "is_defect": d["is_defect"]}
                 for d in data["detections"]]
        jpeg, size = annotate_image(path, boxes, ref_size)
        pdf = build_pdf(data, jpeg, size)

        storage_path = f"{job['organization_id']}/{data['inspection_id']}/report.pdf"
        try:
            storage_service.upload_bytes(REPORT_BUCKET, storage_path, pdf, "application/pdf")
        except Exception as exc:
            logger.error("Could not upload the report: %s", type(exc).__name__)
            raise ReportError("STORAGE_UNAVAILABLE", "Report storage is temporarily unavailable.", retryable=True)

        summary = {**summarize(data), "generated_at": datetime.now(timezone.utc).isoformat()}
        if not report_repo.complete(report_id, storage_path=storage_path, size_bytes=len(pdf), summary=summary):
            logger.warning("Report %s was no longer 'processing' when saving", report_id)
            return Outcome.SKIPPED
        logger.info("Report %s ready (%s bytes, attempt %s)", report_id, len(pdf), attempts)
        return Outcome.COMPLETED

    except ReportError as exc:
        return _record_failure(report_id, exc.code, exc.message, exc.retryable, attempts)
    except APIError as exc:
        logger.error("Database error for report %s: %s", report_id, exc.code)
        return _record_failure(report_id, "DATABASE_ERROR", _GENERIC_ERROR, True, attempts)
    except Exception:
        logger.exception("Unexpected error while generating report %s", report_id)
        return _record_failure(report_id, "RENDER_FAILED", _GENERIC_ERROR, True, attempts)
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


def _record_failure(report_id: UUID, code: str, message: str, retryable: bool, attempts: int) -> Outcome:
    requeue = retryable and attempts < get_settings().max_attempts
    try:
        report_repo.fail(report_id, code=code, message=message, requeue=requeue)
    except Exception:
        logger.exception("Could not record the failure of report %s", report_id)
        return Outcome.RETRY if requeue else Outcome.FAILED
    logger.warning("Report %s %s (%s)", report_id, "will retry" if requeue else "failed", code)
    return Outcome.RETRY if requeue else Outcome.FAILED


def sweep() -> int:
    s = get_settings()
    closed = report_repo.fail_exhausted(stale_minutes=s.processing_stale_minutes, max_attempts=s.max_attempts)
    if closed:
        logger.warning("%s report(s) closed as failed (worker crashed every time)", closed)
    ids = report_repo.list_stale(grace_seconds=s.queued_grace_seconds, stale_minutes=s.processing_stale_minutes,
                                 max_attempts=s.max_attempts)
    for i in ids:
        queue.enqueue_report(UUID(i))
    return len(ids)
