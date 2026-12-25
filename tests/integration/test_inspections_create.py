import pytest
from storage3.exceptions import StorageApiError

from tests.fakes import HTML_HEAD, JPEG_HEAD, PNG_HEAD, uid

URL = "/api/v1/inspections"


def body(scene, user=None, **overrides):
    user = user or scene.tech_1
    data = {
        "organization_id": scene.org_a,
        "storage_path": scene.path(scene.org_a, user),
    }
    data.update(overrides)
    return data


@pytest.fixture
def uploaded(db, scene):
    """tech_1 has uploaded a valid JPEG."""
    db.add_file(scene.path(scene.org_a, scene.tech_1))


# ---------------------------------------------------------------- happy path
def test_create_returns_201_queued_and_enqueues(client, db, scene, login, uploaded):
    r = client.post(URL, json=body(scene), headers=login(scene.tech_1))
    assert r.status_code == 201
    out = r.json()
    assert out["status"] == "queued"
    assert out["organization_id"] == scene.org_a
    assert out["created_by"] == scene.tech_1
    assert out["needs_retake"] is False
    assert db.enqueued == [out["id"]]
    # the original image is recorded with the REAL type read from the file
    assert db.images[0]["mime_type"] == "image/jpeg"
    assert db.images[0]["size_bytes"] == 5000


def test_png_is_accepted(client, db, scene, login):
    path = scene.path(scene.org_a, scene.tech_1, "scan.png")
    db.add_file(path, head=PNG_HEAD)
    r = client.post(URL, json=body(scene, storage_path=path), headers=login(scene.tech_1))
    assert r.status_code == 201
    assert db.images[0]["mime_type"] == "image/png"


def test_response_does_not_expose_internal_fields(client, scene, login, uploaded):
    r = client.post(URL, json=body(scene, idempotency_key="key-12345678"), headers=login(scene.tech_1))
    assert "idempotency_key" not in r.json()
    assert "attempts" not in r.json()


def test_panel_of_the_same_organization_is_accepted(client, db, scene, login, uploaded):
    panel = db.add_panel(scene.org_a)
    r = client.post(URL, json=body(scene, panel_id=panel), headers=login(scene.tech_1))
    assert r.status_code == 201
    assert r.json()["panel_id"] == panel


# ------------------------------------------------------------- idempotency
def test_same_idempotency_key_returns_200_and_does_not_enqueue_twice(client, db, scene, login, uploaded):
    payload = body(scene, idempotency_key="retry-key-0001")
    first = client.post(URL, json=payload, headers=login(scene.tech_1))
    second = client.post(URL, json=payload, headers=login(scene.tech_1))
    assert (first.status_code, second.status_code) == (201, 200)
    assert second.json()["id"] == first.json()["id"]
    assert len(db.inspections) == 1
    assert db.enqueued == [first.json()["id"]]


def test_replay_does_not_hit_storage_again(client, db, scene, login, uploaded):
    payload = body(scene, idempotency_key="retry-key-0002")
    client.post(URL, json=payload, headers=login(scene.tech_1))
    calls_after_first = db.storage_calls
    client.post(URL, json=payload, headers=login(scene.tech_1))
    assert db.storage_calls == calls_after_first


def test_idempotency_keys_are_per_user(client, db, scene, login, uploaded):
    """Technician 2 must NOT receive technician 1's inspection by reusing the key."""
    db.add_file(scene.path(scene.org_a, scene.tech_2))
    key = "shared-key-0001"
    r1 = client.post(URL, json=body(scene, idempotency_key=key), headers=login(scene.tech_1))
    r2 = client.post(URL, json=body(scene, user=scene.tech_2, idempotency_key=key),
                     headers=login(scene.tech_2))
    assert (r1.status_code, r2.status_code) == (201, 201)
    assert r1.json()["id"] != r2.json()["id"]
    assert r2.json()["created_by"] == scene.tech_2


@pytest.mark.parametrize("key", ["short", "x" * 129])
def test_idempotency_key_length_is_validated(client, scene, login, uploaded, key):
    r = client.post(URL, json=body(scene, idempotency_key=key), headers=login(scene.tech_1))
    assert r.status_code == 422


# -------------------------------------------------------------- permissions
def test_no_token_is_401(client, scene):
    assert client.post(URL, json=body(scene)).status_code == 401


def test_non_member_is_403_and_nothing_is_created(client, db, scene, login):
    db.add_file(scene.path(scene.org_a, scene.outsider))
    r = client.post(URL, json=body(scene, user=scene.outsider), headers=login(scene.outsider))
    assert r.status_code == 403
    assert db.inspections == {} and db.enqueued == []


