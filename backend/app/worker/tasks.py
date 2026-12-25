"""Celery tasks: thin wrappers around app.services.processing_service."""

import logging
from uuid import UUID

from app.services import processing_service, report_service
from app.services.processing_service import Outcome
from app.worker.celery_app import celery_app
from app.worker.engines import get_engine

logger = logging.getLogger(__name__)


@celery_app.task(bind=True, name="process_inspection", max_retries=None)
def process_inspection(self, inspection_id: str) -> str:
    try:
        uid = UUID(inspection_id)
    except ValueError:
        logger.error("Ignored a job with an invalid id")
        return "invalid"

    try:
        engine = get_engine()  # models are loaded once per worker process
    except Exception:
        logger.exception("The AI engine could not start")
        raise self.retry(countdown=60, max_retries=5)

    outcome = processing_service.process(uid, engine)
    if outcome is Outcome.RETRY:
        # The database already holds status 'queued' + the attempt counter:
        # `process` stops retrying by itself after max_attempts.
        raise self.retry(countdown=min(30 * 2 ** self.request.retries, 300))
    return outcome.value


@celery_app.task(bind=True, name="generate_report", max_retries=None)
def generate_report(self, report_id: str) -> str:
    try:
        uid = UUID(report_id)
    except ValueError:
        logger.error("Ignored a report job with an invalid id")
        return "invalid"
    outcome = report_service.generate(uid)
    if outcome is Outcome.RETRY:  # the database counts attempts and stops after max_attempts
        raise self.retry(countdown=min(30 * 2 ** self.request.retries, 300))
    return outcome.value


@celery_app.task(name="sweep_stale_inspections")
def sweep_stale_inspections() -> int:
    # Inspections AND reports: one sweeper for the whole worker.
    return processing_service.sweep() + report_service.sweep()
