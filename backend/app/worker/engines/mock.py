"""Fake engine that follows the contract exactly (ai_contract.md section 7).

Used until the real models are deployed, and by the tests. It reads the real
image size (so coordinates are plausible) but invents the detections.
"""

import os

from app.services.storage_service import detect_image_type
from app.worker.engines.base import InferenceError


def _image_size(data: bytes) -> tuple[int, int]:
    """Width/height of a PNG or JPEG without extra dependencies."""
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
    i = 2  # JPEG: walk the segments until a start-of-frame marker
    while i + 9 < len(data):
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        if marker in (0xC0, 0xC1, 0xC2):
            return int.from_bytes(data[i + 7 : i + 9], "big"), int.from_bytes(data[i + 5 : i + 7], "big")
        i += 2 + int.from_bytes(data[i + 2 : i + 4], "big")
    raise InferenceError("INVALID_IMAGE", "The image could not be read.")


class MockEngine:
    def run_inference(self, image_path: str) -> dict:
        if not os.path.exists(image_path):
            raise InferenceError("FILE_NOT_FOUND", "The image file was not found.")
        with open(image_path, "rb") as fh:
            data = fh.read()
        if detect_image_type(data[:16]) is None:
            raise InferenceError("INVALID_IMAGE", "The file is not a valid image.")
        width, height = _image_size(data)
        w, h = max(width, 1), max(height, 1)
        return {
            "model_versions": {"detector": "yolov8s-v1", "anomaly": None},
            "image_info": {"width": width, "height": height},
            "quality": {"passed": True, "blur_score": 100.0, "warnings": []},
            "detections": [
                {
                    "class_id": 4,
                    "class_name": "crack",
                    "confidence": 0.5,
                    "bbox": [w // 10, h // 10, w // 5 + 1, h // 5 + 1],
                }
            ],
            "anomaly": {"score": None, "map_path": None, "regions": []},
            "timings_ms": {"quality": 0, "detection": 0, "anomaly": 0, "total": 0},
        }
