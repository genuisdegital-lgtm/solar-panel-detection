"""Gate of phase 2: a valid token returns the user, anything else is rejected."""

import time
import uuid

import pytest

from app.repositories import membership_repo
from tests.conftest import ISSUER, KID, new_ec_key


@pytest.fixture(autouse=True)
def no_memberships(monkeypatch):
    # /me also lists memberships; here we only test authentication.
    monkeypatch.setattr(membership_repo, "list_for_user", lambda user_id: [])


def test_health_is_public(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_no_token_returns_401(client):
    r = client.get("/api/v1/me")
    assert r.status_code == 401
    assert r.headers["www-authenticate"] == "Bearer"


def test_valid_token_returns_the_user(client, make_token, bearer):
    user_id = str(uuid.uuid4())
    r = client.get("/api/v1/me", headers=bearer(make_token(sub=user_id, email="a@b.com")))
    assert r.status_code == 200
    body = r.json()
    assert body["id"] == user_id
    assert body["email"] == "a@b.com"
    assert body["memberships"] == []


def test_wrong_scheme_returns_401(client, make_token):
    r = client.get("/api/v1/me", headers={"Authorization": f"Basic {make_token()}"})
    assert r.status_code == 401


def test_garbage_token_returns_401(client, bearer):
    assert client.get("/api/v1/me", headers=bearer("not-a-jwt")).status_code == 401


def test_expired_token_returns_401(client, make_token, bearer):
    token = make_token(exp=int(time.time()) - 3600)
    assert client.get("/api/v1/me", headers=bearer(token)).status_code == 401


def test_small_clock_skew_is_tolerated(client, make_token, bearer):
    token = make_token(exp=int(time.time()) - 3)  # within the 10 s leeway
    assert client.get("/api/v1/me", headers=bearer(token)).status_code == 200


def test_wrong_audience_returns_401(client, make_token, bearer):
    token = make_token(aud="some-other-app")
    assert client.get("/api/v1/me", headers=bearer(token)).status_code == 401


def test_wrong_issuer_returns_401(client, make_token, bearer):
    token = make_token(iss="https://evil.supabase.co/auth/v1")
    assert client.get("/api/v1/me", headers=bearer(token)).status_code == 401


def test_token_signed_with_another_key_returns_401(client, make_token, bearer):
    forged = make_token(key=new_ec_key())  # same kid, different private key
    assert client.get("/api/v1/me", headers=bearer(forged)).status_code == 401


def test_unknown_kid_returns_401(client, make_token, bearer):
    token = make_token(kid="unknown-key")
    assert client.get("/api/v1/me", headers=bearer(token)).status_code == 401


def test_missing_kid_returns_401(client, make_token, bearer):
    token = make_token(kid=None)
    assert client.get("/api/v1/me", headers=bearer(token)).status_code == 401


def test_hs256_token_is_rejected(client, make_token, bearer):
    # Algorithm-confusion attempt: the token picks a weaker algorithm.
    token = make_token(key="a-shared-secret-of-sufficient-length-32b", algorithm="HS256")
    assert client.get("/api/v1/me", headers=bearer(token)).status_code == 401


def test_alg_none_token_is_rejected(client, make_token, bearer):
    token = make_token(key="", algorithm="none")
    assert client.get("/api/v1/me", headers=bearer(token)).status_code == 401


@pytest.mark.parametrize("claim", ["exp", "sub", "aud", "iss"])
def test_missing_required_claim_returns_401(client, make_token, bearer, claim):
    token = make_token(**{claim: None})
    assert client.get("/api/v1/me", headers=bearer(token)).status_code == 401


def test_non_uuid_subject_returns_401(client, make_token, bearer):
    token = make_token(sub="not-a-uuid")
    assert client.get("/api/v1/me", headers=bearer(token)).status_code == 401


def test_jwks_outage_returns_503_not_401(client, jwks_client, make_token, bearer):
    # A Supabase outage must not look like "your token is bad".
    jwks_client.down = True
    r = client.get("/api/v1/me", headers=bearer(make_token()))
    assert r.status_code == 503


def test_issuer_constant_matches_settings():
    from app.core.config import get_settings

    assert get_settings().supabase_issuer == ISSUER
    assert KID  # fixture sanity
