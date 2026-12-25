"""Celery application.

Start the worker (from the backend/ folder):
    Windows : celery -A app.worker.celery_app worker --pool=solo -l info
    Linux   : celery -A app.worker.celery_app worker -l info --concurrency=1

The sweeper (celery beat) is a SEPARATE process on Windows (-B is not supported there):
    celery -A app.worker.celery_app beat -l info
On Linux you may add -B to the worker command instead.
"""

import logging
import ssl

from celery import Celery

from app.core.config import get_settings

# httpx logs full request URLs at INFO, and Storage URLs carry a signed token.
for _noisy in ("httpx", "httpcore", "hpack"):
    logging.getLogger(_noisy).setLevel(logging.WARNING)


def make_celery() -> Celery:
    s = get_settings()
    if s.redis_url is None:
        raise RuntimeError("REDIS_URL is not set: the worker needs a broker (see .env.example)")
    url = s.redis_url.get_secret_value()

    app = Celery("solar", broker=url, include=["app.worker.tasks"])
    app.conf.update(
        task_default_queue="inspections",
        task_serializer="json",
        accept_content=["json"],
        task_ignore_result=True,  # the state of a job lives in the DATABASE, not in Redis
        result_backend=None,
        timezone="UTC",
        enable_utc=True,
        # A job is acknowledged only when finished: if the worker dies, it is re-delivered.
        task_acks_late=True,
        task_reject_on_worker_lost=True,
        worker_prefetch_multiplier=1,  # one heavy AI job at a time per process
        broker_connection_retry_on_startup=True,
        broker_transport_options={"visibility_timeout": 3600},
        task_soft_time_limit=600,  # (ignored by the Windows 'solo' pool)
        worker_hijack_root_logger=False,
        beat_schedule={
            "sweep-stale-inspections": {
                "task": "sweep_stale_inspections",
                "schedule": float(s.sweep_interval_seconds),
            }
        },
    )
    if url.startswith("rediss://"):  # TLS (Upstash): ALWAYS verify the server certificate
        tls = {"ssl_cert_reqs": ssl.CERT_REQUIRED}
        try:
            # Use certifi's up-to-date CA list instead of the operating system store:
            # an old Windows store can hold an expired root ("certificate has expired").
            import certifi

            tls["ssl_ca_certs"] = certifi.where()
        except ImportError:
            pass
        app.conf.broker_use_ssl = tls
    return app


celery_app = make_celery()
