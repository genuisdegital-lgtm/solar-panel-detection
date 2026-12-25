"""The worker never trusts the AI engine: its output is validated and cleaned."""

import pytest

from app.worker.engines.base import InferenceError
from app.worker.result import to_db_payload


def result(**over):
    base = {
        "model_versions": {"detector": "yolov8s-v1", "anomaly": None},
        "image_info": {"width": 1000, "height": 500},
        "quality": {"passed": True, "blur_score": 120.0, "warnings": []},
        "detections": [{"class_id": 4, "class_name": "crack", "confidence": 0.9,
                        "bbox": [10, 20, 110, 120]}],
        "anomaly": {"score": None, "map_path": None, "regions": []},
    }
    base.update(over)
    return base


def test_valid_result_is_converted():
    p = to_db_payload(result())
    assert p["detector_version"] == "yolov8s-v1" and p["width"] == 1000
    assert p["detections"] == [{"class_id": 4, "class_name": "crack", "confidence": 0.9,
                                "bbox": [10, 20, 110, 120]}]


def test_boxes_are_clamped_to_the_image_and_rounded():
    d = {"class_id": 0, "class_name": "bird_drop", "confidence": 0.5, "bbox": [-20.4, 10.6, 1500, 480.2]}
    assert to_db_payload(result(detections=[d]))["detections"][0]["bbox"] == [0, 11, 1000, 480]


def test_swapped_corners_are_fixed():
    d = {"class_id": 0, "class_name": "x", "confidence": 0.5, "bbox": [110, 120, 10, 20]}
    assert to_db_payload(result(detections=[d]))["detections"][0]["bbox"] == [10, 20, 110, 120]


def test_degenerate_boxes_are_dropped():
    flat = {"class_id": 0, "class_name": "x", "confidence": 0.5, "bbox": [5, 5, 5, 50]}
    outside = {"class_id": 0, "class_name": "x", "confidence": 0.5, "bbox": [2000, 2000, 2100, 2100]}
    assert to_db_payload(result(detections=[flat, outside]))["detections"] == []


def test_failed_quality_gate_drops_detections_and_anomaly_score():
    r = result(quality={"passed": False, "blur_score": 10, "warnings": ["IMAGE_TOO_BLURRY"]},
               anomaly={"score": 0.9, "regions": [{"bbox": [1, 1, 9, 9], "score": 0.9}]})
    p = to_db_payload(r)
    assert p["detections"] == [] and p["anomaly"] == {"score": None, "regions": []}
    assert p["quality"]["warnings"] == ["IMAGE_TOO_BLURRY"]


def test_unknown_warning_codes_are_ignored():
    r = result(quality={"passed": True, "blur_score": 1, "warnings": ["OVER_EXPOSED", "MADE_UP"]})
    assert to_db_payload(r)["quality"]["warnings"] == ["OVER_EXPOSED"]


@pytest.mark.parametrize("bad", [
    {"model_versions": {}},  # missing sections
    {"image_info": {"width": 0, "height": 10}},
    {"image_info": {"width": 10}},
    {"quality": {"passed": "maybe"}},
    {"detections": [{"class_id": -1, "class_name": "x", "confidence": 0.5, "bbox": [1, 1, 2, 2]}]},
    {"detections": [{"class_id": 1, "class_name": "x", "confidence": 1.7, "bbox": [1, 1, 2, 2]}]},
    {"detections": [{"class_id": 1, "class_name": "x", "confidence": float("nan"), "bbox": [1, 1, 2, 2]}]},
    {"detections": [{"class_id": 1, "class_name": "x", "confidence": 0.5, "bbox": [1, 1, 2]}]},
    {"detections": [{"class_id": 1, "class_name": "", "confidence": 0.5, "bbox": [1, 1, 2, 2]}]},
    {"detections": [{"class_id": 1, "class_name": "x", "confidence": 0.5, "bbox": [1, 1, float("inf"), 2]}]},
])
def test_structurally_invalid_results_are_rejected(bad):
    with pytest.raises(InferenceError) as exc:
        to_db_payload(result(**bad))
    assert exc.value.code == "INFERENCE_FAILED" and not exc.value.retryable


def test_not_a_dict_is_rejected():
    with pytest.raises(InferenceError):
        to_db_payload("garbage")


def test_error_message_does_not_leak_the_engine_output():
    with pytest.raises(InferenceError) as exc:
        to_db_payload(result(image_info={"width": "SECRET-VALUE", "height": 1}))
    assert "SECRET-VALUE" not in exc.value.message and "SECRET-VALUE" not in str(exc.value)
