"""Authorization: who may touch which organization.

The backend talks to the database with the service_role key, which BYPASSES
Row Level Security. So RLS does not protect us here: these checks do.
Use them on every endpoint that receives an organization_id.
"""

from uuid import UUID

from fastapi import Depends, HTTPException, status

from app.repositories import membership_repo
from app.schemas.user import CurrentUser, OrgMembership, OrgRole
from app.security.auth import get_current_user


def get_membership(user: CurrentUser, organization_id: UUID) -> OrgMembership:
    """The caller's membership, or 403. Use it in services when the
    organization_id comes from a request body instead of the URL."""
    role = membership_repo.get_role(user.id, organization_id)
    if role is None:
        # Same answer whether the organization exists or not: do not leak it.
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this organization",
        )
    return OrgMembership(organization_id=organization_id, role=OrgRole(role))


def require_org_member(
    organization_id: UUID,
    user: CurrentUser = Depends(get_current_user),
) -> OrgMembership:
    """Any member (manager or technician) of the organization in the path/query."""
    return get_membership(user, organization_id)


def require_org_manager(
    membership: OrgMembership = Depends(require_org_member),
) -> OrgMembership:
    """Only a manager of the organization in the path."""
    if membership.role != OrgRole.manager:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Manager role required",
        )
    return membership
