"""Compatibility API for the existing React Solar AI application.

This module adapts the established Supabase/Celery domain services to the
frontend's stable wire contract, including explicit detector-class mapping.
"""
from __future__ import annotations

import csv
import io
import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, Response, UploadFile, status
from pydantic import BaseModel, Field
from fastapi.responses import JSONResponse
from supabase import create_client

from app.core.supabase_client import get_supabase
from app.api.defect_mapping import map_detector_class
from app.repositories import image_repo, inspection_repo, membership_repo, model_repo, panel_repo, profile_repo
from app.schemas.inspection import InspectionCreate, InspectionStatus
from app.schemas.user import CurrentUser, OrgRole
from app.security.auth import get_current_user
from app.security.permissions import get_membership
from app.services import inspection_service, queue, report_service, storage_service
from app.services.user_service import get_me

logger = logging.getLogger(__name__)
router = APIRouter(tags=["frontend-compat"])


def _profile(user: CurrentUser) -> dict[str, Any]:
    row = (get_supabase().table("profiles").select("*").eq("id", str(user.id)).limit(1).execute().data or [{}])[0]
    full = row.get("full_name") or (user.email or "").split("@")[0] or "User"
    return {"id": str(user.id), "full_name": full, "email": user.email or "",
            "job_title": row.get("job_title") or "", "default_site": row.get("default_site") or "",
            "initials": "".join(p[0] for p in full.split()[:2]).upper(),
            "avatar_url": _avatar_url(row)}


def _avatar_url(row: dict) -> str | None:
    if not row.get("avatar_bucket") or not row.get("avatar_path"):
        return None
    try:
        return get_supabase().storage.from_(row["avatar_bucket"]).create_signed_url(row["avatar_path"], 600).get("signedURL")
    except Exception:
        return None


def _state(row: dict) -> str:
    return row.get("status", "queued")


def _inspection_summary(row: dict, org_id: UUID, user: CurrentUser) -> dict:
    images = image_repo.list_for_inspection(UUID(str(row["id"])))
    urls = storage_service.signed_urls([(i["storage_bucket"], i["storage_path"]) for i in images if i["kind"] in ("thumbnail", "original")], 600)
    thumb = next((urls[(i["storage_bucket"], i["storage_path"])] for i in images
                  if i["kind"] in ("thumbnail", "original") and (i["storage_bucket"], i["storage_path"]) in urls), None)
    ds = inspection_repo.list_detections(UUID(str(row["id"]))) if row.get("status") == "completed" else []
    anomalies = inspection_repo.list_anomalies(UUID(str(row["id"]))) if row.get("status") == "completed" else []
    pending = [a for a in anomalies if a.get("decision", "pending") == "pending"]
    known = {}
    if row.get("detector_model_id"):
        known = {x["class_id"]: x for x in model_repo.list_classes(UUID(str(row["detector_model_id"])))}
    # Only registry-confirmed defects are counted or shown. Healthy classes
    # (clean/normal) and unknown labels must never become fake crack overlays.
    mapped_classes = {
        map_detector_class(d.get("class_name", ""))
        for d in ds
        if known.get(d.get("class_id"), {}).get("is_defect") is True
    }
    classes = sorted(c for c in mapped_classes if c is not None)
    defect_count = sum(
        1 for d in ds
        if known.get(d.get("class_id"), {}).get("is_defect") is True
        and map_detector_class(d.get("class_name", "")) is not None
    )
    return {"id": str(row["id"]), "panel_id": str(row.get("panel_id") or "—"),
            "site": row.get("site") or "—",
            "inspected_at": (row.get("inspected_at") or row.get("created_at") or datetime.now(timezone.utc).isoformat()),
            "state": _state(row), "needs_review": bool(row.get("status") == "completed" and pending),
            "defect_count": defect_count if row.get("status") == "completed" else None,
            "defect_classes": classes, "thumbnail_url": thumb,
            "report_id": None}


def _visible_rows(user: CurrentUser, org_id: UUID) -> list[dict]:
    membership = get_membership(user, org_id)
    created_by = None if membership.role == OrgRole.manager else user.id
    rows, _ = inspection_repo.list_page(
        organization_id=org_id, created_by=created_by, status=None, limit=500, offset=0
    )
    return rows


def _parse_month(value: str | None):
    if not value:
        return None
    try:
        y, m = value.split("-")
        return date(int(y), int(m), 1)
    except Exception:
        raise HTTPException(422, "month must be YYYY-MM")


