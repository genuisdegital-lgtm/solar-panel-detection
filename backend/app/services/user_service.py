from app.repositories import membership_repo
from app.schemas.user import CurrentUser, MeOut, OrgMembership


def get_me(user: CurrentUser) -> MeOut:
    rows = membership_repo.list_for_user(user.id)
    full_name = (user.email or "").split("@")[0] or "User"
    initials = "".join(part[0] for part in full_name.split()[:2]).upper()
    return MeOut(
        id=user.id,
        email=user.email,
        memberships=[OrgMembership(**row) for row in rows],
        full_name=full_name,
        initials=initials,
    )
