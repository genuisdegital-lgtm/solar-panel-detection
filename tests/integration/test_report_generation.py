"""generate(): the REAL service + PDF code, with fake database and storage."""

import io
import os

import httpx
import pytest
from pypdf import PdfReader
from storage3.exceptions import StorageApiError

from app.services import report_service as rs
from app.services.processing_service import Outcome
from tests.fakes import uid
from tests.unit.test_reports_pdf import jpeg


def text_of(pdf: bytes) -> str:
    return "\n".join(p.extract_text() for p in PdfReader(io.BytesIO(pdf)).pages)


@pytest.fixture
def case(db, rdb, scene):
    """A completed inspection with 2 detections, its original photo, and a pending report."""
    model_id = uid()
    db.classes[model_id] = [
        {"class_id": 4, "class_name": "crack", "label_fr": "Fissure", "is_defect": True},
        {"class_id": 0, "class_name": "bird_drop", "label_fr": "Fiente d'oiseau", "is_defect": True},
        {"class_id": 1, "class_name": "clean", "label_fr": "Panneau propre", "is_defect": False},
    ]
    rdb.metrics[model_id] = {"per_class": {"bird_drop": {"map50": 0.32}, "crack": {"map50": 0.88}}}
    rdb.org_names[scene.org_a] = "Solaire SA"
    rdb.profiles[scene.tech_1] = "Marie Dupont"
    iid = db.seed_inspection(scene.org_a, scene.tech_1, status="completed", quality_passed=True,
                             detector_model_id=model_id, detector_version="yolov8s-v1", blur_score=1500.5,
                             quality_warnings=[], completed_at="2026-12-21T12:36:22+00:00")
    db.add_image(iid, width=800, height=600)
    original = db.images[-1]
    rdb.blobs[(original["storage_bucket"], original["storage_path"])] = jpeg(800, 600)
    db.add_detection(iid, 0, 4, "crack", 0.9, (10, 20, 300, 200))
    db.add_detection(iid, 1, 0, "bird_drop", 0.4, (400, 100, 500, 180))
    rid = rdb.seed_report(iid)

    class C:
        pass

    c = C()
    c.iid, c.rid, c.original, c.model_id = iid, rid, original, model_id
    return c


def test_happy_path_uploads_a_pdf_and_marks_the_report_ready(db, rdb, scene, case):
    assert rs.generate(case.rid) is Outcome.COMPLETED
    path = f"{scene.org_a}/{case.iid}/report.pdf"
    assert rdb.uploads == [("results", path)]
    pdf = rdb.blobs[("results", path)]
    assert pdf.startswith(b"%PDF-")
    row = rdb.reports[case.rid]
    assert row["status"] == "ready" and row["storage_path"] == path and row["file_size_bytes"] == len(pdf)
    assert row["summary"]["defect_count"] == 2 and row["summary"]["by_class"] == {"crack": 1, "bird_drop": 1}
    assert "generated_at" in row["summary"]
    t = text_of(pdf)
    for expected in ("Solaire SA", "Marie Dupont", "Fissure", "Fiente d'oiseau (*)", "2 défauts détectés"):
        assert expected in t, expected
    assert len(PdfReader(io.BytesIO(pdf)).pages[0].images) == 1  # annotated photo


def test_reliable_classes_have_no_footnote_mark(db, rdb, scene, case):
    rs.generate(case.rid)
    pdf = rdb.blobs[("results", f"{scene.org_a}/{case.iid}/report.pdf")]
    t = text_of(pdf)
    assert "Fissure (*)" not in t


def test_malicious_organization_name_is_harmless(db, rdb, scene, case):
    rdb.org_names[scene.org_a] = "<img src='http://evil.test/x.png'/>"
    assert rs.generate(case.rid) is Outcome.COMPLETED
    t = text_of(rdb.blobs[("results", f"{scene.org_a}/{case.iid}/report.pdf")])
    assert "<img src='http://evil.test/x.png'/>" in t


def test_inspection_without_detections_gives_a_clean_report(db, rdb, scene, case):
    db.detections.clear()
    assert rs.generate(case.rid) is Outcome.COMPLETED
    assert "Aucun défaut détecté" in text_of(rdb.blobs[("results", f"{scene.org_a}/{case.iid}/report.pdf")])


def test_unknown_class_counts_as_a_defect(db, rdb, scene, case):
    db.detections.clear()
    db.add_detection(case.iid, 0, 9, "alien", 0.7)
    rs.generate(case.rid)
    assert "1 défaut détecté" in text_of(rdb.blobs[("results", f"{scene.org_a}/{case.iid}/report.pdf")])


def test_already_ready_or_unknown_report_is_skipped(db, rdb, case):
    rdb.reports[case.rid]["status"] = "ready"
    assert rs.generate(case.rid) is Outcome.SKIPPED
    assert rs.generate("00000000-0000-0000-0000-000000000000") is Outcome.SKIPPED
    assert rdb.uploads == []


def test_duplicate_delivery_generates_once(db, rdb, case):
    assert rs.generate(case.rid) is Outcome.COMPLETED
    assert rs.generate(case.rid) is Outcome.SKIPPED
    assert len(rdb.uploads) == 1