class ProfilePatch(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    email: str | None = None
    job_title: str | None = Field(default=None, max_length=120)
    default_site: str | None = Field(default=None, max_length=160)


class Preferences(BaseModel):
    confidence_threshold: float = Field(ge=0.05, le=0.95)
    default_report_language: str
    show_heatmap_by_default: bool
    interface_language: str
    date_format: str
    time_zone: str
    notifications: dict[str, bool]


class Notes(BaseModel):
    technician_notes: str = Field(max_length=10000)


class Decision(BaseModel):
    decision: str
    manual_class: str | None = None


@router.post("/auth/login")
def login(body: dict):
    try:
        settings = __import__("app.core.config", fromlist=["get_settings"]).get_settings()
        auth_client = create_client(settings.supabase_url, settings.supabase_service_role_key.get_secret_value())
        result = auth_client.auth.sign_in_with_password({"email": body.get("email"), "password": body.get("password")})
        return {"access_token": result.session.access_token, "user": {
            "id": str(result.user.id), "full_name": (result.user.user_metadata or {}).get("full_name") or (result.user.email or "").split("@")[0],
            "email": result.user.email or "", "job_title": "", "default_site": "",
            "initials": ((result.user.email or "U")[:1]).upper(), "avatar_url": None}}
    except Exception:
        raise HTTPException(401, detail="Email or password is incorrect")


@router.post("/auth/logout", status_code=204)
def logout():
    return Response(status_code=204)


@router.post("/auth/magic-link", status_code=204)
def magic_link(body: dict):
    try:
        get_supabase().auth.sign_in_with_otp({"email": body["email"], "options": {"email_redirect_to": None}})
    except Exception:
        logger.exception("Magic-link request failed")
    return Response(status_code=204)


@router.post("/auth/password/forgot", status_code=204)
def forgot_password(body: dict):
    try:
        get_supabase().auth.reset_password_for_email(body["email"])
    except Exception:
        logger.exception("Password reset request failed")
    return Response(status_code=204)


@router.post("/auth/password/reset", status_code=204)
def reset_password(body: dict):
    raise HTTPException(501, detail="Password reset confirmation must be completed through the Supabase recovery session.", headers=None)


@router.patch("/me")
def patch_profile(body: ProfilePatch, user: CurrentUser = Depends(get_current_user)):
    updates = body.model_dump(exclude_none=True)
    if "email" in updates:
        updates.pop("email")
        # Email changes require a verified Supabase Auth flow; do not mutate profiles.email.
    result = get_supabase().table("profiles").upsert({"id": str(user.id), **updates}).execute()
    return _profile(user)


@router.post("/me/avatar")
async def upload_avatar(avatar: UploadFile = File(...), user: CurrentUser = Depends(get_current_user)):
    if avatar.content_type not in ("image/jpeg", "image/png"):
        raise HTTPException(422, "Avatar must be JPG or PNG")
    data = await avatar.read(2 * 1024 * 1024 + 1)
    if len(data) > 2 * 1024 * 1024:
        raise HTTPException(413, "Avatar exceeds 2 MB")
    if storage_service.detect_image_type(data[:16]) != avatar.content_type:
        raise HTTPException(422, "Avatar content does not match its type")
    ext = "jpg" if avatar.content_type == "image/jpeg" else "png"
    path = f"{user.id}/avatar.{ext}"
    storage_service.upload_bytes("avatars", path, data, avatar.content_type)
    get_supabase().table("profiles").upsert({"id": str(user.id), "avatar_bucket": "avatars", "avatar_path": path}).execute()
    return _profile(user)


_DEFAULT_PREFS = {"confidence_threshold": .5, "default_report_language": "en", "show_heatmap_by_default": True,
                  "interface_language": "en", "date_format": "long", "time_zone": "UTC",
                  "notifications": {"analysis_complete": True, "review_needed": True, "analysis_failed": True, "weekly_summary": False}}


@router.get("/me/preferences")
def read_preferences(user: CurrentUser = Depends(get_current_user)):
    rows = get_supabase().table("user_preferences").select("preferences").eq("user_id", str(user.id)).limit(1).execute().data or []
    return {**_DEFAULT_PREFS, **(rows[0]["preferences"] if rows else {})}


@router.put("/me/preferences")
def write_preferences(body: Preferences, user: CurrentUser = Depends(get_current_user)):
    data = body.model_dump()
    if data["default_report_language"] not in ("ar", "en", "bilingual") or data["interface_language"] not in ("ar", "en") or data["date_format"] not in ("long", "short"):
        raise HTTPException(422, "Invalid preference value")
    get_supabase().table("user_preferences").upsert({"user_id": str(user.id), "preferences": data}).execute()
    return data


@router.get("/notifications")
def notifications(user: CurrentUser = Depends(get_current_user)):
    rows = get_supabase().table("notifications").select("id,kind,inspection_id,created_at,read").eq("user_id", str(user.id)).order("created_at", desc=True).limit(100).execute().data or []
    return [{**r, "id": str(r["id"]), "inspection_id": str(r["inspection_id"])} for r in rows if r.get("inspection_id")]


@router.post("/notifications/read", status_code=204)
def mark_notifications_read(user: CurrentUser = Depends(get_current_user)):
    get_supabase().table("notifications").update({"read": True}).eq("user_id", str(user.id)).eq("read", False).execute()
    return Response(status_code=204)


class LookupValueCreate(BaseModel):
    kind: str
    value: str = Field(min_length=1, max_length=160)


class LookupValuePatch(BaseModel):
    value: str = Field(min_length=1, max_length=160)


def _lookup_org(user: CurrentUser) -> str:
    memberships = membership_repo.list_for_user(user.id)
    if not memberships:
        raise HTTPException(403, "Join an organization before managing inspection options")
    return str(memberships[0]["organization_id"])


@router.get("/lookups")
def lookups(user: CurrentUser = Depends(get_current_user)):
    memberships = membership_repo.list_for_user(user.id)
    org_ids = [str(m["organization_id"]) for m in memberships]
    if not org_ids:
        return {"sites": [], "panel_types": []}
    db = get_supabase()
    configured = db.table("organization_lookup_values").select("kind,value").in_("organization_id", org_ids).execute().data or []
    panels = db.table("solar_panels").select("location_label,panel_type").in_("organization_id", org_ids).execute().data or []
    sites = {r["value"] for r in configured if r.get("kind") == "site"}
    panel_types = {r["value"] for r in configured if r.get("kind") == "panel_type"}
    sites.update(p["location_label"] for p in panels if p.get("location_label"))
    panel_types.update(p["panel_type"] for p in panels if p.get("panel_type"))
    return {"sites": sorted(sites), "panel_types": sorted(panel_types)}


@router.get("/settings/catalog")
def list_catalog(user: CurrentUser = Depends(get_current_user)):
    org_id = _lookup_org(user)
    rows = get_supabase().table("organization_lookup_values").select("id,kind,value,created_at").eq("organization_id", org_id).order("kind").order("value").execute().data or []
    return rows


@router.post("/settings/catalog", status_code=201)
def create_catalog_item(body: LookupValueCreate, user: CurrentUser = Depends(get_current_user)):
    kind = body.kind.strip()
    value = body.value.strip()
    if kind not in ("site", "panel_type") or not value:
        raise HTTPException(422, "kind must be site or panel_type and value is required")
    org_id = _lookup_org(user)
    try:
        rows = get_supabase().table("organization_lookup_values").insert(
            {"organization_id": org_id, "kind": kind, "value": value}
        ).execute().data or []
    except Exception as exc:
        if "23505" in str(exc) or "duplicate" in str(exc).lower():
            raise HTTPException(409, "This option already exists") from exc
        raise
    return rows[0] if rows else {"kind": kind, "value": value}


@router.patch("/settings/catalog/{item_id}")
def update_catalog_item(item_id: UUID, body: LookupValuePatch, user: CurrentUser = Depends(get_current_user)):
    org_id = _lookup_org(user)
    value = body.value.strip()
    if not value:
        raise HTTPException(422, "value is required")
    try:
        rows = get_supabase().table("organization_lookup_values").update({"value": value}).eq("id", str(item_id)).eq("organization_id", org_id).execute().data or []
    except Exception as exc:
        if "23505" in str(exc) or "duplicate" in str(exc).lower():
            raise HTTPException(409, "This option already exists") from exc
        raise
    if not rows:
        raise HTTPException(404, "Option not found")
    return rows[0]


@router.delete("/settings/catalog/{item_id}", status_code=204)
def delete_catalog_item(item_id: UUID, user: CurrentUser = Depends(get_current_user)):
    org_id = _lookup_org(user)
    result = get_supabase().table("organization_lookup_values").delete().eq("id", str(item_id)).eq("organization_id", org_id).execute()
    if not result.data:
        raise HTTPException(404, "Option not found")
    return Response(status_code=204)


@router.get("/inspections")
def list_inspections(request: Request, page: int = Query(1, ge=1), page_size: int = Query(9, ge=1, le=100),
                     status_filter: str | None = Query(None, alias="status"), site: str | None = None,
                     defect_class: str | None = None, month: str | None = None, q: str | None = None,
                     sort: str = "inspected_at:desc", organization_id: UUID | None = None,
                     limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0),
                     user: CurrentUser = Depends(get_current_user)):
    # Preserve the original paginated JSON API for clients that pass
    # organization_id/limit/offset; the React contract uses page/page_size.
    if "page" not in request.query_params and "page_size" not in request.query_params:
        if organization_id is None:
            raise HTTPException(422, "organization_id is required")
        try:
            legacy_status = InspectionStatus(status_filter) if status_filter else None
        except ValueError:
            raise HTTPException(422, "Invalid inspection status")
        return inspection_service.list_for_user(user, organization_id, legacy_status, limit, offset)
    if organization_id is None:
        memberships = membership_repo.list_for_user(user.id)
        if not memberships:
            return {"items": [], "total": 0, "page": page, "page_size": page_size,
                    "counts": {"all": 0, "needs_review": 0, "processing": 0, "completed": 0, "failed": 0}}
        organization_id = UUID(str(memberships[0]["organization_id"]))
    rows = _visible_rows(user, organization_id)
    month_start = _parse_month(month)
    if site:
        rows = [r for r in rows if (r.get("site") or "") == site]
    if month_start:
        rows = [r for r in rows if (r.get("inspected_at") or r.get("created_at", ""))[:7] == month_start.strftime("%Y-%m")]
    if q:
        rows = [r for r in rows if q.lower() in (str(r.get("id", "")) + str(r.get("site", "")) + str(r.get("panel_id", ""))).lower()]
    items = [_inspection_summary(r, organization_id, user) for r in rows]
    if defect_class:
        items = [i for i in items if defect_class in i["defect_classes"]]
    counts = {"all": len(items), "needs_review": sum(i["needs_review"] for i in items),
              "processing": sum(i["state"] in ("queued", "processing") for i in items),
              "completed": sum(i["state"] == "completed" for i in items), "failed": sum(i["state"] == "failed" for i in items)}
    filtered = items if not status_filter or status_filter == "all" else [i for i in items if
        (i["needs_review"] if status_filter == "needs_review" else i["state"] == status_filter)]
    reverse = sort != "inspected_at:asc"
    filtered.sort(key=lambda i: i["inspected_at"], reverse=reverse)
    total = len(filtered)
    start = (page - 1) * page_size
    return {"items": filtered[start:start + page_size], "total": total, "page": page, "page_size": page_size, "counts": counts}


