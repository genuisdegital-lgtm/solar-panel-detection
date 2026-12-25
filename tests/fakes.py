"""An in-memory stand-in for Supabase, mirroring the SQL functions of migration 006.

It replaces the repositories and the low-level storage calls, so the REAL
services, routes, validation and permission logic are what the tests exercise.
(The SQL itself is tested separately against a real Postgres.)
"""

import itertools
import uuid
from datetime import datetime, timedelta, timezone

from postgrest.exceptions import APIError
from storage3.exceptions import StorageApiError

JPEG_HEAD = b"\xff\xd8\xff\xe0" + b"\x00" * 12
PNG_HEAD = b"\x89PNG\r\n\x1a\n" + b"\x00" * 8
HTML_HEAD = b"<html><body>hi!</body>"[:16]

BASE_TIME = datetime(2026, 12, 19, 12, 0, tzinfo=timezone.utc)


def uid() -> str:
    return str(uuid.uuid4())


class FakeDB:
    def __init__(self):
        self.members: dict[tuple[str, str], str] = {}  # (org, user) -> role
        self.panels: dict[str, str] = {}  # panel -> org
        self.inspections: dict[str, dict] = {}
        self.images: list[dict] = []
        self.detections: list[dict] = []
        self.anomalies: list[dict] = []
        self.classes: dict[str, list[dict]] = {}  # model_id -> classes
        self.files: dict[str, tuple[bytes, int]] = {}  # storage path -> (head, size)
        self.enqueued: list[str] = []
        self.created_orgs: list[tuple[str, str]] = []
        self.storage_calls = 0
        self.storage_error: StorageApiError | None = None
        self._clock = itertools.count()

    # ------------------------------------------------------------ seeding
    def add_member(self, org, user, role):
        self.members[(str(org), str(user))] = role

    def add_file(self, path, head=JPEG_HEAD, size=5_000):
        self.files[path] = (head, size)

    def add_panel(self, org) -> str:
        panel = uid()
        self.panels[panel] = str(org)
        return panel

    def seed_inspection(self, org, user, **overrides) -> str:
        inspection_id = overrides.pop("id", uid())
        row = {
            "id": inspection_id,
            "organization_id": str(org),
            "panel_id": None,
            "created_by": str(user),
            "status": "queued",
            "quality_passed": None,
            "quality_warnings": [],
            "blur_score": None,
            "anomaly_score": None,
            "detector_model_id": None,
            "anomaly_model_id": None,
            "detector_version": None,
            "anomaly_version": None,
            "error_code": None,
            "error_message": None,
            "attempts": 0,
            "idempotency_key": None,
            "started_at": None,
            "completed_at": None,
            "created_at": (BASE_TIME + timedelta(minutes=next(self._clock))).isoformat(),
            "updated_at": BASE_TIME.isoformat(),
        }
        row.update(overrides)
        self.inspections[inspection_id] = row
        return inspection_id

    def add_image(self, inspection_id, kind="original", bucket="originals", path=None, **extra):
        row = self.inspections[inspection_id]
        self.images.append(
            {
                "id": uid(),
                "inspection_id": inspection_id,
                "kind": kind,
                "storage_bucket": bucket,
                "storage_path": path or f"{row['organization_id']}/{row['created_by']}/{uid()}.jpg",
                "mime_type": "image/jpeg",
                "size_bytes": 5000,
                "width": None,
                "height": None,
                **extra,
            }
        )

    def add_detection(self, inspection_id, index, class_id, class_name, conf=0.9, bbox=(1, 2, 30, 40)):
        self.detections.append(
            {
                "inspection_id": inspection_id,
                "detection_index": index,
                "class_id": class_id,
                "class_name": class_name,
                "confidence": conf,
                "x1": bbox[0], "y1": bbox[1], "x2": bbox[2], "y2": bbox[3],
            }
        )

    # --------------------------------------------- fake repositories ----
    def get_role(self, user_id, organization_id):
        return self.members.get((str(organization_id), str(user_id)))

    def list_memberships(self, user_id):
        return [
            {"organization_id": org, "role": role}
            for (org, user), role in self.members.items()
            if user == str(user_id)
        ]

    def create_inspection(self, *, organization_id, user_id, panel_id, idempotency_key,
                          storage_bucket, storage_path, mime_type, size_bytes):
        org, user = str(organization_id), str(user_id)
        if (org, user) not in self.members:
            raise APIError({"code": "42501", "message": "not a member"})
        if idempotency_key:
            for row in self.inspections.values():
                if (row["organization_id"], row["created_by"], row["idempotency_key"]) == (org, user, idempotency_key):
                    return {"id": row["id"], "created": False}
        if any(i["storage_path"] == storage_path for i in self.images):
            raise APIError({"code": "23505", "message": "duplicate key"})
        if panel_id is not None and self.panels.get(str(panel_id)) != org:
            raise APIError({"code": "23503", "message": "foreign key"})
        inspection_id = self.seed_inspection(org, user, panel_id=str(panel_id) if panel_id else None,
                                             idempotency_key=idempotency_key)
        self.images.append({
            "id": uid(), "inspection_id": inspection_id, "kind": "original",
            "storage_bucket": storage_bucket, "storage_path": storage_path,
            "mime_type": mime_type, "size_bytes": size_bytes, "width": None, "height": None,
        })
        return {"id": inspection_id, "created": True}

    def find_by_idempotency_key(self, organization_id, user_id, key):
        for row in self.inspections.values():
            if (row["organization_id"], row["created_by"], row["idempotency_key"]) == (
                str(organization_id), str(user_id), key):
                return row
        return None

    def get_inspection(self, inspection_id):
        return self.inspections.get(str(inspection_id))

    def list_page(self, *, organization_id, created_by, status, limit, offset):
        rows = [r for r in self.inspections.values() if r["organization_id"] == str(organization_id)]
        if created_by is not None:
            rows = [r for r in rows if r["created_by"] == str(created_by)]
        if status is not None:
            rows = [r for r in rows if r["status"] == status]
        rows.sort(key=lambda r: r["created_at"], reverse=True)
        return rows[offset:offset + limit], len(rows)

    def list_detections(self, inspection_id):
        return sorted((d for d in self.detections if d["inspection_id"] == str(inspection_id)),
                      key=lambda d: d["detection_index"])

    def list_anomalies(self, inspection_id):
        return [a for a in self.anomalies if a["inspection_id"] == str(inspection_id)]

    def list_images(self, inspection_id):
        return [i for i in self.images if i["inspection_id"] == str(inspection_id)]

    def panel_exists(self, panel_id, organization_id):
        return self.panels.get(str(panel_id)) == str(organization_id)

    def list_classes(self, model_id):
        return self.classes.get(str(model_id), [])

    def create_organization(self, name, user_id):
        org = uuid.uuid4()
        self.created_orgs.append((name, str(user_id)))
        self.members[(str(org), str(user_id))] = "manager"
        return org

    # ----------------------------------------------- fake storage ----
    def signed_url(self, bucket, path, expires_in):
        self.storage_calls += 1
        if self.storage_error is not None:
            raise self.storage_error
        if path not in self.files:
            raise StorageApiError("Object not found", "NotFound", 404)
        return f"https://signed.test/{path}"

    def fetch_head(self, url):
        self.storage_calls += 1
        path = url.removeprefix("https://signed.test/")
        return self.files[path]

    def signed_urls(self, items, expires_in):
        return {(b, p): f"https://signed.test/{b}/{p}?token=abc" for b, p in items}

    # --------------------------------------------------- installing ----
    def install(self, monkeypatch):
        from app.repositories import (image_repo, inspection_repo, membership_repo,
                                       model_repo, organization_repo, panel_repo)
        from app.services import queue, storage_service

        monkeypatch.setattr(membership_repo, "get_role", self.get_role)
        monkeypatch.setattr(membership_repo, "list_for_user", self.list_memberships)
        monkeypatch.setattr(inspection_repo, "create", self.create_inspection)
        monkeypatch.setattr(inspection_repo, "find_by_idempotency_key", self.find_by_idempotency_key)
        monkeypatch.setattr(inspection_repo, "get", self.get_inspection)
        monkeypatch.setattr(inspection_repo, "list_page", self.list_page)
        monkeypatch.setattr(inspection_repo, "list_detections", self.list_detections)
        monkeypatch.setattr(inspection_repo, "list_anomalies", self.list_anomalies)
        monkeypatch.setattr(image_repo, "list_for_inspection", self.list_images)
        monkeypatch.setattr(panel_repo, "exists_in_org", self.panel_exists)
        monkeypatch.setattr(model_repo, "list_classes", self.list_classes)
        monkeypatch.setattr(organization_repo, "create", self.create_organization)
        monkeypatch.setattr(queue, "enqueue_inspection", lambda i: self.enqueued.append(str(i)))
        # Only the lowest storage layer is faked: inspect_original() itself is REAL.
        monkeypatch.setattr(storage_service, "_signed_url", self.signed_url)
        monkeypatch.setattr(storage_service, "_fetch_head", self.fetch_head)
        monkeypatch.setattr(storage_service, "signed_urls", self.signed_urls)
