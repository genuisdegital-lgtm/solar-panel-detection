"""Translate database errors into clean HTTP errors."""

from fastapi import HTTPException, status
from postgrest.exceptions import APIError

# Postgres error codes we expect from the SQL functions (migration 006).
_MAPPING = {
    "23505": (status.HTTP_409_CONFLICT, "This image is already attached to another inspection"),
    "23503": (422, "A referenced item does not exist in this organization"),
    "42501": (status.HTTP_403_FORBIDDEN, "You do not have access to this organization"),
    "22023": (422, "Invalid value"),
}


def http_error_from_db(exc: APIError) -> HTTPException | None:
    """Return the matching HTTPException, or None if the error is unexpected
    (the caller must re-raise it: it will become a 500 and be logged)."""
    mapped = _MAPPING.get(exc.code or "")
    if mapped is None:
        return None
    return HTTPException(status_code=mapped[0], detail=mapped[1])
