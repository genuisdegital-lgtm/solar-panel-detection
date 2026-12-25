from fastapi import APIRouter, Depends

from app.schemas.organization import OrganizationCreate, OrganizationOut
from app.schemas.user import CurrentUser
from app.security.auth import get_current_user
from app.services import organization_service

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.post("", response_model=OrganizationOut, status_code=201, summary="Create an organization")
def create_organization(
    body: OrganizationCreate,
    user: CurrentUser = Depends(get_current_user),
) -> OrganizationOut:
    """The caller becomes the first manager of the new organization."""
    return organization_service.create(body, user)
