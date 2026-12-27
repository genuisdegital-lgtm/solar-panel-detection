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


def resolve_reference(reference: str, organization_id: UUID) -> UUID | None:
    """Resolve a panel UUID or its human-readable name within one organization."""
    value = reference.strip()
    if not value:
        return None

    try:
        panel_id = UUID(value)
    except ValueError:
        rows = (
            get_supabase()
            .table("solar_panels")
            .select("id")
            .eq("name", value)
            .eq("organization_id", str(organization_id))
            .limit(2)
            .execute()
            .data
            or []
        )
        if len(rows) != 1:
            return None
        return UUID(str(rows[0]["id"]))

    return panel_id if exists_in_org(panel_id, organization_id) else None
