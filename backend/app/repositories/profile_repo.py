"""The ONLY place that queries profiles."""

from uuid import UUID

from app.core.supabase_client import get_supabase


def get_full_name(user_id: UUID) -> str | None:
    res = (
        get_supabase()
        .table("profiles")
        .select("full_name")
        .eq("id", str(user_id))
        .limit(1)
        .execute()
    )
    return (res.data[0].get("full_name") or None) if res.data else None