def test_missing_original_fails_for_good_with_a_safe_message(db, rdb, case):
    del rdb.blobs[(case.original["storage_bucket"], case.original["storage_path"])]
    assert rs.generate(case.rid) is Outcome.FAILED
    r = rdb.reports[case.rid]
    assert r["status"] == "failed" and r["error_code"] == "FILE_NOT_FOUND"
    assert case.original["storage_path"] not in r["error_message"]


def test_inspection_without_an_original_row_fails(db, rdb, case):
    db.images.clear()
    assert rs.generate(case.rid) is Outcome.FAILED


def test_corrupt_original_fails_for_good(db, rdb, case):
    rdb.blobs[(case.original["storage_bucket"], case.original["storage_path"])] = b"this is not a jpeg"
    assert rs.generate(case.rid) is Outcome.FAILED
    assert rdb.reports[case.rid]["error_code"] == "INVALID_IMAGE" and rdb.uploads == []


def test_unsupported_extension_is_refused_before_download(db, rdb, case):
    case.original["storage_path"] = "a/b/payload.exe"
    assert rs.generate(case.rid) is Outcome.FAILED


@pytest.mark.parametrize("error", [httpx.ConnectError("down"), RuntimeError("HTTP 500"),
                                   StorageApiError("boom", "x", 500)])
def test_download_trouble_is_retried(db, rdb, case, error):
    rdb.blobs[(case.original["storage_bucket"], case.original["storage_path"])] = error
    assert rs.generate(case.rid) is Outcome.RETRY
    r = rdb.reports[case.rid]
    assert r["status"] == "pending" and r["error_code"] == "STORAGE_UNAVAILABLE"
    assert "down" not in r["error_message"]


def test_upload_failure_is_retried_and_leaks_nothing(db, rdb, case):
    rdb.upload_error = RuntimeError("bucket key=SECRET-123")
    assert rs.generate(case.rid) is Outcome.RETRY
    assert "SECRET" not in rdb.reports[case.rid]["error_message"]


def test_retries_stop_after_max_attempts(db, rdb, case):
    rdb.upload_error = RuntimeError("x")
    outcomes = [rs.generate(case.rid) for _ in range(6)]
    assert outcomes[:2] == [Outcome.RETRY, Outcome.RETRY] and outcomes[2] is Outcome.FAILED
    assert outcomes[3:] == [Outcome.SKIPPED] * 3
    assert rdb.reports[case.rid]["status"] == "failed" and rdb.reports[case.rid]["attempts"] == 3


def test_a_later_attempt_succeeds_after_a_storage_blip(db, rdb, case):
    rdb.upload_error = RuntimeError("blip")
    assert rs.generate(case.rid) is Outcome.RETRY
    rdb.upload_error = None
    assert rs.generate(case.rid) is Outcome.COMPLETED and rdb.reports[case.rid]["status"] == "ready"


def test_unexpected_crash_is_retried_without_leaking_details(db, rdb, case, monkeypatch):
    monkeypatch.setattr(rs, "build_pdf", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("/srv/secret boom")))
    assert rs.generate(case.rid) is Outcome.RETRY
    m = rdb.reports[case.rid]["error_message"]
    assert "secret" not in m and "boom" not in m


def test_database_error_while_saving_is_retried(db, rdb, case):
    from postgrest.exceptions import APIError

    rdb.complete_error = APIError({"code": "XX000", "message": "db exploded: secret-detail"})
    assert rs.generate(case.rid) is Outcome.RETRY
    assert "secret" not in rdb.reports[case.rid]["error_message"]


def test_temp_folder_is_always_removed(db, rdb, case, monkeypatch):
    seen = []
    real = rs.annotate_image

    def spy(path, *a, **k):
        seen.append(os.path.dirname(path))
        return real(path, *a, **k)

    monkeypatch.setattr(rs, "annotate_image", spy)
    rs.generate(case.rid)
    assert seen and not os.path.exists(seen[0])
    # ...and also when it fails
    rdb.reports[case.rid].update(status="pending", attempts=0)
    monkeypatch.setattr(rs, "build_pdf", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("x")))
    rs.generate(case.rid)
    assert not os.path.exists(seen[-1])


def test_local_file_name_never_comes_from_the_storage_path(db, rdb, case, monkeypatch):
    case.original["storage_path"] = "aaa/bbb/..%2F..%2Fevil name; rm -rf.jpg"
    rdb.blobs[(case.original["storage_bucket"], case.original["storage_path"])] = jpeg(800, 600)
    names = []
    real = rs.annotate_image
    monkeypatch.setattr(rs, "annotate_image", lambda p, *a, **k: (names.append(os.path.basename(p)), real(p, *a, **k))[1])
    assert rs.generate(case.rid) is Outcome.COMPLETED and names == ["original.jpg"]


# ----------------------------------------------------------------- sweeper
def test_sweep_resends_stale_reports_and_closes_exhausted_ones(monkeypatch):
    from app.repositories import report_repo
    from app.services import queue

    ids = [uid(), uid()]
    monkeypatch.setattr(report_repo, "fail_exhausted", lambda **k: 1)
    monkeypatch.setattr(report_repo, "list_stale", lambda **k: ids)
    sent = []
    monkeypatch.setattr(queue, "enqueue_report", lambda r: sent.append(str(r)))
    assert rs.sweep() == 2 and sent == ids