@router.post("/inspections", status_code=201)
async def create_inspection(request: Request, response: Response,
                            user: CurrentUser = Depends(get_current_user)):
    # Preserve the original backend JSON API while also accepting the
    # existing React app's multipart upload contract on the same URL.
    content_type = request.headers.get("content-type", "").lower()
    if "application/json" in content_type:
        try:
            payload = InspectionCreate.model_validate(await request.json())
        except Exception as exc:
            raise HTTPException(422, "Invalid inspection payload") from exc
        out, created = inspection_service.create(payload, user)
        if not created:
            response.status_code = 200
        return out

    if "multipart/form-data" not in content_type:
        raise HTTPException(415, "Send JSON or multipart/form-data")
    form = await request.form()
    image = form.get("image")
    if not isinstance(image, UploadFile):
        # Starlette's request.form() may return its UploadFile base class.
        if not (hasattr(image, "read") and hasattr(image, "content_type")):
            raise HTTPException(422, "Image file is required")
    panel_id = str(form.get("panel_id") or "").strip()
    site = str(form.get("site") or "").strip()
    panel_type = str(form.get("panel_type") or "").strip()
    try:
        inspected_on = date.fromisoformat(str(form.get("inspected_on")))
    except (TypeError, ValueError):
        raise HTTPException(422, "inspected_on must be YYYY-MM-DD")
    start_analysis = str(form.get("start_analysis", "true")).lower() in ("true", "1", "yes")
    if image.content_type not in ("image/jpeg", "image/png"):
        raise HTTPException(422, "Image must be JPG or PNG")
    data = await image.read(52_428_800 + 1)
    settings = __import__("app.core.config", fromlist=["get_settings"]).get_settings()
    if len(data) > settings.max_image_bytes:
        raise HTTPException(413, "Image exceeds the upload limit")
    if len(data) < settings.min_image_bytes or storage_service.detect_image_type(data[:16]) != image.content_type:
        raise HTTPException(422, "Invalid image content")
    memberships = membership_repo.list_for_user(user.id)
    if not memberships:
        raise HTTPException(403, "Create or join an organization before uploading")
    org_id = UUID(str(memberships[0]["organization_id"]))
    resolved_panel_id = panel_repo.resolve_reference(panel_id, org_id) if panel_id else None
    if panel_id and resolved_panel_id is None:
        raise HTTPException(
            422,
            "Panel not found in your organization. Enter an existing panel name or UUID.",
        )
    ext = "jpg" if image.content_type == "image/jpeg" else "png"
    path = f"{org_id}/{user.id}/{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S%f')}.{ext}"
    storage_service.upload_bytes("originals", path, data, image.content_type)
    body = InspectionCreate(organization_id=org_id, storage_path=path, panel_id=resolved_panel_id)
    out, created = inspection_service.create(body, user, enqueue=start_analysis)
    get_supabase().table("inspections").update({"site": site, "panel_type": panel_type, "inspected_at": inspected_on.isoformat()}).eq("id", str(out.id)).execute()
    if not start_analysis:
        get_supabase().table("inspections").update({"status": "draft"}).eq("id", str(out.id)).execute()
    return _inspection_detail_payload(UUID(str(out.id)), user)


