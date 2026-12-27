"""Real detector: YOLOv8s (Ultralytics) loaded from the private 'models' bucket.

SECURITY: a .pt file is a Python pickle: loading it runs code. So the weights are
loaded ONLY if their SHA-256 equals the one registered in the database
(ai_models.weights_sha256). A swapped or corrupted file is refused.

Needs requirements-worker.txt (ultralytics + torch). Models are loaded ONCE.
Anomaly model: not available yet -> anomaly.score = null, no regions.
"""

import hashlib
import logging
import os
import time
from uuid import UUID

from app.core.config import get_settings
from app.repositories import model_repo
from app.services import storage_service
from app.worker.engines.base import InferenceError

logger = logging.getLogger(__name__)

# Quality gate thresholds: PROVISIONAL, to agree with the AI engineer.
MIN_BLUR_SCORE = 50.0  # variance of the Laplacian below this = too blurry
MIN_SIDE_PX = 640  # the model works at imgsz=640


def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _ensure_weights(row: dict) -> str:
    """Download (once) and verify the weights. Returns the local path."""
    s = get_settings()
    expected = (row.get("weights_sha256") or "").lower()
    if not row.get("weights_path") or len(expected) != 64:
        raise InferenceError("MODEL_LOAD_FAILED", "The detector model is not registered correctly.")

    cache = os.path.join(s.model_cache_dir, row["name"] + "-" + row["version"])
    os.makedirs(cache, exist_ok=True)
    local = os.path.join(cache, "best.pt")

    if os.path.exists(local) and _sha256(local) == expected:
        return local

    tmp = local + ".part"
    try:
        storage_service.download_to_file(
            row.get("weights_bucket") or "models", row["weights_path"], tmp,
            max_bytes=500 * 1024 * 1024, timeout=300,
        )
    except FileNotFoundError:
        raise InferenceError("MODEL_LOAD_FAILED", "The detector model file is missing.", retryable=True)
    except Exception as exc:
        logger.error("Could not download the model weights: %s", type(exc).__name__)
        raise InferenceError("MODEL_LOAD_FAILED", "The detector model could not be downloaded.", retryable=True)

    actual = _sha256(tmp)
    actual_size = os.path.getsize(tmp)
    if actual != expected:
        os.remove(tmp)
        logger.error(
            "Model weights SHA-256 mismatch: refusing to load them "
            "(expected=%s actual=%s bytes=%s)", expected, actual, actual_size
        )
        raise InferenceError("MODEL_LOAD_FAILED", "The detector model failed its integrity check.")
    os.replace(tmp, local)
    return local


class YoloEngine:
    def __init__(self) -> None:
        s = get_settings()
        row = model_repo.get_detector(s.detector_model_name, s.detector_model_version)
        if row is None:
            raise InferenceError("MODEL_LOAD_FAILED", "The detector model is not registered.")
        weights = _ensure_weights(row)

        try:
            from ultralytics import YOLO  # heavy import, done once

            self._model = YOLO(weights)
        except Exception as exc:
            logger.exception("YOLO failed to load")
            raise InferenceError("MODEL_LOAD_FAILED", "The detector model could not be loaded.", retryable=True) from exc

        self.version = f"{row['name']}-{row['version']}"
        self._check_classes(UUID(row["id"]))
        self._conf = s.yolo_confidence

    def _check_classes(self, model_id: UUID) -> None:
        """The class list inside the weights must match ai_model_classes in the DB."""
        in_weights = {int(k): str(v) for k, v in self._model.names.items()}
        in_db = {int(c["class_id"]): c["class_name"] for c in model_repo.list_classes(model_id)}
        if in_weights != in_db:
            logger.error("Class mismatch: weights=%s db=%s", in_weights, in_db)
            raise InferenceError("MODEL_LOAD_FAILED", "The detector classes do not match the registry.")

    # ------------------------------------------------------------------
    def run_inference(self, image_path: str) -> dict:
        import cv2  # installed with ultralytics

        t0 = time.perf_counter()
        img = cv2.imread(image_path)  # applies the EXIF rotation, like the model's own loader
        if img is None:
            raise InferenceError("INVALID_IMAGE", "The file is not a valid image.")
        height, width = img.shape[:2]

        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        warnings = []
        if blur < MIN_BLUR_SCORE:
            warnings.append("IMAGE_TOO_BLURRY")
        if min(width, height) < MIN_SIDE_PX:
            warnings.append("LOW_RESOLUTION")
        t_quality = time.perf_counter()

        result = {
            "model_versions": {"detector": self.version, "anomaly": None},
            "image_info": {"width": width, "height": height},
            "quality": {"passed": not warnings, "blur_score": round(blur, 2), "warnings": warnings},
            "detections": [],
            "anomaly": {"score": None, "map_path": None, "regions": []},
        }
        if warnings:  # contract section 4: do not run the detector
            total = int((t_quality - t0) * 1000)
            result["timings_ms"] = {"quality": total, "detection": 0, "anomaly": 0, "total": total}
            return result

        try:
            out = self._model.predict(img, conf=self._conf, imgsz=640, verbose=False)[0]
        except MemoryError as exc:
            raise InferenceError("OUT_OF_MEMORY", "Not enough memory to analyse the image.", retryable=True) from exc
        except Exception as exc:
            logger.exception("YOLO inference failed")
            raise InferenceError("INFERENCE_FAILED", "The analysis failed.", retryable=True) from exc

        # Ultralytics returns boxes in ORIGINAL image pixels.
        for box in out.boxes:
            x1, y1, x2, y2 = (float(v) for v in box.xyxy[0].tolist())
            cid = int(box.cls[0])
            result["detections"].append({
                "class_id": cid,
                "class_name": str(self._model.names[cid]),
                "confidence": float(box.conf[0]),
                "bbox": [x1, y1, x2, y2],
            })
        t_end = time.perf_counter()
        result["timings_ms"] = {
            "quality": int((t_quality - t0) * 1000),
            "detection": int((t_end - t_quality) * 1000),
            "anomaly": 0,
            "total": int((t_end - t0) * 1000),
        }
        return result
