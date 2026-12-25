"""The ONLY place that creates organizations."""

from uuid import UUID

from app.core.supabase_client import get_supabase


def create(name: str, user_id: UUID) -> UUID:
    """Atomic: organization + its first manager + audit entry (SQL function)."""
    res = (
        get_supabase()
        .rpc("create_organization", {"p_name": name, "p_user_id": str(user_id)})
        .execute()
    )
    return UUID(str(res.data))


def get_name(organization_id: UUID) -> str | None:
    res = (
        get_supabase()
        .table("organizations")
        .select("name")
        .eq("id", str(organization_id))
        .limit(1)
        .execute()
    )
    return res.data[0]["name"] if res.data else None