def _inspection_detail_payload(inspection_id: UUID, user: CurrentUser):
    detail = inspection_service.get_detail(inspection_id, user)
    row = inspection_repo.get(inspection_id) or {}
    org_id = UUID(str(row["organization_id"]))
    summary = _inspection_summary(row, org_id, user)
    images = image_repo.list_for_inspection(inspection_id)
    original = next((i for i in images if i["kind"] == "original"), None)
    signed = storage_service.signed_urls([(i["storage_bucket"], i["storage_path"]) for i in images], 600)
    img_url = signed.get((original["storage_bucket"], original["storage_path"])) if original else None
    width = (original or {}).get("width") or 1
    height = (original or {}).get("height") or 1
    models = {"detector": {"name": "YOLOv8", "version": row.get("detector_version") or "not-run"},
              "anomaly": {"name": "EfficientAD", "version": row.get("anomaly_version") or "not-run"}}
    # Include the original API fields as well as the frontend's richer view model.
    return {**detail.model_dump(mode="json"), **summary, "defect_count": detail.defect_count,
            "panel_type": row.get("panel_type") or "", "technician": user.email or "",
            "image": {"url": img_url or "", "width": width, "height": height,
                      "filename": (original or {}).get("storage_path", "").split("/")[-1], "size_bytes": (original or {}).get("size_bytes") or 0},
            "created_at": row.get("created_at"), "progress": ({"percent": 50, "step": "detection"} if row.get("status") == "processing" else None),
            "error": ({"code": row.get("error_code") or "ANALYSIS_FAILED", "message": row.get("error_message") or "Analysis failed", "step": "detection"} if row.get("status") == "failed" else None),
            "models": models}


