"""The ONLY place that queries organization_members."""

from uuid import UUID

from app.core.supabase_client import get_supabase


def list_for_user(user_id: UUID) -> list[dict]:
    res = (
        get_supabase()
        .table("organization_members")
        .select("organization_id, role")
        .eq("user_id", str(user_id))
        .execute()
    )
    return res.data or []


def get_role(user_id: UUID, organization_id: UUID) -> str | None:
    res = (
        get_supabase()
        .table("organization_members")
        .select("role")
        .eq("user_id", str(user_id))
        .eq("organization_id", str(organization_id))
        .limit(1)
        .execute()
    )
    rows = res.data or []
    return rows[0]["role"] if rows else None
