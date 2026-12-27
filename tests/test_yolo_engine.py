"""Unit tests for the YOLO weights registry and class-contract checks.

These tests deliberately mock Supabase Storage and Ultralytics: they verify
integrity/path handling without downloading or executing a .pt pickle.
A separate worker smoke test is required before enabling AI_ENGINE=yolo.
"""
import hashlib
from types import SimpleNamespace
from uuid import UUID

import pytest

from app.worker.engines import yolo
from app.worker.engines.base import InferenceError


MODEL_ID = UUID("00fbea79-35ad-4f88-ac94-9412d127d4a8")
WEIGHTS = b"trusted test weights"


def _row(tmp_path, digest=None):
    return {
        "id": str(MODEL_ID),
        "name": "yolov8s",
        "version": "v1",
        "weights_bucket": "models",
        "weights_path": "detector/yolov8-v1/best.pt",
        "weights_sha256": digest or hashlib.sha256(WEIGHTS).hexdigest(),
    }


def test_ensure_weights_downloads_registered_path_and_verifies_sha(monkeypatch, tmp_path):
    monkeypatch.setattr(
        yolo, "get_settings",
        lambda: SimpleNamespace(model_cache_dir=str(tmp_path)),
    )
    calls = []

    def fake_download(bucket, path, dest, *, max_bytes, timeout):
        calls.append((bucket, path, max_bytes, timeout))
        with open(dest, "wb") as stream:
            stream.write(WEIGHTS)
        return len(WEIGHTS)

    monkeypatch.setattr(yolo.storage_service, "download_to_file", fake_download)

    local_path = yolo._ensure_weights(_row(tmp_path))

    assert local_path.endswith("yolov8s-v1/best.pt")
    assert open(local_path, "rb").read() == WEIGHTS
    assert calls == [("models", "detector/yolov8-v1/best.pt", 500 * 1024 * 1024, 300)]


def test_ensure_weights_reuses_cache_only_when_hash_matches(monkeypatch, tmp_path):
    monkeypatch.setattr(
        yolo, "get_settings",
        lambda: SimpleNamespace(model_cache_dir=str(tmp_path)),
    )
    cache = tmp_path / "yolov8s-v1"
    cache.mkdir()
    local = cache / "best.pt"
    local.write_bytes(WEIGHTS)

    def unexpected_download(*args, **kwargs):
        pytest.fail("valid cached weights should not be downloaded again")

    monkeypatch.setattr(yolo.storage_service, "download_to_file", unexpected_download)

    assert yolo._ensure_weights(_row(tmp_path)) == str(local)


def test_ensure_weights_rejects_hash_mismatch_and_removes_partial(monkeypatch, tmp_path):
    monkeypatch.setattr(
        yolo, "get_settings",
        lambda: SimpleNamespace(model_cache_dir=str(tmp_path)),
    )

    def fake_download(bucket, path, dest, *, max_bytes, timeout):
        with open(dest, "wb") as stream:
            stream.write(b"not the registered weights")

    monkeypatch.setattr(yolo.storage_service, "download_to_file", fake_download)

    with pytest.raises(InferenceError) as error:
        yolo._ensure_weights(_row(tmp_path))

    assert error.value.code == "MODEL_LOAD_FAILED"
    cache = tmp_path / "yolov8s-v1"
    assert not (cache / "best.pt").exists()
    assert not (cache / "best.pt.part").exists()


def test_class_registry_must_match_names_embedded_in_weights(monkeypatch):
    engine = yolo.YoloEngine.__new__(yolo.YoloEngine)
    engine._model = SimpleNamespace(names={
        0: "bird_drop",
        1: "clean",
        2: "dust",
        3: "cover",
        4: "crack",
        5: "normal",
    })
    monkeypatch.setattr(
        yolo.model_repo,
        "list_classes",
        lambda model_id: [
            {"class_id": i, "class_name": name}
            for i, name in enumerate(
                ["bird_drop", "clean", "dust", "cover", "crack", "normal"]
            )
        ],
    )

    engine._check_classes(MODEL_ID)


def test_class_registry_mismatch_blocks_model_startup(monkeypatch):
    engine = yolo.YoloEngine.__new__(yolo.YoloEngine)
    engine._model = SimpleNamespace(names={0: "bird_drop", 1: "wrong_class"})
    monkeypatch.setattr(
        yolo.model_repo,
        "list_classes",
        lambda model_id: [
            {"class_id": 0, "class_name": "bird_drop"},
            {"class_id": 1, "class_name": "clean"},
        ],
    )

    with pytest.raises(InferenceError) as error:
        engine._check_classes(MODEL_ID)

    assert error.value.code == "MODEL_LOAD_FAILED"


def test_run_inference_returns_original_pixel_boxes(monkeypatch):
    import sys
    import types

    class FakeImage:
        shape = (800, 1000, 3)

    class FakeCoordinates:
        def tolist(self):
            return [12.5, 20.0, 300.0, 400.0]

    class FakeBox:
        xyxy = [FakeCoordinates()]
        cls = [4]
        conf = [0.91]

    class FakePrediction:
        boxes = [FakeBox()]

    class FakeModel:
        names = {0: "bird_drop", 1: "clean", 2: "dust", 3: "cover", 4: "crack", 5: "normal"}

        def predict(self, image, *, conf, imgsz, verbose):
            assert image.shape == (800, 1000, 3)
            assert conf == 0.25
            assert imgsz == 640
            assert verbose is False
            return [FakePrediction()]

    class FakeLaplacian:
        def var(self):
            return 120.0

    fake_cv2 = types.SimpleNamespace(
        imread=lambda path: FakeImage(),
        cvtColor=lambda image, code: object(),
        Laplacian=lambda gray, depth: FakeLaplacian(),
        COLOR_BGR2GRAY=1,
        CV_64F=2,
    )
    monkeypatch.setitem(sys.modules, "cv2", fake_cv2)

    engine = yolo.YoloEngine.__new__(yolo.YoloEngine)
    engine._model = FakeModel()
    engine._conf = 0.25
    engine.version = "yolov8s-v1"

    result = engine.run_inference("unused-test-image.jpg")

    assert result["quality"]["passed"] is True
    assert result["image_info"] == {"width": 1000, "height": 800}
    assert result["detections"] == [{
        "class_id": 4,
        "class_name": "crack",
        "confidence": 0.91,
        "bbox": [12.5, 20.0, 300.0, 400.0],
    }]


def test_run_inference_quality_gate_skips_detector_for_small_image(monkeypatch):
    import sys
    import types

    class SmallImage:
        shape = (480, 640, 3)

    fake_cv2 = types.SimpleNamespace(
        imread=lambda path: SmallImage(),
        cvtColor=lambda image, code: object(),
        Laplacian=lambda gray, depth: SimpleNamespace(var=lambda: 120.0),
        COLOR_BGR2GRAY=1,
        CV_64F=2,
    )
    monkeypatch.setitem(sys.modules, "cv2", fake_cv2)

    class NeverCalledModel:
        names = {}

        def predict(self, *args, **kwargs):
            pytest.fail("detector must not run when the quality gate fails")

    engine = yolo.YoloEngine.__new__(yolo.YoloEngine)
    engine._model = NeverCalledModel()
    engine._conf = 0.25
    engine.version = "yolov8s-v1"

    result = engine.run_inference("unused-small-image.jpg")

    assert result["quality"]["passed"] is False
    assert result["quality"]["warnings"] == ["LOW_RESOLUTION"]
    assert result["detections"] == []
