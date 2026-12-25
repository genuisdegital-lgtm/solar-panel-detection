"""Business rules for inspections.

Reminder: the repositories use the service_role key (RLS bypassed), so every
function here must check permissions BEFORE reading or writing:
  * manager     -> all inspections of the organization
  * technician  -> only the inspections they created
  * anyone else -> 404 (never 403: do not reveal that an inspection exists)
"""

from uuid import UUID

from fastapi import HTTPException, status
from postgrest.exceptions import APIError

from app.core.config import get_settings
from app.core.errors import http_error_from_db
from app.repositories import image_repo, inspection_repo, membership_repo, model_repo, panel_repo
from app.schemas.inspection import (
    AnomalyOut,
    DetectionOut,
    ImageMeta,
    InspectionCreate,
    InspectionDetail,
    InspectionOut,
    InspectionPage,
    InspectionStatus,
    SignedImage,
)
from app.schemas.user import CurrentUser, OrgRole
from app.security.permissions import get_membership
from app.services import queue, storage_service


def _not_found() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inspection not found")


# ----------------------------------------------------------- create ----
def create(body: InspectionCreate, user: CurrentUser, *, enqueue: bool = True) -> tuple[InspectionOut, bool]:
    """Returns (inspection, created). created=False: replay of an earlier request."""
    get_membership(user, body.organization_id)  # 403 if not a member
    extension = storage_service.validate_storage_path(
        body.storage_path, body.organization_id, user.id
    )

    # Same request sent twice (network retry): answer without re-checking Storage.
    if body.idempotency_key:
        existing = inspection_repo.find_by_idempotency_key(
            body.organization_id, user.id, body.idempotency_key
        )
        if existing:
            return InspectionOut.model_validate(existing), False

    if body.panel_id is not None and not panel_repo.exists_in_org(
        body.panel_id, body.organization_id
    ):
        raise HTTPException(
            status_code=422,
            detail="Panel not found in this organization",
        )

    stored = storage_service.inspect_original(body.storage_path, extension)

    try:
        result = inspection_repo.create(
            organization_id=body.organization_id,
            user_id=user.id,
            panel_id=body.panel_id,
            idempotency_key=body.idempotency_key,
            storage_bucket=storage_service.ORIGINALS_BUCKET,
            storage_path=body.storage_path,
            mime_type=stored.mime_type,
            size_bytes=stored.size_bytes,
        )
    except APIError as exc:
        http_exc = http_error_from_db(exc)
        if http_exc is None:
            raise
        raise http_exc from exc

    row = inspection_repo.get(UUID(str(result["id"])))
    if row is None:  # cannot happen: the function just created it
        raise RuntimeError("inspection disappeared right after creation")

    out = InspectionOut.model_validate(row)
    created = bool(result["created"])
    if created and enqueue:
        queue.enqueue_inspection(out.id)
    return out, created


# ------------------------------------------------------------ read ----
def _get_visible(inspection_id: UUID, user: CurrentUser) -> dict:
    row = inspection_repo.get(inspection_id)
    if row is None:
        raise _not_found()
    role = membership_repo.get_role(user.id, UUID(str(row["organization_id"])))
    if role is None:
        raise _not_found()
    if role != OrgRole.manager.value and str(row["created_by"]) != str(user.id):
        raise _not_found()
    return row


get_visible = _get_visible  # public name for other services (reports): same visibility rules


def list_for_user(
    user: CurrentUser,
    organization_id: UUID,
    status_filter: InspectionStatus | None,
    limit: int,
    offset: int,
) -> InspectionPage:
    membership = get_membership(user, organization_id)  # 403 if not a member
    created_by = None if membership.role == OrgRole.manager else user.id
    rows, total = inspection_repo.list_page(
        organization_id=organization_id,
        created_by=created_by,
        status=status_filter.value if status_filter else None,
        limit=limit,
        offset=offset,
    )
    return InspectionPage(
        items=[InspectionOut.model_validate(r) for r in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


def get_detail(inspection_id: UUID, user: CurrentUser) -> InspectionDetail:
    row = _get_visible(inspection_id, user)
    base = InspectionOut.model_validate(row)

    classes: dict[int, dict] = {}
    if row.get("detector_model_id"):
        classes = {
            c["class_id"]: c for c in model_repo.list_classes(UUID(str(row["detector_model_id"])))
        }

    detections = []
    for d in inspection_repo.list_detections(base.id):
        known = classes.get(d["class_id"])
        detections.append(
            DetectionOut(
                index=d["detection_index"],
                class_id=d["class_id"],
                class_name=d["class_name"],
                label_fr=known["label_fr"] if known else None,
                confidence=float(d["confidence"]),
                bbox=[d["x1"], d["y1"], d["x2"], d["y2"]],
                # Unknown class: count it as a defect rather than hide a possible problem.
                is_defect=known["is_defect"] if known else True,
            )
        )

    anomalies = [
        AnomalyOut(
            index=a["region_index"],
            score=float(a["score"]),
            bbox=[a["x1"], a["y1"], a["x2"], a["y2"]],
        )
        for a in inspection_repo.list_anomalies(base.id)
    ]

    images = [
        ImageMeta(
            id=i["id"],
            kind=i["kind"],
            mime_type=i.get("mime_type"),
            size_bytes=i.get("size_bytes"),
            width=i.get("width"),
            height=i.get("height"),
        )
        for i in image_repo.list_for_inspection(base.id)
    ]

    return InspectionDetail(
        **base.model_dump(),
        detections=detections,
        anomalies=anomalies,
        images=images,
        defect_count=sum(1 for d in detections if d.is_defect),
    )


def get_signed_images(inspection_id: UUID, user: CurrentUser) -> list[SignedImage]:
    row = _get_visible(inspection_id, user)
    images = image_repo.list_for_inspection(UUID(str(row["id"])))
    if not images:
        return []

    ttl = get_settings().signed_url_ttl_seconds
    urls = storage_service.signed_urls(
        [(i["storage_bucket"], i["storage_path"]) for i in images], ttl
    )
    return [
        SignedImage(
            kind=i["kind"],
            url=urls[(i["storage_bucket"], i["storage_path"])],
            expires_in=ttl,
            width=i.get("width"),
            height=i.get("height"),
        )
        for i in images
        if (i["storage_bucket"], i["storage_path"]) in urls
    ]
