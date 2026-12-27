"""CPU batch inference check on five real solar-panel images using registered YOLO weights.

This is a small functional/sample check, not a statistically valid accuracy evaluation.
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


DEFAULT_IMAGES = [
    "datasets/external/images/Bird-100-_jpg.rf.c6f005506ec28c9ff734904457c0d25d.jpg",
    "datasets/external/images/Clean-10-_JPG.rf.48162bcbf07932381874ad1237550af6.jpg",
    "datasets/external/images/Dust-106-_jpg.rf.2affe60b4d98287373dfc5a2431e6f1c.jpg",
    "datasets/external/images/Electrical-17-_jpg.rf.604ecda9e48be6af6a0ed8ae1a30721d.jpg",
    "datasets/external/images/Physical-49-_jpg.rf.be6bc1e84c39e989c8629bf710426f61.jpg",
]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--images",
        nargs="+",
        default=DEFAULT_IMAGES,
        help="One or more image paths relative to repository root, or absolute paths.",
    )
    args = parser.parse_args()

    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_role_key.get_secret_value():
        raise SystemExit("Missing Supabase credentials.")

    image_paths = []
    for value in args.images:
        path = Path(value)
        if not path.is_absolute():
            path = REPO_ROOT / path
        if not path.is_file():
            raise SystemExit(f"Image not found: {path}")
        image_paths.append(path)

    print("Loading registered YOLO detector from Supabase Storage...")
    engine = YoloEngine()  # Downloads once, checks SHA-256, loads, checks DB classes.
    names = {int(key): str(value) for key, value in engine._model.names.items()}
    print("Verified model:", engine.version)
    print("Verified classes:", json.dumps(names, sort_keys=True))
    print(f"Images selected: {len(image_paths)}")

    report = []
    for index, image_path in enumerate(image_paths, start=1):
        display_path = (
            str(image_path.relative_to(REPO_ROOT))
            if image_path.is_relative_to(REPO_ROOT)
            else image_path.name
        )
        print(f"\\n[{index}/{len(image_paths)}] Running inference on: {display_path}")
        result = engine.run_inference(str(image_path))
        item = {
            "image": display_path,
            "image_info": result.get("image_info"),
            "quality": result.get("quality"),
            "detections": result.get("detections", []),
            "timings_ms": result.get("timings_ms", {}),
        }
        report.append(item)
        print("RESULT:", json.dumps(item, sort_keys=True))

    passed = sum(bool(item.get("quality", {}).get("passed")) for item in report)
    print("\\nBATCH SUMMARY:", json.dumps({
        "images_total": len(report),
        "quality_passed": passed,
        "quality_failed": len(report) - passed,
        "results": report,
    }, sort_keys=True))
    if passed != len(report):
        raise SystemExit("ONE_OR_MORE_IMAGES_FAILED_QUALITY_GATE")
    print("REAL-IMAGE YOLO BATCH INFERENCE: PASS")
    print("Note: five sample images confirm execution only; they do not establish model accuracy.")


if __name__ == "__main__":
    main()