@router.get("/inspections/export.csv")
def export_inspections(user: CurrentUser=Depends(get_current_user), organization_id: UUID|None=None):
    memberships=membership_repo.list_for_user(user.id)
    if organization_id is None:
        if not memberships:return Response(content="",media_type="text/csv")
        organization_id=UUID(str(memberships[0]["organization_id"]))
    rows=_visible_rows(user,organization_id); buf=io.StringIO(); writer=csv.writer(buf)
    writer.writerow(["id","panel_id","site","inspected_at","state","defect_count"])
    for r in rows:
        s=_inspection_summary(r,organization_id,user);writer.writerow([s["id"],s["panel_id"],s["site"],s["inspected_at"],s["state"],s["defect_count"]])
    return Response(content=buf.getvalue(),media_type="text/csv",headers={"Content-Disposition":"attachment; filename=inspections.csv"})


@router.get("/inspections/{inspection_id}")
def read_inspection(inspection_id: UUID, user: CurrentUser = Depends(get_current_user)):
    return _inspection_detail_payload(inspection_id, user)


@router.get("/inspections/{inspection_id}/results")
def inspection_results(inspection_id: UUID, user: CurrentUser = Depends(get_current_user)):
    detail = inspection_service.get_detail(inspection_id, user)
    if detail.status.value != "completed":
        raise HTTPException(409, detail="Results are not ready", headers=None)
    row = inspection_repo.get(inspection_id) or {}
    images = image_repo.list_for_inspection(inspection_id)
    original = next((i for i in images if i["kind"] == "original"), None)
    urls = storage_service.signed_urls([(i["storage_bucket"], i["storage_path"]) for i in images], 600)
    url = urls.get((original["storage_bucket"], original["storage_path"])) if original else ""
    w, h = (original or {}).get("width") or 1, (original or {}).get("height") or 1
    detections = []
    for d in detail.detections:
        # Healthy classifications are not defect boxes. Unknown classes are
        # logged and omitted rather than being incorrectly displayed as cracks.
        if not d.is_defect:
            continue
        ui_class = map_detector_class(d.class_name)
        if ui_class is None:
            logger.warning("Omitting unsupported detector class from frontend results: %s", d.class_name)
            continue
        x1, y1, x2, y2 = d.bbox
        detections.append({"id": f"det_{d.index}", "class": ui_class,
                           "confidence": d.confidence, "bbox": {"x": x1/w, "y": y1/h, "width": (x2-x1)/w, "height": (y2-y1)/h},
                           "area_ratio": max(0, ((x2-x1)*(y2-y1))/(w*h)), "severity": "medium"})
    regions = []
    for a in detail.anomalies:
        x1,y1,x2,y2=a.bbox
        regions.append({"id": f"anm_{a.index}", "bbox": {"x":x1/w,"y":y1/h,"width":(x2-x1)/w,"height":(y2-y1)/h},
                        "score": a.score, "label": f"Region {a.index+1}", "description": "Anomaly region requiring review",
                        "decision": "pending", "manual_class": None})
    payload = row.get("result_payload") or {}
    return {"inspection_id": str(inspection_id), "image": {"url":url,"width":w,"height":h,"filename":(original or {}).get("storage_path","").split("/")[-1],"size_bytes":(original or {}).get("size_bytes") or 0},
            "models":{"detector":{"name":"YOLOv8","version":row.get("detector_version") or "unknown"},"anomaly":{"name":"EfficientAD","version":row.get("anomaly_version") or "unknown"}},
            "processing_time_ms":payload.get("processing_time_ms",0),"confidence_threshold":0.5,"detections":detections,
            "anomaly":{"map":payload.get("anomaly_map",{"width":1,"height":1,"values":[0]}),"regions":regions},
            "health":{"index":max(0,min(100,100-len(detections)*8-len(regions)*5)),"estimated_loss_pct":0,"recommended_action":"Review detected regions"},
            "recommendations":[],"technician_notes":row.get("technician_notes") or "","approved":False}


