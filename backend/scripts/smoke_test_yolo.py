"""One-off real YOLO model-load smoke test.

Run only in a trusted CI environment with Supabase secrets configured.
This loads the registered .pt weights after the engine verifies their SHA-256,
then checks the model class map against the agreed six-class contract.
"""
from app.worker.engines.base import InferenceError
from app.worker.engines.yolo import YoloEngine


EXPECTED_CLASSES = {
    0: "bird_drop",
    1: "clean",
    2: "dust",
    3: "cover",
    4: "crack",
    5: "normal",
}


def main() -> None:
    try:
        engine = YoloEngine()
    except InferenceError as exc:
        print(f"YOLO_SMOKE_TEST_FAILED code={exc.code}")
        raise SystemExit(1) from exc

    actual = {int(key): str(value) for key, value in engine._model.names.items()}
    if actual != EXPECTED_CLASSES:
        print("YOLO_SMOKE_TEST_FAILED reason=unexpected_class_map")
        raise SystemExit(1)

    print(
        f"YOLO_SMOKE_TEST_OK model={engine.version} "
        f"class_count={len(actual)} sha256_verified=true"
    )


if __name__ == "__main__":
    main()
