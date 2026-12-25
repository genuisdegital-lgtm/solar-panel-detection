from enum import Enum
from uuid import UUID

from pydantic import BaseModel


class OrgRole(str, Enum):
    manager = "manager"
    technician = "technician"


class CurrentUser(BaseModel):
    id: UUID
    email: str | None = None


class OrgMembership(BaseModel):
    organization_id: UUID
    role: OrgRole


class MeOut(BaseModel):
    id: UUID
    email: str | None = None
    memberships: list[OrgMembership]
    full_name: str = ""
    job_title: str = ""
    default_site: str = ""
    initials: str = ""
    avatar_url: str | None = None
