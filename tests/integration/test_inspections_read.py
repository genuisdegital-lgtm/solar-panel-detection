import pytest

from tests.fakes import uid

URL = "/api/v1/inspections"


@pytest.fixture
def populated(db, scene):
    """org A: 2 inspections by tech_1, 1 by tech_2.  org B: 1 by its manager."""
    ids = {
        "t1_old": db.seed_inspection(scene.org_a, scene.tech_1),
        "t1_new": db.seed_inspection(scene.org_a, scene.tech_1, status="completed",
                                     completed_at="2026-12-19T13:00:00+00:00"),
        "t2": db.seed_inspection(scene.org_a, scene.tech_2),
        "b": db.seed_inspection(scene.org_b, scene.manager_b),
    }
    for inspection_id in ids.values():
        db.add_image(inspection_id)
    return ids


# --------------------------------------------------------------------- list
def test_technician_lists_only_their_own(client, scene, login, populated):
    r = client.get(URL, params={"organization_id": scene.org_a}, headers=login(scene.tech_1))
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 2
    assert {i["id"] for i in body["items"]} == {populated["t1_old"], populated["t1_new"]}


def test_manager_lists_the_whole_organization_but_not_other_orgs(client, scene, login, populated):
    r = client.get(URL, params={"organization_id": scene.org_a}, headers=login(scene.manager_a))
    ids = {i["id"] for i in r.json()["items"]}
    assert ids == {populated["t1_old"], populated["t1_new"], populated["t2"]}
    assert populated["b"] not in ids


def test_newest_first(client, scene, login, populated):
    r = client.get(URL, params={"organization_id": scene.org_a}, headers=login(scene.manager_a))
    assert [i["id"] for i in r.json()["items"]][0] == populated["t2"]  # created last in org A


def test_list_for_non_member_is_403(client, scene, login, populated):
    r = client.get(URL, params={"organization_id": scene.org_a}, headers=login(scene.manager_b))
    assert r.status_code == 403


def test_list_requires_organization_id_and_token(client, scene, login, populated):
    assert client.get(URL, headers=login(scene.tech_1)).status_code == 422
    assert client.get(URL, params={"organization_id": scene.org_a}).status_code == 401


def test_pagination(client, scene, login, populated):
    r = client.get(URL, params={"organization_id": scene.org_a, "limit": 2, "offset": 2},
                   headers=login(scene.manager_a))
    body = r.json()
    assert (body["total"], body["limit"], body["offset"], len(body["items"])) == (3, 2, 2, 1)


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 101}, {"offset": -1}, {"status": "bogus"}])
def test_invalid_list_parameters_are_422(client, scene, login, populated, params):
    r = client.get(URL, params={"organization_id": scene.org_a, **params}, headers=login(scene.manager_a))
    assert r.status_code == 422


def test_status_filter(client, scene, login, populated):
    r = client.get(URL, params={"organization_id": scene.org_a, "status": "completed"},
                   headers=login(scene.manager_a))
    assert [i["id"] for i in r.json()["items"]] == [populated["t1_new"]]


def test_list_items_do_not_carry_detail_fields(client, scene, login, populated):
    item = client.get(URL, params={"organization_id": scene.org_a},
                      headers=login(scene.manager_a)).json()["items"][0]
    assert "detections" not in item and "idempotency_key" not in item


# ------------------------------------------------------------------- detail
def test_owner_reads_their_inspection(client, scene, login, populated):
    r = client.get(f"{URL}/{populated['t1_old']}", headers=login(scene.tech_1))
    assert r.status_code == 200
    assert r.json()["id"] == populated["t1_old"]


def test_manager_reads_a_technicians_inspection(client, scene, login, populated):
    assert client.get(f"{URL}/{populated['t2']}", headers=login(scene.manager_a)).status_code == 200


def test_technician_cannot_read_a_colleagues_inspection(client, scene, login, populated):
    r = client.get(f"{URL}/{populated['t2']}", headers=login(scene.tech_1))
    assert r.status_code == 404  # 404, not 403: existence is not revealed


def test_other_organization_cannot_read_it(client, scene, login, populated):
    for user in (scene.manager_b, scene.outsider):
        assert client.get(f"{URL}/{populated['t1_old']}", headers=login(user)).status_code == 404


def test_unknown_id_is_404_and_invalid_id_is_422(client, scene, login):
    assert client.get(f"{URL}/{uid()}", headers=login(scene.tech_1)).status_code == 404
    assert client.get(f"{URL}/not-a-uuid", headers=login(scene.tech_1)).status_code == 422


def test_detail_without_token_is_401(client, populated):
    assert client.get(f"{URL}/{populated['t1_old']}").status_code == 401


