"""Verify the Supabase access token (JWT) sent by React.

Your project signs tokens with an asymmetric key (ECC P-256 -> ES256).
We verify the signature with the PUBLIC keys published by Supabase (JWKS),
so there is no shared secret to protect or leak.
"""

import logging
from functools import lru_cache
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError

from app.core.config import get_settings
from app.schemas.user import CurrentUser

logger = logging.getLogger(__name__)

# auto_error=False: we raise our own 401 (FastAPI's default would be 403 here).
bearer_scheme = HTTPBearer(auto_error=False)

# Only ES256 is accepted. Never let the token choose its own algorithm
# (otherwise an attacker could sign with HS256 using the public key).
ALLOWED_ALGORITHMS = ["ES256"]


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or missing authentication token",
        headers={"WWW-Authenticate": "Bearer"},
    )


@lru_cache
def _jwks_client() -> PyJWKClient:
    # Keys are cached; an unknown `kid` (key rotation) triggers one refresh.
    return PyJWKClient(
        get_settings().jwks_url,
        cache_keys=True,
        lifespan=600,
        timeout=5,
    )


def decode_token(token: str) -> dict:
    """Return the verified claims, or raise 401 (invalid) / 503 (Supabase unreachable)."""
    settings = get_settings()
    try:
        signing_key = _jwks_client().get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            signing_key.key,
            algorithms=ALLOWED_ALGORITHMS,
            audience=settings.supabase_jwt_audience,
            issuer=settings.supabase_issuer,
            leeway=settings.jwt_leeway_seconds,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except PyJWKClientConnectionError:
        # Must be caught BEFORE the generic PyJWTError (it is a subclass).
        logger.error("Cannot reach the Supabase JWKS endpoint")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service temporarily unavailable",
        )
    except jwt.PyJWTError as exc:
        # Log the reason (never the token); tell the client nothing specific.
        logger.warning("Rejected token: %s", type(exc).__name__)
        raise _unauthorized()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> CurrentUser:
    """FastAPI dependency: the authenticated user, or 401.

    Declared with `def` (not `async def`) on purpose: the JWKS fetch is a
    blocking call, so FastAPI runs it in a worker thread.
    """
    if credentials is None or not credentials.credentials:
        raise _unauthorized()

    claims = decode_token(credentials.credentials)

    try:
        user_id = UUID(claims["sub"])
    except (KeyError, ValueError):
        raise _unauthorized()

    return CurrentUser(id=user_id, email=claims.get("email"))
