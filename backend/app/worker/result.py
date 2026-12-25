"""Validate what the AI engine returned BEFORE it touches the database.

The engine is code written by someone else (and may change): the worker never
trusts its output. Out-of-range boxes are clamped, degenerate boxes dropped,
and anything structurally wrong is an INFERENCE_FAILED (not retryable: the same
image would give the same bad answer).
"""

import logging
import math
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from app.worker.engines.base import InferenceError

logger = logging.getLogger(__name__)

QUALITY_WARNINGS = {
    "IMAGE_TOO_BLURRY", "LOW_RESOLUTION", "OVER_EXPOSED",
    "UNDER_EXPOSED", "PANEL_NOT_FOUND", "BAD_PERSPECTIVE",
}


class _Strict(BaseModel):
    model_config = ConfigDict(extra="ignore", hide_input_in_errors=True)


def _finite(v: float) -> float:
    if not math.isfinite(v):
        raise ValueError("not a finite number")
    return v


class Quality(_Strict):
    passed: bool
    blur_score: float | None = None
    warnings: list[str] = []

    _fin = field_validator("blur_score")(lambda cls, v: v if v is None else _finite(v))


class Detection(_Strict):
    class_id: int = Field(ge=0, le=32767)
    class_name: str = Field(min_length=1, max_length=64)
    confidence: float
    bbox: list[float] = Field(min_length=4, max_length=4)

    @field_validator("confidence")
    @classmethod
    def _conf(cls, v: float) -> float:
        v = _finite(v)
        if not -1e-6 <= v <= 1 + 1e-6:
            raise ValueError("confidence outside 0..1")
        return min(max(v, 0.0), 1.0)

    @field_validator("bbox")
    @classmethod
    def _bbox_finite(cls, v: list[float]) -> list[float]:
        return [_finite(x) for x in v]


class Region(_Strict):
    bbox: list[float] = Field(min_length=4, max_length=4)
    score: float

    @field_validator("score")
    @classmethod
    def _score(cls, v: float) -> float:
        return _finite(v)

    @field_validator("bbox")
    @classmethod
    def _bbox_finite(cls, v: list[float]) -> list[float]:
        return [_finite(x) for x in v]


class Anomaly(_Strict):
    score: float | None = None
    regions: list[Region] = []

    _fin = field_validator("score")(lambda cls, v: v if v is None else _finite(v))


class ImageInfo(_Strict):
    width: int = Field(gt=0, le=100_000)
    height: int = Field(gt=0, le=100_000)


class ModelVersions(_Strict):
    detector: str = Field(min_length=1, max_length=64)  # required by the contract
    anomaly: str | None = Field(default=None, max_length=64)


class InferenceResult(_Strict):
    model_versions: ModelVersions
    image_info: ImageInfo
    quality: Quality
    detections: list[Detection] = []
    anomaly: Anomaly = Anomaly()


def _clamp_box(bbox: list[float], width: int, height: int) -> list[int] | None:
    x1, y1, x2, y2 = bbox
    x1, x2 = sorted((x1, x2))
    y1, y2 = sorted((y1, y2))
    x1, x2 = max(0, min(width, round(x1))), max(0, min(width, round(x2)))
    y1, y2 = max(0, min(height, round(y1))), max(0, min(height, round(y2)))
    if x2 <= x1 or y2 <= y1:
        return None
    return [x1, y1, x2, y2]


def to_db_payload(raw: Any) -> dict:
    """engine dict -> payload of the SQL function complete_inspection (migration 007)."""
    try:
        res = InferenceResult.model_validate(raw)
    except ValidationError as exc:
        # Log WHICH fields are wrong (not their values), tell the user nothing technical.
        logger.error("AI engine returned an invalid result: %s",
                     [(".".join(map(str, e["loc"])), e["type"]) for e in exc.errors()])
        raise InferenceError("INFERENCE_FAILED", "The analysis returned an invalid result.") from exc

    w, h = res.image_info.width, res.image_info.height
    warnings = [x for x in res.quality.warnings if x in QUALITY_WARNINGS]
    if len(warnings) != len(res.quality.warnings):
        logger.warning("Unknown quality warning codes ignored")

    detections, regions = [], []
    if res.quality.passed:  # contract section 4: a failed gate has no detections
        for d in res.detections:
            box = _clamp_box(d.bbox, w, h)
            if box is None:
                logger.warning("Dropped a degenerate detection box")
                continue
            detections.append({"class_id": d.class_id, "class_name": d.class_name,
                               "confidence": d.confidence, "bbox": box})
        for r in res.anomaly.regions:
            box = _clamp_box(r.bbox, w, h)
            if box is not None:
                regions.append({"bbox": box, "score": r.score})

    return {
        "detector_version": res.model_versions.detector,
        "anomaly_version": res.model_versions.anomaly,
        "width": w,
        "height": h,
        "quality": {"passed": res.quality.passed, "blur_score": res.quality.blur_score,
                    "warnings": warnings},
        "detections": detections,
        "anomaly": {"score": res.anomaly.score if res.quality.passed else None,
                    "regions": regions},
    }
