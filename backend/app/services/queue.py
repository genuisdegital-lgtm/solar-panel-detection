"""Hand an inspection to the AI worker (Celery + Redis).

The API must NEVER fail because the broker is down: the inspection is already
saved as 'queued', and the sweeper (celery beat) re-sends old 'queued' rows.
If REDIS_URL is not set, nothing is sent (phase-3 behaviour).
"""

import logging
from uuid import UUID

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def enqueue_inspection(inspection_id: UUID) -> bool:
    """Returns True if the job was handed to the broker."""
    if get_settings().redis_url is None:
        logger.info("Inspection %s stays queued (REDIS_URL not set: no worker)", inspection_id)
        return False
    try:
        from app.worker.tasks import process_inspection  # imported lazily (celery is a worker dep)

        process_inspection.apply_async(args=[str(inspection_id)], retry=False, expires=3600)
        return True
    except Exception as exc:  # broker down, bad URL...: log the TYPE only (the URL is a secret)
        logger.error("Could not enqueue inspection %s: %s (the sweeper will retry)",
                     inspection_id, type(exc).__name__)
        return False


def enqueue_report(report_id: UUID) -> bool:
    """Same rules as enqueue_inspection: never raises, the sweeper re-sends lost jobs."""
    if get_settings().redis_url is None:
        logger.info("Report %s stays pending (REDIS_URL not set: no worker)", report_id)
        return False
    try:
        from app.worker.tasks import generate_report

        generate_report.apply_async(args=[str(report_id)], retry=False, expires=3600)
        return True
    except Exception as exc:
        logger.error("Could not enqueue report %s: %s (the sweeper will retry)", report_id, type(exc).__name__)
        return False
