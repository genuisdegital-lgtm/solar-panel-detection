from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response

from app.schemas.inspection import (
    InspectionCreate,
    InspectionDetail,
    InspectionOut,
    InspectionPage,
    InspectionStatus,
    SignedImage,
)
from app.schemas.report import ReportDownload, ReportOut, ReportStatus
from app.schemas.user import CurrentUser
from app.security.auth import get_current_user
from app.services import inspection_service, report_service

router = APIRouter(prefix="/inspections", tags=["inspections"])


@router.post(
    "",
    response_model=InspectionOut,
    status_code=201,
    summary="Create an inspection from an image already uploaded to Storage",
)
def create_inspection(
    body: InspectionCreate,
    response: Response,
    user: CurrentUser = Depends(get_current_user),
) -> InspectionOut:
    """201 = created and queued. 200 = same idempotency_key as an earlier call
    (the existing inspection is returned, nothing new is queued)."""
    inspection, created = inspection_service.create(body, user)
    if not created:
        response.status_code = 200
    return inspection


@router.get("", response_model=InspectionPage, summary="Inspection history of an organization")
def list_inspections(
    organization_id: UUID,
    status: InspectionStatus | None = None,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: CurrentUser = Depends(get_current_user),
) -> InspectionPage:
    """Managers see every inspection of the organization; technicians only their own."""
    return inspection_service.list_for_user(user, organization_id, status, limit, offset)


@router.get("/{inspection_id}", response_model=InspectionDetail, summary="Status and results")
def read_inspection(
    inspection_id: UUID,
    user: CurrentUser = Depends(get_current_user),
) -> InspectionDetail:
    return inspection_service.get_detail(inspection_id, user)


@router.get(
    "/{inspection_id}/images",
    response_model=list[SignedImage],
    summary="Temporary links to the images of an inspection",
)
def read_inspection_images(
    inspection_id: UUID,
    response: Response,
    user: CurrentUser = Depends(get_current_user),
) -> list[SignedImage]:
    response.headers["Cache-Control"] = "no-store"  # links expire: never cache them
    return inspection_service.get_signed_images(inspection_id, user)


# ------------------------------------------------------------------ reports
@router.post(
    "/{inspection_id}/report",
    response_model=ReportOut,
    status_code=202,
    summary="Ask for the PDF report of a completed inspection (idempotent)",
)
def request_report(
    inspection_id: UUID,
    response: Response,
    user: CurrentUser = Depends(get_current_user),
) -> ReportOut:
    """202 = being generated (poll GET .../report). 200 = already ready."""
    report = report_service.request(inspection_id, user)
    if report.status is ReportStatus.ready:
        response.status_code = 200
    return report


@router.get("/{inspection_id}/report", response_model=ReportOut, summary="Status of the report")
def get_report(inspection_id: UUID, user: CurrentUser = Depends(get_current_user)) -> ReportOut:
    return report_service.get(inspection_id, user)


@router.get(
    "/{inspection_id}/report/download",
    response_model=ReportDownload,
    summary="Short-lived link to download the PDF",
)
def download_report(
    inspection_id: UUID,
    response: Response,
    user: CurrentUser = Depends(get_current_user),
) -> ReportDownload:
    response.headers["Cache-Control"] = "no-store"
    return report_service.download_link(inspection_id, user)
