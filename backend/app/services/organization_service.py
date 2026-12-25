from fastapi import HTTPException
from postgrest.exceptions import APIError

from app.core.errors import http_error_from_db
from app.repositories import organization_repo
from app.schemas.organization import OrganizationCreate, OrganizationOut
from app.schemas.user import CurrentUser, OrgRole


def create(body: OrganizationCreate, user: CurrentUser) -> OrganizationOut:
    """Create an organization; the caller becomes its first manager."""
    try:
        organization_id = organization_repo.create(body.name, user.id)
    except APIError as exc:
        http_exc: HTTPException | None = http_error_from_db(exc)
        if http_exc is None:
            raise
        raise http_exc from exc
    return OrganizationOut(id=organization_id, name=body.name, role=OrgRole.manager)
