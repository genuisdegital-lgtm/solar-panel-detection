from app.repositories import membership_repo
from app.schemas.user import CurrentUser, MeOut, OrgMembership


def get_me(user: CurrentUser) -> MeOut:
    rows = membership_repo.list_for_user(user.id)
    return MeOut(
        id=user.id,
        email=user.email,
        memberships=[OrgMembership(**row) for row in rows],
    )
