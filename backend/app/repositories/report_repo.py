"""The ONLY place that touches inspection_reports (all writes are atomic SQL functions, migration 008)."""

from uuid import UUID

from app.core.supabase_client import get_supabase

_COLUMNS = ("id, inspection_id, organization_id, status, storage_bucket, storage_path, file_size_bytes, "
            "summary, error_code, error_message, created_at, completed_at")


def request(inspection_id: UUID, organization_id: UUID, user_id: UUID) -> dict:
    """{"id", "status", "created"}; created=True means the job must be enqueued."""
    res = (
        get_supabase()
        .rpc("request_report", {
            "p_inspection_id": str(inspection_id),
            "p_organization_id": str(organization_id),
            "p_user_id": str(user_id),
        })
        .execute()
    )
    return res.data


def get_by_inspection(inspection_id: UUID) -> dict | None:
    res = (
        get_supabase()
        .table("inspection_reports")
        .select(_COLUMNS)
        .eq("inspection_id", str(inspection_id))
        .limit(1)
        .execute()
    )
    return res.data[0] if res.data else None


# ---------------------------------------------------------------- worker side
def claim(report_id: UUID, *, max_attempts: int, stale_minutes: int) -> dict | None:
    res = (
        get_supabase()
        .rpc("claim_report", {
            "p_report_id": str(report_id),
            "p_max_attempts": max_attempts,
            "p_stale_minutes": stale_minutes,
        })
        .execute()
    )
    return res.data or None


def complete(report_id: UUID, *, storage_path: str, size_bytes: int, summary: dict) -> bool:
    res = (
        get_supabase()
        .rpc("complete_report", {
            "p_report_id": str(report_id),
            "p_storage_path": storage_path,
            "p_size_bytes": size_bytes,
            "p_summary": summary,
        })
        .execute()
    )
    return bool(res.data)


def fail(report_id: UUID, *, code: str, message: str, requeue: bool) -> bool:
    res = (
        get_supabase()
        .rpc("fail_report", {
            "p_report_id": str(report_id),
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
        .rpc("list_stale_reports", {
            "p_grace_seconds": grace_seconds,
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
        .rpc("fail_exhausted_reports", {
            "p_stale_minutes": stale_minutes,
            "p_max_attempts": max_attempts,
        })
        .execute()
    )
    return int(res.data or 0)
