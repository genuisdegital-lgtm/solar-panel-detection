"""The ONLY place that queries inspections / detections / anomalies.

These queries use the service_role key (RLS bypassed): the caller MUST have
checked permissions first (see app/services/inspection_service.py).
"""

from uuid import UUID

from app.core.supabase_client import get_supabase


def create(
    *,
    organization_id: UUID,
    user_id: UUID,
    panel_id: UUID | None,
    idempotency_key: str | None,
    storage_bucket: str,
    storage_path: str,
    mime_type: str,
    size_bytes: int,
) -> dict:
    """Atomic: inspection + original image + audit entry (SQL function, migration 006).

    Returns {"id": "<uuid>", "created": bool}. created=False means the
    idempotency key was already used (nothing new was created).
    """
    res = (
        get_supabase()
        .rpc(
            "create_inspection",
            {
                "p_organization_id": str(organization_id),
                "p_user_id": str(user_id),
                "p_panel_id": str(panel_id) if panel_id else None,
                "p_idempotency_key": idempotency_key,
                "p_storage_bucket": storage_bucket,
                "p_storage_path": storage_path,
                "p_mime_type": mime_type,
                "p_size_bytes": size_bytes,
            },
        )
        .execute()
    )
    return res.data


def find_by_idempotency_key(organization_id: UUID, user_id: UUID, key: str) -> dict | None:
    """Keys are per user: another user's inspection is never returned."""
    res = (
        get_supabase()
        .table("inspections")
        .select("*")
        .eq("organization_id", str(organization_id))
        .eq("created_by", str(user_id))
        .eq("idempotency_key", key)
        .limit(1)
        .execute()
    )
    rows = res.data or []
    return rows[0] if rows else None


def get(inspection_id: UUID) -> dict | None:
    res = (
        get_supabase()
        .table("inspections")
        .select("*")
        .eq("id", str(inspection_id))
        .limit(1)
        .execute()
    )
    rows = res.data or []
    return rows[0] if rows else None


def list_page(
    *,
    organization_id: UUID,
    created_by: UUID | None,
    status: str | None,
    limit: int,
    offset: int,
) -> tuple[list[dict], int]:
    query = (
        get_supabase()
        .table("inspections")
        .select("*", count="exact")
        .eq("organization_id", str(organization_id))
    )
    if created_by is not None:
        query = query.eq("created_by", str(created_by))
    if status is not None:
        query = query.eq("status", status)
    res = query.order("created_at", desc=True).range(offset, offset + limit - 1).execute()
    return res.data or [], res.count or 0


def list_detections(inspection_id: UUID) -> list[dict]:
    res = (
        get_supabase()
        .table("detections")
        .select("detection_index, class_id, class_name, confidence, x1, y1, x2, y2")
        .eq("inspection_id", str(inspection_id))
        .order("detection_index")
        .execute()
    )
    return res.data or []


def list_anomalies(inspection_id: UUID) -> list[dict]:
    res = (
        get_supabase()
        .table("anomalies")
        .select("region_index, score, x1, y1, x2, y2")
        .eq("inspection_id", str(inspection_id))
        .order("region_index")
        .execute()
    )
    return res.data or []


# ----------------------------------------------------------------------------
# Worker side (migration 007). Each call is ONE atomic SQL function.
# ----------------------------------------------------------------------------
def claim(inspection_id: UUID, *, max_attempts: int, stale_minutes: int) -> dict | None:
    """queued -> processing. None = nothing to do (done, running elsewhere, exhausted)."""
    res = (
        get_supabase()
        .rpc("claim_inspection", {
            "p_inspection_id": str(inspection_id),
            "p_max_attempts": max_attempts,
            "p_stale_minutes": stale_minutes,
        })
        .execute()
    )
    return res.data or None


def complete(inspection_id: UUID, payload: dict) -> bool:
    res = (
        get_supabase()
        .rpc("complete_inspection", {"p_inspection_id": str(inspection_id), "p_result": payload})
        .execute()
    )
    return bool(res.data)


def fail(inspection_id: UUID, *, code: str, message: str, requeue: bool) -> bool:
    res = (
        get_supabase()
        .rpc("fail_inspection", {
            "p_inspection_id": str(inspection_id),
            "p_code": code,
            "p_message": message,
            "p_requeue": requeue,
        })
        .execute()
    )
    return bool(res.data)


def list_stale(*, grace_seconds: int, stale_minutes: int, max_attempts: int, limit: int = 100) -> list[str]:
    res = (
        get_supabase()
        .rpc("list_stale_inspections", {
            "p_queued_grace_seconds": grace_seconds,
            "p_stale_minutes": stale_minutes,
            "p_max_attempts": max_attempts,
            "p_limit": limit,
        })
        .execute()
    )
    return [str(x) for x in (res.data or [])]


def fail_exhausted(*, stale_minutes: int, max_attempts: int) -> int:
    res = (
        get_supabase()
        .rpc("fail_exhausted_inspections", {
            "p_stale_minutes": stale_minutes,
            "p_max_attempts": max_attempts,
        })
        .execute()
    )
    return int(res.data or 0)
