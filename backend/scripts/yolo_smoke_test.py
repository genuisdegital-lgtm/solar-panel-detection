"""Manual CPU smoke test for the registered YOLO detector.

The engine verifies the downloaded weights SHA-256 before Ultralytics loads them.
This uses a synthetic image only to verify the inference pipeline, not model accuracy.
"""
import json
import os
import sys
import tempfile
from pathlib import Path

# The workflow runs this file from backend/, while Python otherwise places only
# backend/scripts/ on sys.path when executing a script by filename.
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import cv2
import numpy as np

from app.core.config import get_settings
from app.worker.engines.yolo import YoloEngine


def main() -> None:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_role_key.get_secret_value():
        raise SystemExit("Missing Supabase credentials.")

    print("Loading registered YOLO detector from Supabase Storage...")
    engine = YoloEngine()  # Downloads once, checks SHA-256, loads, checks DB classes.

    names = {int(key): str(value) for key, value in engine._model.names.items()}
    print("Verified model:", engine.version)
    print("Verified classes:", json.dumps(names, sort_keys=True))

    # Random texture provides a high-frequency image for the provisional blur gate.
    rng = np.random.default_rng(42)
    image = rng.integers(0, 256, size=(640, 640, 3), dtype=np.uint8)
    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as handle:
        image_path = handle.name
    try:
        if not cv2.imwrite(image_path, image):
            raise RuntimeError("Could not create synthetic smoke-test image.")
        result = engine.run_inference(image_path)
    finally:
        try:
            os.unlink(image_path)
        except FileNotFoundError:
            pass

    if not result.get("quality", {}).get("passed"):
        raise RuntimeError(f"Smoke image did not pass quality gate: {result.get('quality')}")
    if result.get("image_info") != {"width": 640, "height": 640}:
        raise RuntimeError(f"Unexpected image dimensions: {result.get('image_info')}")
    if "total" not in result.get("timings_ms", {}):
        raise RuntimeError("Inference timing was not returned.")

    print("CPU inference smoke test: PASS")
    print("Image:", result["image_info"])
    print("Timings (ms):", json.dumps(result["timings_ms"], sort_keys=True))
    print("Detections on synthetic image:", len(result.get("detections", [])))
    print("Note: synthetic-image detections are not an accuracy evaluation.")


if __name__ == "__main__":
    main()
