"""The ONLY place that queries the model registry (ai_models / ai_model_classes)."""

from uuid import UUID

from app.core.supabase_client import get_supabase


def list_classes(model_id: UUID) -> list[dict]:
    res = (
        get_supabase()
        .table("ai_model_classes")
        .select("class_id, class_name, label_fr, is_defect")
        .eq("model_id", str(model_id))
        .execute()
    )
    return res.data or []


def get_detector(name: str, version: str) -> dict | None:
    """The registry row of a detector (weights location + sha256 + id)."""
    res = (
        get_supabase()
        .table("ai_models")
        .select("id, name, version, weights_bucket, weights_path, weights_sha256")
        .eq("kind", "detector")
        .eq("name", name)
        .eq("version", version)
        .limit(1)
        .execute()
    )
    rows = res.data or []
    return rows[0] if rows else None


def get_metrics(model_id: UUID) -> dict:
    """Test-set metrics registered with the model ({} if none)."""
    res = (
        get_supabase()
        .table("ai_models")
        .select("metrics")
        .eq("id", str(model_id))
        .limit(1)
        .execute()
    )
    return (res.data[0].get("metrics") or {}) if res.data else {}
