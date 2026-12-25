"""The ONLY place that queries inspection_images."""

from uuid import UUID

from app.core.supabase_client import get_supabase


def list_for_inspection(inspection_id: UUID) -> list[dict]:
    res = (
        get_supabase()
        .table("inspection_images")
        .select("id, kind, storage_bucket, storage_path, mime_type, size_bytes, width, height")
        .eq("inspection_id", str(inspection_id))
        .order("created_at")
        .execute()
    )
    return res.data or []
