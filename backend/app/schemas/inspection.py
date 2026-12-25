from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class InspectionStatus(str, Enum):
    draft = "draft"
    queued = "queued"
    processing = "processing"
    completed = "completed"
    failed = "failed"


class InspectionCreate(BaseModel):
    """Body of POST /inspections.

    The image must already be uploaded by React, directly to Supabase Storage:
        bucket  originals
        path    {organization_id}/{user_id}/{any-name}.jpg|.jpeg|.png
    """

    # extra="forbid": unknown fields (e.g. a client trying to send "status") -> 422
    model_config = ConfigDict(extra="forbid")

    organization_id: UUID
    storage_path: str = Field(min_length=1, max_length=300)
    panel_id: UUID | None = None
    # Send the same key when retrying a request: no duplicate inspection.
    idempotency_key: str | None = Field(default=None, min_length=8, max_length=128)


class InspectionOut(BaseModel):
    id: UUID
    organization_id: UUID
    panel_id: UUID | None = None
    created_by: UUID
    status: InspectionStatus
    quality_passed: bool | None = None
    quality_warnings: list[str] = Field(default_factory=list)
    blur_score: float | None = None
    anomaly_score: float | None = None  # NOT a probability of a defect
    detector_version: str | None = None
    anomaly_version: str | None = None
    error_code: str | None = None
    error_message: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    created_at: datetime
    # True when the AI refused the image (blurry, dark...): the user must retake it.
    needs_retake: bool = False

    @model_validator(mode="after")
    def _compute_needs_retake(self) -> "InspectionOut":
        self.needs_retake = (
            self.status == InspectionStatus.completed and self.quality_passed is False
        )
        return self

    @model_validator(mode="before")
    @classmethod
    def _null_list_to_empty(cls, data):
        if isinstance(data, dict) and data.get("quality_warnings") is None:
            data = {**data, "quality_warnings": []}
        return data


class DetectionOut(BaseModel):
    index: int
    class_id: int
    class_name: str
    label_fr: str | None = None
    confidence: float
    bbox: list[int]  # [x1, y1, x2, y2] in ORIGINAL image pixels
    # False for 'clean' / 'normal': they describe a healthy panel, not a defect.
    is_defect: bool


class AnomalyOut(BaseModel):
    """A SUSPICIOUS region. It is not a classified defect."""

    index: int
    score: float
    bbox: list[int]


class ImageMeta(BaseModel):
    id: UUID
    kind: str
    mime_type: str | None = None
    size_bytes: int | None = None
    width: int | None = None
    height: int | None = None


class InspectionDetail(InspectionOut):
    detections: list[DetectionOut] = Field(default_factory=list)
    anomalies: list[AnomalyOut] = Field(default_factory=list)
    images: list[ImageMeta] = Field(default_factory=list)
    defect_count: int = 0  # detections with is_defect = true


class InspectionPage(BaseModel):
    items: list[InspectionOut]
    total: int
    limit: int
    offset: int


class SignedImage(BaseModel):
    kind: str
    url: str  # temporary link: do not store it
    expires_in: int
    width: int | None = None
    height: int | None = None
