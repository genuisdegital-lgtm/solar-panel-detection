import os

# Must be set BEFORE importing the app (settings are read at import time).
os.environ["SUPABASE_URL"] = "https://testproj.supabase.co"
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = "test-service-role-key-do-not-leak"
os.environ["SUPABASE_JWT_AUDIENCE"] = "authenticated"

import time  # noqa: E402
import uuid  # noqa: E402

import jwt  # noqa: E402
import pytest  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import ec  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from jwt import PyJWKClient  # noqa: E402
from jwt.algorithms import ECAlgorithm  # noqa: E402
from jwt.exceptions import PyJWKClientConnectionError  # noqa: E402

from app.main import app  # noqa: E402
from app.security import auth  # noqa: E402

ISSUER = "https://testproj.supabase.co/auth/v1"
AUDIENCE = "authenticated"
KID = "test-key-1"


def new_ec_key():
    return ec.generate_private_key(ec.SECP256R1())


class StubJWKClient(PyJWKClient):
    """The REAL PyJWKClient (kid matching, key parsing) with the HTTP call replaced."""

    def __init__(self, keys: dict[str, object]):
        super().__init__("https://testproj.supabase.co/auth/v1/.well-known/jwks.json")
        self.keys = keys  # kid -> private key (only the public part is published)
        self.down = False

    def fetch_data(self):
        if self.down:
            raise PyJWKClientConnectionError("simulated outage")
        jwks = []
        for kid, private_key in self.keys.items():
            jwk = ECAlgorithm.to_jwk(private_key.public_key(), as_dict=True)
            jwk.update({"kid": kid, "alg": "ES256", "use": "sig"})
            jwks.append(jwk)
        return {"keys": jwks}


@pytest.fixture
def signing_key():
    return new_ec_key()


@pytest.fixture
def jwks_client(signing_key, monkeypatch):
    stub = StubJWKClient({KID: signing_key})
    monkeypatch.setattr(auth, "_jwks_client", lambda: stub)
    return stub


@pytest.fixture
def client(jwks_client):
    return TestClient(app)


@pytest.fixture
def make_token(signing_key):
    """make_token(key=..., kid=..., algorithm=..., sub=None to drop a claim, ...)."""

    def _make(key=None, kid=KID, algorithm="ES256", **overrides):
        now = int(time.time())
        claims = {
            "sub": str(uuid.uuid4()),
            "email": "tech@example.com",
            "aud": AUDIENCE,
            "iss": ISSUER,
            "iat": now,
            "exp": now + 3600,
            "role": "authenticated",
        }
        claims.update(overrides)
        claims = {k: v for k, v in claims.items() if v is not None}
        headers = {"kid": kid} if kid else {}
        return jwt.encode(
            claims,
            key if key is not None else signing_key,
            algorithm=algorithm,
            headers=headers,
        )

    return _make


@pytest.fixture
def bearer():
    return lambda token: {"Authorization": f"Bearer {token}"}
