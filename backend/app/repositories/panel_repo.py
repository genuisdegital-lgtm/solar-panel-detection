"""The ONLY place that queries solar_panels."""

from uuid import UUID

from app.core.supabase_client import get_supabase


def exists_in_org(panel_id: UUID, organization_id: UUID) -> bool:
    res = (
        get_supabase()
        .table("solar_panels")
        .select("id")
        .eq("id", str(panel_id))
        .eq("organization_id", str(organization_id))
        .limit(1)
        .execute()
    )
    return bool(res.data)


def get_label(panel_id: UUID, organization_id: UUID) -> str | None:
    """'Name - location' for the report, or None."""
    res = (
        get_supabase()
        .table("solar_panels")
        .select("name, location_label")
        .eq("id", str(panel_id))
        .eq("organization_id", str(organization_id))
        .limit(1)
        .execute()
    )
    if not res.data:
        return None
    row = res.data[0]
    return f"{row['name']} - {row['location_label']}" if row.get("location_label") else row["name"]
