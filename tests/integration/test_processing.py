"""The processing pipeline with the real service + a fake DB/storage/engine."""

import os

import httpx
import pytest
from storage3.exceptions import StorageApiError

from app.services import processing_service as ps
from app.services.processing_service import Outcome
from app.worker.engines.base import InferenceError
from app.worker.engines.mock import MockEngine
from tests.fakes import JPEG_HEAD
from tests.fakes_worker import FakeWorkerDB, api_error


def make_jpeg(width=800, height=600) -> bytes:
    """Smallest JPEG header that carries a size (what MockEngine reads)."""
    sof = b"\xff\xc0" + (17).to_bytes(2, "big") + b"\x08" + height.to_bytes(2, "big") + width.to_bytes(2, "big") + b"\x03" + b"\x00" * 9
    return b"\xff\xd8" + sof + b"\x00" * 64


@pytest.fixture
def wdb(monkeypatch):
    w = FakeWorkerDB()
    w.install(monkeypatch)
    return w


class Engine:
    def __init__(self, result=None, error=None):
        self.result, self.error, self.calls, self.seen_paths = result, error, 0, []

    def run_inference(self, path):
        self.calls += 1
        self.seen_paths.append(path)
        if self.error:
            raise self.error
        return self.result


def good_result():
    return {"model_versions": {"detector": "yolov8s-v1", "anomaly": None},
            "image_info": {"width": 800, "height": 600},
            "quality": {"passed": True, "blur_score": 90.0, "warnings": []},
            "detections": [{"class_id": 4, "class_name": "crack", "confidence": 0.8, "bbox": [1, 2, 30, 40]}],
            "anomaly": {"score": None, "map_path": None, "regions": []}}


def job(wdb, **kw):
    jid = wdb.add_job(**kw)
    wdb.downloads[wdb.jobs[jid]["storage_path"]] = make_jpeg()
    return jid


def test_happy_path_with_the_mock_engine(wdb):
    jid = job(wdb)
    assert ps.process(jid, MockEngine()) is Outcome.COMPLETED
    assert wdb.jobs[jid]["status"] == "completed"
    p = wdb.completed_payloads[jid]
    assert (p["width"], p["height"]) == (800, 600) and len(p["detections"]) == 1


def test_temp_folder_is_removed_even_on_success(wdb):
    jid = job(wdb)
    eng = Engine(good_result())
    ps.process(jid, eng)
    assert not os.path.exists(os.path.dirname(eng.seen_paths[0]))


def test_temp_folder_is_removed_on_failure(wdb):
    jid = job(wdb)
    eng = Engine(error=RuntimeError("boom"))
    ps.process(jid, eng)
    assert not os.path.exists(os.path.dirname(eng.seen_paths[0]))


def test_local_file_name_never_comes_from_the_storage_path(wdb):
    jid = job(wdb, path="aaa/bbb/..%2F..%2Fevil name; rm -rf.jpg")
    eng = Engine(good_result())
    ps.process(jid, eng)
    assert os.path.basename(eng.seen_paths[0]) == "original.jpg"


def test_already_completed_job_is_skipped_and_engine_not_called(wdb):
    jid = job(wdb, status="completed")
    eng = Engine(good_result())
    assert ps.process(jid, eng) is Outcome.SKIPPED and eng.calls == 0


def test_job_being_processed_elsewhere_is_skipped(wdb):
    jid = job(wdb, status="processing")
    assert ps.process(jid, Engine(good_result())) is Outcome.SKIPPED


def test_unknown_id_is_skipped(wdb):
    assert ps.process("00000000-0000-0000-0000-000000000000", Engine(good_result())) is Outcome.SKIPPED


def test_duplicate_delivery_processes_only_once(wdb):
    jid = job(wdb)
    eng = Engine(good_result())
    assert ps.process(jid, eng) is Outcome.COMPLETED
    assert ps.process(jid, eng) is Outcome.SKIPPED
    assert eng.calls == 1


def test_exhausted_attempts_are_skipped(wdb):
    jid = job(wdb, attempts=3)
    assert ps.process(jid, Engine(good_result())) is Outcome.SKIPPED


def test_quality_failure_is_completed_not_failed(wdb):
    jid = job(wdb)
    r = good_result()
    r["quality"] = {"passed": False, "blur_score": 5.0, "warnings": ["IMAGE_TOO_BLURRY"]}
    assert ps.process(jid, Engine(r)) is Outcome.COMPLETED
    assert wdb.completed_payloads[jid]["detections"] == []


