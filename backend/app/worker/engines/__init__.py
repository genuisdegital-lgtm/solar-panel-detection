"""Pick the AI engine once per worker process (models are loaded ONCE)."""

import logging
import threading

from app.core.config import get_settings
from app.worker.engines.base import Engine, InferenceError

logger = logging.getLogger(__name__)
_engine: Engine | None = None
_lock = threading.Lock()


def get_engine() -> Engine:
    global _engine
    with _lock:
        if _engine is None:
            kind = get_settings().ai_engine
            if kind == "yolo":
                from app.worker.engines.yolo import YoloEngine  # heavy import, only here

                _engine = YoloEngine()
            else:
                from app.worker.engines.mock import MockEngine

                _engine = MockEngine()
            logger.info("AI engine ready: %s", kind)
        return _engine


def reset_engine() -> None:  # tests
    global _engine
    _engine = None


__all__ = ["Engine", "InferenceError", "get_engine", "reset_engine"]
