import uuid

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.repositories import membership_repo
from app.security.permissions import require_org_manager

ORG = uuid.uuid4()


def test_member_gets_their_role(client, make_token, bearer, monkeypatch):
    monkeypatch.setattr(membership_repo, "get_role", lambda u, o: "technician")
    r = client.get(f"/api/v1/organizations/{ORG}/membership", headers=bearer(make_token()))
    assert r.status_code == 200
    assert r.json() == {"organization_id": str(ORG), "role": "technician"}


def test_non_member_gets_403(client, make_token, bearer, monkeypatch):
    monkeypatch.setattr(membership_repo, "get_role", lambda u, o: None)
    r = client.get(f"/api/v1/organizations/{ORG}/membership", headers=bearer(make_token()))
    assert r.status_code == 403


def test_role_lookup_uses_the_token_user_not_client_input(client, make_token, bearer, monkeypatch):
    calls = []
    monkeypatch.setattr(
        membership_repo, "get_role", lambda u, o: calls.append((str(u), str(o))) or "manager"
    )
    user_id = str(uuid.uuid4())
    client.get(
        f"/api/v1/organizations/{ORG}/membership?user_id={uuid.uuid4()}",
        headers=bearer(make_token(sub=user_id)),
    )
    assert calls == [(user_id, str(ORG))]


def test_no_token_is_401_and_never_touches_the_database(client, monkeypatch):
    def boom(u, o):
        raise AssertionError("database must not be queried without authentication")

    monkeypatch.setattr(membership_repo, "get_role", boom)
    assert client.get(f"/api/v1/organizations/{ORG}/membership").status_code == 401


def test_invalid_organization_id_is_422(client, make_token, bearer):
    r = client.get("/api/v1/organizations/not-a-uuid/membership", headers=bearer(make_token()))
    assert r.status_code == 422


@pytest.fixture
def manager_only_client(jwks_client):
    mini = FastAPI()

    @mini.get("/orgs/{organization_id}/admin")
    def admin(membership=Depends(require_org_manager)):
        return {"role": membership.role}

    return TestClient(mini)


@pytest.mark.parametrize(
    "db_role, expected_status",
    [("manager", 200), ("technician", 403), (None, 403)],
)
def test_manager_only_endpoint(
    manager_only_client, make_token, bearer, monkeypatch, db_role, expected_status
):
    monkeypatch.setattr(membership_repo, "get_role", lambda u, o: db_role)
    r = manager_only_client.get(f"/orgs/{ORG}/admin", headers=bearer(make_token()))
    assert r.status_code == expected_status
