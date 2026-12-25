from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel


class ReportStatus(str, Enum):
    pending = "pending"
    processing = "processing"
    ready = "ready"
    failed = "failed"


class ReportOut(BaseModel):
    id: UUID
    inspection_id: UUID
    status: ReportStatus
    file_size_bytes: int | None = None
    summary: dict = {}
    error_code: str | None = None
    error_message: str | None = None  # safe text, written by the worker
    created_at: datetime
    completed_at: datetime | None = None


class ReportDownload(BaseModel):
    url: str
    expires_in: int
    filename: str
