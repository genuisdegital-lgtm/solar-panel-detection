import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.main import app
from app.repositories import organization_repo

URL = "/api/v1/organizations"


def test_creator_becomes_manager(client, db, scene, login):
    user = scene.outsider
    r = client.post(URL, json={"name": "  Acme Solar  "}, headers=login(user))
    assert r.status_code == 201
    body = r.json()
    assert (body["name"], body["role"]) == ("Acme Solar", "manager")
    assert db.members[(body["id"], user)] == "manager"
    # and /me now lists it
    me = client.get("/api/v1/me", headers=login(user)).json()
    assert [m["organization_id"] for m in me["memberships"]] == [body["id"]]


@pytest.mark.parametrize("payload", [{}, {"name": ""}, {"name": "   "}, {"name": "x" * 121},
                                     {"name": "ok", "role": "manager"}])
def test_invalid_payloads_are_422(client, scene, login, payload):
    assert client.post(URL, json=payload, headers=login(scene.outsider)).status_code == 422


def test_no_token_is_401(client):
    assert client.post(URL, json={"name": "x"}).status_code == 401


def test_database_validation_error_becomes_422(client, scene, login, monkeypatch):
    def boom(name, user_id):
        raise APIError({"code": "22023", "message": "bad name"})

    monkeypatch.setattr(organization_repo, "create", boom)
    assert client.post(URL, json={"name": "x"}, headers=login(scene.outsider)).status_code == 422


def test_unexpected_database_error_is_a_clean_500(jwks_client, scene, login, monkeypatch):
    def boom(name, user_id):
        raise APIError({"code": "XX000", "message": "secret internals"})

    monkeypatch.setattr(organization_repo, "create", boom)
    r = TestClient(app, raise_server_exceptions=False).post(
        URL, json={"name": "x"}, headers=login(scene.outsider))
    assert r.status_code == 500
    assert "secret internals" not in r.text  # internals never reach the client