@router.put("/inspections/{inspection_id}/notes", status_code=204)
def save_notes(inspection_id: UUID, body: Notes, user: CurrentUser = Depends(get_current_user)):
    inspection_service.get_detail(inspection_id, user)
    get_supabase().table("inspections").update({"technician_notes": body.technician_notes}).eq("id", str(inspection_id)).execute()
    return Response(status_code=204)


@router.post("/inspections/{inspection_id}/retry")
def retry_inspection(inspection_id: UUID, user: CurrentUser = Depends(get_current_user)):
    row = inspection_service.get_detail(inspection_id, user)
    if row.status.value not in ("failed", "draft"):
        raise HTTPException(409, "Only failed or draft inspections can be retried")
    get_supabase().table("inspections").update({"status": "queued", "attempts": 0, "error_code": None, "error_message": None}).eq("id", str(inspection_id)).execute()
    queue.enqueue_inspection(inspection_id)
    return _inspection_detail_payload(inspection_id, user)


@router.post("/inspections/{inspection_id}/cancel", status_code=204)
def cancel_inspection(inspection_id: UUID, user: CurrentUser = Depends(get_current_user)):
    inspection_service.get_detail(inspection_id, user)
    get_supabase().table("inspections").update({"status": "draft"}).eq("id", str(inspection_id)).in_("status", ["queued","processing"]).execute()
    return Response(status_code=204)


@router.delete("/inspections/{inspection_id}", status_code=204)
def delete_inspection(inspection_id: UUID, user: CurrentUser = Depends(get_current_user)):
    inspection_service.get_detail(inspection_id, user)
    images = image_repo.list_for_inspection(inspection_id)
    for i in images:
        try: get_supabase().storage.from_(i["storage_bucket"]).remove([i["storage_path"]])
        except Exception: logger.warning("Storage object cleanup failed")
    get_supabase().table("inspections").delete().eq("id", str(inspection_id)).execute()
    return Response(status_code=204)