def test_detail_splits_defects_from_healthy_classes(client, db, scene, login):
    model_id = uid()
    db.classes[model_id] = [
        {"class_id": 0, "class_name": "bird_drop", "label_fr": "Fientes d'oiseaux", "is_defect": True},
        {"class_id": 1, "class_name": "clean", "label_fr": "Panneau propre", "is_defect": False},
        {"class_id": 4, "class_name": "crack", "label_fr": "Fissure", "is_defect": True},
    ]
    inspection_id = db.seed_inspection(
        scene.org_a, scene.tech_1, status="completed", detector_model_id=model_id,
        detector_version="yolov8s-v1", completed_at="2026-12-19T13:00:00+00:00")
    db.add_detection(inspection_id, 0, 0, "bird_drop", 0.8, bbox=(10, 20, 110, 220))
    db.add_detection(inspection_id, 1, 1, "clean", 0.95)
    db.add_detection(inspection_id, 2, 4, "crack", 0.7)
    db.add_detection(inspection_id, 3, 9, "never_seen_class", 0.6)  # unknown to the registry
    db.anomalies.append({"inspection_id": inspection_id, "region_index": 0, "score": 0.71,
                         "x1": 5, "y1": 6, "x2": 50, "y2": 60})
    db.add_image(inspection_id, width=4000, height=3000)

    body = client.get(f"{URL}/{inspection_id}", headers=login(scene.tech_1)).json()

    by_name = {d["class_name"]: d for d in body["detections"]}
    assert by_name["bird_drop"]["bbox"] == [10, 20, 110, 220]
    assert by_name["bird_drop"]["label_fr"] == "Fientes d'oiseaux"
    assert by_name["clean"]["is_defect"] is False
    assert by_name["crack"]["is_defect"] is True
    # an unknown class is counted as a defect: never hide a possible problem
    assert by_name["never_seen_class"]["is_defect"] is True
    assert body["defect_count"] == 3  # bird_drop + crack + unknown, NOT clean
    assert body["anomalies"] == [{"index": 0, "score": 0.71, "bbox": [5, 6, 50, 60]}]
    assert body["images"][0]["width"] == 4000
    assert body["detector_version"] == "yolov8s-v1"


def test_quality_failure_means_retake(client, db, scene, login):
    inspection_id = db.seed_inspection(
        scene.org_a, scene.tech_1, status="completed", quality_passed=False,
        quality_warnings=["IMAGE_TOO_BLURRY"], blur_score=18.4,
        completed_at="2026-12-19T13:00:00+00:00")
    body = client.get(f"{URL}/{inspection_id}", headers=login(scene.tech_1)).json()
    assert body["needs_retake"] is True
    assert body["status"] == "completed"  # not 'failed': the system worked, the photo is bad
    assert body["quality_warnings"] == ["IMAGE_TOO_BLURRY"]


def test_failed_inspection_exposes_code_and_message(client, db, scene, login):
    inspection_id = db.seed_inspection(
        scene.org_a, scene.tech_1, status="failed", error_code="INVALID_IMAGE",
        error_message="The image could not be read")
    body = client.get(f"{URL}/{inspection_id}", headers=login(scene.tech_1)).json()
    assert (body["status"], body["error_code"], body["needs_retake"]) == ("failed", "INVALID_IMAGE", False)


def test_null_quality_warnings_become_an_empty_list(client, db, scene, login):
    inspection_id = db.seed_inspection(scene.org_a, scene.tech_1, quality_warnings=None)
    body = client.get(f"{URL}/{inspection_id}", headers=login(scene.tech_1)).json()
    assert body["quality_warnings"] == []


# ------------------------------------------------------------------- images
def test_signed_images_for_the_owner(client, db, scene, login, populated):
    db.add_image(populated["t1_old"], kind="processed", bucket="processed",
                 path=f"{scene.org_a}/{populated['t1_old']}/overlay.png")
    r = client.get(f"{URL}/{populated['t1_old']}/images", headers=login(scene.tech_1))
    assert r.status_code == 200
    assert r.headers["cache-control"] == "no-store"
    kinds = {i["kind"]: i for i in r.json()}
    assert set(kinds) == {"original", "processed"}
    assert kinds["original"]["url"].startswith("https://signed.test/originals/")
    assert kinds["original"]["expires_in"] == 600


def test_signed_images_are_hidden_from_others(client, scene, login, populated):
    assert client.get(f"{URL}/{populated['t2']}/images", headers=login(scene.tech_1)).status_code == 404
    assert client.get(f"{URL}/{populated['t1_old']}/images", headers=login(scene.manager_b)).status_code == 404
    assert client.get(f"{URL}/{populated['t1_old']}/images").status_code == 401


def test_signed_images_empty_when_no_image(client, db, scene, login):
    inspection_id = db.seed_inspection(scene.org_a, scene.tech_1)
    assert client.get(f"{URL}/{inspection_id}/images", headers=login(scene.tech_1)).json() == []