def test_member_of_org_b_cannot_create_in_org_a(client, db, scene, login):
    db.add_file(scene.path(scene.org_a, scene.manager_b))
    r = client.post(URL, json=body(scene, user=scene.manager_b), headers=login(scene.manager_b))
    assert r.status_code == 403


# ------------------------------------------------------------------- paths
def test_path_in_another_users_folder_is_422(client, db, scene, login):
    stolen = scene.path(scene.org_a, scene.tech_2)
    db.add_file(stolen)
    r = client.post(URL, json=body(scene, storage_path=stolen), headers=login(scene.tech_1))
    assert r.status_code == 422
    assert db.inspections == {}


def test_path_in_another_organization_is_422(client, db, scene, login):
    foreign = scene.path(scene.org_b, scene.tech_1)
    db.add_file(foreign)
    r = client.post(URL, json=body(scene, storage_path=foreign), headers=login(scene.tech_1))
    assert r.status_code == 422


@pytest.mark.parametrize(
    "name",
    ["../x.jpg", "a..b.jpg", "photo.gif", "photo.jpg.exe", "my photo.jpg", "photo", ".jpg", "a/b.jpg"],
)
def test_unsafe_or_unsupported_file_names_are_422(client, scene, login, name):
    path = scene.path(scene.org_a, scene.tech_1, name)
    r = client.post(URL, json=body(scene, storage_path=path), headers=login(scene.tech_1))
    assert r.status_code == 422


def test_absolute_or_foreign_style_paths_are_422(client, scene, login):
    for path in ["/etc/passwd.jpg", "https://evil.test/x.jpg", f"{uid()}/{uid()}/x.jpg"]:
        r = client.post(URL, json=body(scene, storage_path=path), headers=login(scene.tech_1))
        assert r.status_code == 422, path


# ------------------------------------------------------------- file checks
def test_file_not_uploaded_is_404(client, scene, login):
    r = client.post(URL, json=body(scene), headers=login(scene.tech_1))
    assert r.status_code == 404
    assert "Upload it first" in r.json()["detail"]


def test_html_renamed_to_jpg_is_rejected_by_magic_bytes(client, db, scene, login):
    db.add_file(scene.path(scene.org_a, scene.tech_1), head=HTML_HEAD)
    r = client.post(URL, json=body(scene), headers=login(scene.tech_1))
    assert r.status_code == 422
    assert "not a valid JPEG or PNG" in r.json()["detail"]


def test_png_content_with_jpg_extension_is_rejected(client, db, scene, login):
    db.add_file(scene.path(scene.org_a, scene.tech_1), head=PNG_HEAD)
    r = client.post(URL, json=body(scene), headers=login(scene.tech_1))
    assert r.status_code == 422
    assert "does not match" in r.json()["detail"]


def test_tiny_file_is_422(client, db, scene, login):
    db.add_file(scene.path(scene.org_a, scene.tech_1), size=10)
    assert client.post(URL, json=body(scene), headers=login(scene.tech_1)).status_code == 422


def test_huge_file_is_413(client, db, scene, login):
    db.add_file(scene.path(scene.org_a, scene.tech_1), size=60 * 1024 * 1024)
    assert client.post(URL, json=body(scene), headers=login(scene.tech_1)).status_code == 413


def test_storage_outage_is_502_not_500(client, db, scene, login, uploaded):
    db.storage_error = StorageApiError("boom", "Internal", 500)
    r = client.post(URL, json=body(scene), headers=login(scene.tech_1))
    assert r.status_code == 502
    assert db.inspections == {}


# ------------------------------------------------------------- other rules
def test_panel_of_another_organization_is_422(client, db, scene, login, uploaded):
    foreign_panel = db.add_panel(scene.org_b)
    r = client.post(URL, json=body(scene, panel_id=foreign_panel), headers=login(scene.tech_1))
    assert r.status_code == 422
    assert db.inspections == {}


def test_same_image_cannot_be_used_twice_409(client, db, scene, login, uploaded):
    first = client.post(URL, json=body(scene, idempotency_key="key-aaaaaaaa"), headers=login(scene.tech_1))
    second = client.post(URL, json=body(scene, idempotency_key="key-bbbbbbbb"), headers=login(scene.tech_1))
    assert (first.status_code, second.status_code) == (201, 409)
    assert len(db.inspections) == 1


@pytest.mark.parametrize("extra", [{"status": "completed"}, {"created_by": uid()}, {"anomaly_score": 1}])
def test_unknown_fields_are_rejected(client, scene, login, uploaded, extra):
    r = client.post(URL, json=body(scene, **extra), headers=login(scene.tech_1))
    assert r.status_code == 422


@pytest.mark.parametrize("missing", ["organization_id", "storage_path"])
def test_required_fields(client, scene, login, missing):
    payload = body(scene)
    del payload[missing]
    assert client.post(URL, json=payload, headers=login(scene.tech_1)).status_code == 422