def test_non_retryable_engine_error_fails_for_good(wdb):
    jid = job(wdb)
    err = InferenceError("INVALID_IMAGE", "The file is not a valid image.")
    assert ps.process(jid, Engine(error=err)) is Outcome.FAILED
    assert wdb.jobs[jid]["status"] == "failed"
    assert wdb.jobs[jid]["error_message"] == "The file is not a valid image."


def test_retryable_error_goes_back_to_queued(wdb):
    jid = job(wdb)
    err = InferenceError("OUT_OF_MEMORY", "Not enough memory.", retryable=True)
    assert ps.process(jid, Engine(error=err)) is Outcome.RETRY
    assert wdb.jobs[jid]["status"] == "queued" and wdb.jobs[jid]["attempts"] == 1


def test_retries_stop_after_max_attempts(wdb):
    jid = job(wdb)
    err = InferenceError("OUT_OF_MEMORY", "Not enough memory.", retryable=True)
    outcomes = []
    for _ in range(6):
        outcomes.append(ps.process(jid, Engine(error=err)))
    assert outcomes[:2] == [Outcome.RETRY, Outcome.RETRY]  # attempts 1 and 2 retry
    assert outcomes[2] is Outcome.FAILED  # attempt 3 is final
    assert outcomes[3:] == [Outcome.SKIPPED] * 3
    assert wdb.jobs[jid]["status"] == "failed" and wdb.jobs[jid]["attempts"] == 3


def test_unexpected_crash_never_leaks_details_to_the_user(wdb):
    jid = job(wdb)
    ps.process(jid, Engine(error=RuntimeError("/srv/secret/path boom token=abc")))
    msg = wdb.jobs[jid]["error_message"]
    assert "secret" not in msg and "token" not in msg and "boom" not in msg
    assert wdb.jobs[jid]["status"] == "queued"  # a crash is retried


def test_invalid_engine_output_fails_without_retry(wdb):
    jid = job(wdb)
    r = good_result()
    r["image_info"] = {"width": -1, "height": 5}
    assert ps.process(jid, Engine(r)) is Outcome.FAILED
    assert wdb.jobs[jid]["error_code"] == "INFERENCE_FAILED"


def test_missing_original_fails_without_retry(wdb):
    jid = wdb.add_job()  # nothing uploaded
    eng = Engine(good_result())
    assert ps.process(jid, eng) is Outcome.FAILED
    assert wdb.jobs[jid]["error_code"] == "FILE_NOT_FOUND" and eng.calls == 0


@pytest.mark.parametrize("error", [
    httpx.ConnectError("down"),
    RuntimeError("storage answered HTTP 500"),
    StorageApiError("boom", "x", 500),
])
def test_storage_trouble_is_retried(wdb, error):
    jid = wdb.add_job()
    wdb.downloads[wdb.jobs[jid]["storage_path"]] = error
    assert ps.process(jid, Engine(good_result())) is Outcome.RETRY
    assert wdb.jobs[jid]["error_code"] == "STORAGE_UNAVAILABLE"
    assert "down" not in wdb.jobs[jid]["error_message"]


def test_oversized_download_fails_without_retry(wdb):
    jid = wdb.add_job()
    wdb.downloads[wdb.jobs[jid]["storage_path"]] = ValueError("file too large")
    assert ps.process(jid, Engine(good_result())) is Outcome.FAILED


def test_unsupported_extension_is_refused_before_download(wdb):
    jid = wdb.add_job(path="a/b/payload.exe")
    wdb.downloads["a/b/payload.exe"] = b"MZ"
    eng = Engine(good_result())
    assert ps.process(jid, eng) is Outcome.FAILED and eng.calls == 0


def test_database_error_while_saving_is_retried_and_not_leaked(wdb):
    jid = job(wdb)
    wdb.complete_error = api_error("XX000")
    assert ps.process(jid, Engine(good_result())) is Outcome.RETRY
    assert "secret-detail" not in wdb.jobs[jid]["error_message"]


def test_if_recording_the_failure_also_fails_outcome_is_still_reported(wdb, monkeypatch):
    jid = job(wdb)
    from app.repositories import inspection_repo
    monkeypatch.setattr(inspection_repo, "fail", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("db down")))
    assert ps.process(jid, Engine(error=RuntimeError("x"))) is Outcome.RETRY


def test_mock_engine_rejects_a_non_image(tmp_path):
    f = tmp_path / "x.jpg"
    f.write_bytes(b"<html>not an image at all</html>")
    with pytest.raises(InferenceError) as exc:
        MockEngine().run_inference(str(f))
    assert exc.value.code == "INVALID_IMAGE"


def test_mock_engine_missing_file(tmp_path):
    with pytest.raises(InferenceError) as exc:
        MockEngine().run_inference(str(tmp_path / "nope.jpg"))
    assert exc.value.code == "FILE_NOT_FOUND"
