"""CPU inference check on one real solar-panel image using registered YOLO weights.

The engine verifies the downloaded weights SHA-256 before Ultralytics loads them.
This is a one-image functional check, not a statistically valid accuracy evaluation.
"""
import argparse
import json
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_ROOT.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import get_settings
from app.worker.engines.yolo import YoloEngine


DEFAULT_IMAGE = "datasets/external/images/Bird-100-_jpg.rf.c6f005506ec28c9ff734904457c0d25d.jpg"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--image", default=DEFAULT_IMAGE, help="Image path relative to repository root, or absolute path.")
    args = parser.parse_args()

    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_role_key.get_secret_value():
        raise SystemExit("Missing Supabase credentials.")

    image_path = Path(args.image)
    if not image_path.is_absolute():
        image_path = REPO_ROOT / image_path
    if not image_path.is_file():
        raise SystemExit(f"Image not found: {image_path}")

    print("Loading registered YOLO detector from Supabase Storage...")
    engine = YoloEngine()  # Downloads once, checks SHA-256, loads, checks DB classes.
    names = {int(key): str(value) for key, value in engine._model.names.items()}
    print("Verified model:", engine.version)
    print("Verified classes:", json.dumps(names, sort_keys=True))
    print("Running inference on:", image_path.relative_to(REPO_ROOT) if image_path.is_relative_to(REPO_ROOT) else image_path.name)

    result = engine.run_inference(str(image_path))
    print("Image:", json.dumps(result.get("image_info"), sort_keys=True))
    print("Quality:", json.dumps(result.get("quality"), sort_keys=True))
    print("Detections:", json.dumps(result.get("detections", []), sort_keys=True))
    print("Timings (ms):", json.dumps(result.get("timings_ms", {}), sort_keys=True))

    if not result.get("quality", {}).get("passed"):
        raise SystemExit("IMAGE_QUALITY_GATE_FAILED: detector was not run on this image.")
    print("REAL-IMAGE YOLO INFERENCE: PASS")
    print("Note: one image confirms execution only; it does not establish model accuracy.")


if __name__ == "__main__":
    main()