@router.patch("/inspections/{inspection_id}/anomalies/{region_id}")
def update_anomaly(inspection_id: UUID, region_id: str, body: Decision, user: CurrentUser = Depends(get_current_user)):
    inspection_service.get_detail(inspection_id, user)
    if body.decision not in ("pending","confirmed","not_defect","manual"):
        raise HTTPException(422, "Invalid anomaly decision")
    try: index = int(region_id.removeprefix("anm_"))
    except ValueError: raise HTTPException(422, "Invalid anomaly region")
    updates = {"decision": body.decision, "manual_class": body.manual_class}
    result = get_supabase().table("anomalies").update(updates).eq("inspection_id", str(inspection_id)).eq("region_index", index).execute().data
    if not result: raise HTTPException(404, "Anomaly region not found")
    a=result[0]; row=inspection_repo.get(inspection_id); images=image_repo.list_for_inspection(inspection_id)
    original=next((i for i in images if i["kind"]=="original"),{})
    w,h=original.get("width") or 1,original.get("height") or 1
    return {"id":f"anm_{index}","bbox":{"x":a["x1"]/w,"y":a["y1"]/h,"width":(a["x2"]-a["x1"])/w,"height":(a["y2"]-a["y1"])/h},
            "score":float(a["score"]),"label":f"Region {index+1}","description":a.get("description") or "",
            "decision":body.decision,"manual_class":body.manual_class}


@router.post("/inspections/{inspection_id}/approve")
def approve_inspection(inspection_id: UUID, user: CurrentUser = Depends(get_current_user)):
    inspection_service.get_detail(inspection_id, user)
    pending = get_supabase().table("anomalies").select("id").eq("inspection_id",str(inspection_id)).eq("decision","pending").execute().data or []
    if pending: raise HTTPException(409, detail="All anomaly regions must be reviewed", headers=None)
    report=report_service.request(inspection_id,user)
    get_supabase().table("inspection_reports").update({"approval_state":"issued","approved_by":str(user.id),"approved_at":datetime.now(timezone.utc).isoformat()}).eq("id",str(report.id)).execute()
    return {"report_id":str(report.id)}


@router.get("/dashboard/statistics")
def dashboard(period_days: int = Query(30, ge=7, le=90), organization_id: UUID | None = None,
              user: CurrentUser = Depends(get_current_user)):
    if period_days not in (7, 30, 90):
        raise HTTPException(422, "period_days must be 7, 30, or 90")
    memberships=membership_repo.list_for_user(user.id)
    if organization_id is None:
        if not memberships: return {"period_days":period_days,"total_inspections":{"value":0,"delta_pct":0},"healthy_ratio":{"value":0,"delta_pct":0},"defects_found":{"value":0,"delta_pct":0,"class_count":0},"pending_review":{"value":0,"delta":0},"defect_distribution":[],"daily":[],"review_queue":[],"recent":[]}
        organization_id=UUID(str(memberships[0]["organization_id"]))
    rows=_visible_rows(user,organization_id)
    summaries=[_inspection_summary(r,organization_id,user) for r in rows]
    completed=[s for s in summaries if s["state"]=="completed"]
    defect_count=sum(s["defect_count"] or 0 for s in completed)
    healthy=sum((s["defect_count"] or 0)==0 for s in completed)
    daily=[]
    for n in range(13,-1,-1):
        day=(date.today()-timedelta(days=n)).isoformat()
        dayrows=[s for s in summaries if str(s["inspected_at"])[:10]==day and s["state"]=="completed"]
        daily.append({"date":day,"healthy":sum((s["defect_count"] or 0)==0 for s in dayrows),"defective":sum((s["defect_count"] or 0)>0 for s in dayrows)})
    distribution={}
    for s in completed:
        for c in s["defect_classes"]: distribution[c]=distribution.get(c,0)+1
    review=[{"inspection_id":s["id"],"panel_id":s["panel_id"],"title":s["site"],"source":"anomaly","score":0.5,"model":"AI"} for s in summaries if s["needs_review"]][:3]
    return {"period_days":period_days,"total_inspections":{"value":len(rows),"delta_pct":0},
            "healthy_ratio":{"value":healthy/max(1,len(completed)),"delta_pct":0},
            "defects_found":{"value":defect_count,"delta_pct":0,"class_count":len(distribution)},
            "pending_review":{"value":len(review),"delta":0},"defect_distribution":[{"class":k,"count":v} for k,v in distribution.items()],
            "daily":daily,"review_queue":review,"recent":summaries[:5]}


