"""POST/GET /inspections/{id}/report and /report/download."""

import pytest

from tests.fakes import uid


def done(db, scene, user=None, **over):
    user = user or scene.tech_1
    return db.seed_inspection(scene.org_a, user, status="completed", quality_passed=True, **over)


def post(client, login, user, iid):
    return client.post(f"/api/v1/inspections/{iid}/report", headers=login(user))


def test_request_creates_a_pending_report_and_enqueues_it(client, db, rdb, scene, login):
    iid = done(db, scene)
    r = post(client, login, scene.tech_1, iid)
    assert r.status_code == 202
    body = r.json()
    assert body["status"] == "pending" and body["inspection_id"] == iid
    assert rdb.enqueued == [body["id"]]


def test_asking_twice_gives_the_same_report_and_enqueues_once(client, db, rdb, scene, login):
    iid = done(db, scene)
    a = post(client, login, scene.tech_1, iid).json()
    b = post(client, login, scene.tech_1, iid)
    assert b.status_code == 202 and b.json()["id"] == a["id"]
    assert len(rdb.enqueued) == 1


def test_ready_report_answers_200(client, db, rdb, scene, login):
    iid = done(db, scene)
    rdb.seed_report(iid, status="ready", storage_path="o/i/report.pdf", file_size_bytes=999)
    r = post(client, login, scene.tech_1, iid)
    assert r.status_code == 200 and r.json()["status"] == "ready" and rdb.enqueued == []


def test_failed_report_is_regenerated_on_request(client, db, rdb, scene, login):
    iid = done(db, scene)
    rid = rdb.seed_report(iid, status="failed", error_code="RENDER_FAILED", error_message="x")
    r = post(client, login, scene.tech_1, iid)
    assert r.status_code == 202 and r.json()["status"] == "pending" and r.json()["error_code"] is None
    assert rdb.enqueued == [rid]


@pytest.mark.parametrize("status", ["queued", "processing", "failed"])
def test_no_report_before_the_inspection_is_completed(client, db, rdb, scene, login, status):
    iid = db.seed_inspection(scene.org_a, scene.tech_1, status=status)
    r = post(client, login, scene.tech_1, iid)
    assert r.status_code == 409 and rdb.reports == {} and rdb.enqueued == []


def test_no_report_for_a_photo_to_retake(client, db, rdb, scene, login):
    iid = db.seed_inspection(scene.org_a, scene.tech_1, status="completed", quality_passed=False)
    r = post(client, login, scene.tech_1, iid)
    assert r.status_code == 409 and "retaken" in r.json()["detail"]


# ------------------------------------------------------------ permissions
def test_manager_can_request_a_technicians_report(client, db, rdb, scene, login):
    iid = done(db, scene, user=scene.tech_1)
    assert post(client, login, scene.manager_a, iid).status_code == 202


@pytest.mark.parametrize("who", ["tech_2", "manager_b", "outsider"])
def test_others_get_404_on_everything(client, db, rdb, scene, login, who):
    iid = done(db, scene, user=scene.tech_1)
    rdb.seed_report(iid, status="ready", storage_path="o/i/report.pdf")
    user = getattr(scene, who)
    h = login(user)
    base = f"/api/v1/inspections/{iid}/report"
    assert client.post(base, headers=h).status_code == 404
    assert client.get(base, headers=h).status_code == 404
    assert client.get(base + "/download", headers=h).status_code == 404


def test_unknown_inspection_is_404(client, db, rdb, scene, login):
    assert post(client, login, scene.manager_a, uid()).status_code == 404


def test_no_token_is_401(client, db, rdb, scene):
    iid = done(db, scene)
    for method in (client.post, client.get):
        assert method(f"/api/v1/inspections/{iid}/report").status_code == 401
    assert client.get(f"/api/v1/inspections/{iid}/report/download").status_code == 401


def test_invalid_uuid_is_422(client, scene, login):
    assert client.post("/api/v1/inspections/not-a-uuid/report", headers=login(scene.manager_a)).status_code == 422


# ----------------------------------------------------------------- status
def test_get_report_status(client, db, rdb, scene, login):
    iid = done(db, scene)
    rdb.seed_report(iid, status="processing")
    r = client.get(f"/api/v1/inspections/{iid}/report", headers=login(scene.tech_1))
    assert r.status_code == 200 and r.json()["status"] == "processing"
    assert "storage_path" not in r.json()  # internal location never exposed


def test_get_report_before_any_request_is_404(client, db, rdb, scene, login):
    iid = done(db, scene)
    assert client.get(f"/api/v1/inspections/{iid}/report", headers=login(scene.tech_1)).status_code == 404


def test_failed_report_shows_a_safe_message(client, db, rdb, scene, login):
    iid = done(db, scene)
    rdb.seed_report(iid, status="failed", error_code="RENDER_FAILED", error_message="Please try again.")
    j = client.get(f"/api/v1/inspections/{iid}/report", headers=login(scene.tech_1)).json()
    assert j["error_code"] == "RENDER_FAILED" and j["error_message"] == "Please try again."


# --------------------------------------------------------------- download
def test_download_link_for_a_ready_report(client, db, rdb, scene, login):
    iid = done(db, scene)
    rdb.seed_report(iid, status="ready", storage_path="org/ins/report.pdf")
    r = client.get(f"/api/v1/inspections/{iid}/report/download", headers=login(scene.tech_1))
    assert r.status_code == 200
    j = r.json()
    assert j["expires_in"] == 600 and j["filename"] == f"rapport-inspection-{iid[:8]}.pdf"
    assert "org/ins/report.pdf" in j["url"] and j["filename"] in j["url"]
    assert r.headers["cache-control"] == "no-store"


@pytest.mark.parametrize("status", ["pending", "processing", "failed"])
def test_download_before_ready_is_409(client, db, rdb, scene, login, status):
    iid = done(db, scene)
    rdb.seed_report(iid, status=status)
    assert client.get(f"/api/v1/inspections/{iid}/report/download", headers=login(scene.tech_1)).status_code == 409


def test_storage_failure_while_signing_is_502_without_details(client, db, rdb, scene, login, monkeypatch):
    from app.services import storage_service

    iid = done(db, scene)
    rdb.seed_report(iid, status="ready", storage_path="org/ins/report.pdf")

    def boom(*a):
        raise RuntimeError("secret-internal-detail")

    monkeypatch.setattr(storage_service, "signed_download_url", boom)
    r = client.get(f"/api/v1/inspections/{iid}/report/download", headers=login(scene.tech_1))
    assert r.status_code == 502 and "secret" not in r.text


def test_database_error_on_request_is_a_clean_500(jwks_client, db, rdb, scene, login, monkeypatch):
    from fastapi.testclient import TestClient
    from postgrest.exceptions import APIError

    from app.main import app
    from app.repositories import report_repo

    iid = done(db, scene)

    def boom(*a):
        raise APIError({"code": "XX000", "message": "db exploded: secret-detail"})

    monkeypatch.setattr(report_repo, "request", boom)
    r = TestClient(app, raise_server_exceptions=False).post(
        f"/api/v1/inspections/{iid}/report", headers=login(scene.tech_1))
    assert r.status_code == 500 and "secret" not in r.text
