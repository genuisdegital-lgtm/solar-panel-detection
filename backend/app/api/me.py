from fastapi import APIRouter, Depends

from app.schemas.user import CurrentUser, MeOut, OrgMembership
from app.security.auth import get_current_user
from app.security.permissions import require_org_member
from app.services import user_service

router = APIRouter(tags=["me"])


@router.get("/me", response_model=MeOut)
def read_me(user: CurrentUser = Depends(get_current_user)) -> MeOut:
    """The logged-in user and the organizations they belong to."""
    return user_service.get_me(user)


@router.get("/organizations/{organization_id}/membership", response_model=OrgMembership)
def read_membership(
    membership: OrgMembership = Depends(require_org_member),
) -> OrgMembership:
    """The caller's role in one organization (403 if not a member)."""
    return membership