@router.get("/reports")
def list_reports(page: int=Query(1,ge=1),page_size: int=Query(10,ge=1,le=100),state: str|None=None,
                 language: str|None=None,site: str|None=None,month: str|None=None,q: str|None=None,
                 user: CurrentUser=Depends(get_current_user)):
    memberships=membership_repo.list_for_user(user.id); orgs=[str(m["organization_id"]) for m in memberships]
    if not orgs:return {"items":[],"total":0,"page":page,"page_size":page_size,"counts":{"all":0,"issued":0,"draft":0}}
    rows=get_supabase().table("inspection_reports").select("*").in_("organization_id",orgs).order("created_at",desc=True).limit(500).execute().data or []
    out=[]
    for r in rows:
        i=inspection_repo.get(UUID(str(r["inspection_id"]))) or {}
        try:
            inspection_service.get_detail(UUID(str(r["inspection_id"])), user)
        except HTTPException:
            continue
        out.append({"id":str(r["id"]),"inspection_id":str(r["inspection_id"]),"site":i.get("site") or "—",
                    "issued_at":r.get("approved_at") or r.get("created_at"),"language":r.get("language") or "en",
                    "state":r.get("approval_state") or "draft"})
    if state and state!="all":out=[r for r in out if r["state"]==state]
    if language:out=[r for r in out if r["language"]==language]
    if site:out=[r for r in out if r["site"]==site]
    if month:out=[r for r in out if str(r["issued_at"])[:7]==month]
    if q:out=[r for r in out if q.lower() in (r["id"]+r["site"]).lower()]
    counts={"all":len(out),"issued":sum(r["state"]=="issued" for r in out),"draft":sum(r["state"]=="draft" for r in out)}
    total=len(out);start=(page-1)*page_size
    return {"items":out[start:start+page_size],"total":total,"page":page,"page_size":page_size,"counts":counts}


@router.get("/reports/export.csv")
def export_reports(user: CurrentUser=Depends(get_current_user)):
    rows=list_reports(user=user)["items"];buf=io.StringIO();writer=csv.DictWriter(buf,fieldnames=["id","inspection_id","site","issued_at","language","state"])
    writer.writeheader();writer.writerows(rows)
    return Response(content=buf.getvalue(),media_type="text/csv",headers={"Content-Disposition":"attachment; filename=reports.csv"})


@router.get("/reports/{report_id}")
def read_report(report_id: UUID, user: CurrentUser=Depends(get_current_user)):
    row=(get_supabase().table("inspection_reports").select("*").eq("id",str(report_id)).limit(1).execute().data or [])
    if not row:raise HTTPException(404,"Report not found")
    r=row[0]; inspection_service.get_detail(UUID(str(r["inspection_id"])),user)
    return {"id":str(r["id"]),"inspection_id":str(r["inspection_id"]),"site":"—","issued_at":r.get("approved_at") or r.get("created_at"),
            "language":r.get("language") or "en","state":r.get("approval_state") or "draft",
            "inspection":_inspection_detail_payload(UUID(str(r["inspection_id"])),user),
            "results":inspection_results(UUID(str(r["inspection_id"])),user),"supervisor":None}


@router.get("/reports/{report_id}/pdf")
def report_pdf(report_id: UUID, language: str="en", sections: str="summary", user: CurrentUser=Depends(get_current_user)):
    rows=get_supabase().table("inspection_reports").select("inspection_id").eq("id",str(report_id)).limit(1).execute().data or []
    if not rows: raise HTTPException(404,"Report not found")
    inspection_id=UUID(str(rows[0]["inspection_id"]))
    link=report_service.download_link(inspection_id,user)
    import httpx
    try:
        response=httpx.get(link.url,timeout=30)
        response.raise_for_status()
    except httpx.HTTPError:
        raise HTTPException(502,"Report download temporarily unavailable")
    return Response(content=response.content,media_type="application/pdf",
                    headers={"Content-Disposition":f'attachment; filename="{link.filename}"'})


@router.post("/reports/{report_id}/email",status_code=204)
def email_report(report_id: UUID, body: dict, user: CurrentUser=Depends(get_current_user)):
    read_report(report_id,user)
    raise HTTPException(501, detail="Email delivery is not configured")


