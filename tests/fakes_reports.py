"""In-memory mirror of migration 008 (report functions) + report storage.

Built on top of FakeDB (inspections, images, detections). The SQL itself is tested
against a real Postgres; here the REAL services, routes and PDF code run.
"""

from postgrest.exceptions import APIError

from tests.fakes import BASE_TIME, FakeDB, uid


class FakeReports:
    def __init__(self, db: FakeDB):
        self.db = db
        self.reports: dict[str, dict] = {}  # report id -> row
        self.enqueued: list[str] = []
        self.org_names: dict[str, str] = {}
        self.profiles: dict[str, str] = {}
        self.panel_labels: dict[str, str] = {}
        self.metrics: dict[str, dict] = {}
        self.blobs: dict[tuple[str, str], bytes] = {}  # (bucket, path) -> bytes (originals AND reports)
        self.upload_error: Exception | None = None
        self.complete_error: Exception | None = None
        self.uploads: list[tuple[str, str]] = []
        self.completed: list[dict] = []

    # ------------------------------------------------------------ seeding
    def seed_report(self, inspection_id, status="pending", **extra) -> str:
        insp = self.db.inspections[str(inspection_id)]
        rid = uid()
        self.reports[rid] = {
            "id": rid, "inspection_id": str(inspection_id), "organization_id": insp["organization_id"],
            "generated_by": insp["created_by"], "status": status, "storage_bucket": "results",
            "storage_path": None, "file_size_bytes": None, "summary": {}, "attempts": 0,
            "error_code": None, "error_message": None, "created_at": BASE_TIME.isoformat(),
            "completed_at": None, **extra,
        }
        return rid

    def by_inspection(self, inspection_id):
        return next((r for r in self.reports.values() if r["inspection_id"] == str(inspection_id)), None)

    # ------------------------------------------------ repo stand-ins (SQL mirror)
    def request(self, inspection_id, organization_id, user_id):
        insp = self.db.inspections.get(str(inspection_id))
        if insp is None or insp["organization_id"] != str(organization_id):
            raise APIError({"code": "P0002", "message": "inspection not found"})
        if insp["status"] != "completed" or not insp["quality_passed"]:
            raise APIError({"code": "55000", "message": "not ready"})
        existing = self.by_inspection(inspection_id)
        if existing is None:
            rid = self.seed_report(inspection_id, generated_by=str(user_id))
            return {"id": rid, "status": "pending", "created": True}
        if existing["status"] == "failed":
            existing.update(status="pending", attempts=0, error_code=None, error_message=None)
            return {"id": existing["id"], "status": "pending", "created": True}
        return {"id": existing["id"], "status": existing["status"], "created": False}

    def get_by_inspection(self, inspection_id):
        r = self.by_inspection(inspection_id)
        return dict(r) if r else None

    def claim(self, report_id, *, max_attempts, stale_minutes):
        r = self.reports.get(str(report_id))
        if not r or r["status"] != "pending" or r["attempts"] >= max_attempts:
            return None
        r["status"], r["attempts"] = "processing", r["attempts"] + 1
        return {"id": r["id"], "inspection_id": r["inspection_id"],
                "organization_id": r["organization_id"], "attempts": r["attempts"]}

    def complete(self, report_id, *, storage_path, size_bytes, summary):
        if self.complete_error:
            raise self.complete_error
        r = self.reports[str(report_id)]
        if r["status"] != "processing":
            return False
        r.update(status="ready", storage_path=storage_path, file_size_bytes=size_bytes, summary=summary)
        self.completed.append(dict(r))
        return True

    def fail(self, report_id, *, code, message, requeue):
        r = self.reports[str(report_id)]
        if r["status"] != "processing":
            return False
        r.update(status="pending" if requeue else "failed", error_code=code, error_message=message)
        return True

    # ----------------------------------------------------- storage stand-ins
    def download(self, bucket, path, dest, *, max_bytes, timeout=60):
        data = self.blobs.get((bucket, path))
        if isinstance(data, Exception):
            raise data
        if data is None:
            raise FileNotFoundError(path)
        if len(data) > max_bytes:
            raise ValueError("too big")
        with open(dest, "wb") as fh:
            fh.write(data)
        return len(data)

    def upload(self, bucket, path, data, content_type):
        if self.upload_error:
            raise self.upload_error
        self.blobs[(bucket, path)] = data
        self.uploads.append((bucket, path))

    def signed_download(self, bucket, path, expires_in, filename):
        return f"https://signed.test/{bucket}/{path}?download={filename}&token=abc"

    # --------------------------------------------------------- installing
    def install(self, monkeypatch):
        from app.repositories import model_repo, organization_repo, panel_repo, profile_repo, report_repo
        from app.services import queue, storage_service

        monkeypatch.setattr(report_repo, "request", self.request)
        monkeypatch.setattr(report_repo, "get_by_inspection", self.get_by_inspection)
        monkeypatch.setattr(report_repo, "claim", self.claim)
        monkeypatch.setattr(report_repo, "complete", self.complete)
        monkeypatch.setattr(report_repo, "fail", self.fail)
        monkeypatch.setattr(organization_repo, "get_name", lambda o: self.org_names.get(str(o), "Org"))
        monkeypatch.setattr(profile_repo, "get_full_name", lambda u: self.profiles.get(str(u)))
        monkeypatch.setattr(panel_repo, "get_label", lambda p, o: self.panel_labels.get(str(p)))
        monkeypatch.setattr(model_repo, "get_metrics", lambda m: self.metrics.get(str(m), {}))
        monkeypatch.setattr(queue, "enqueue_report", lambda r: self.enqueued.append(str(r)))
        monkeypatch.setattr(storage_service, "download_to_file", self.download)
        monkeypatch.setattr(storage_service, "upload_bytes", self.upload)
        monkeypatch.setattr(storage_service, "signed_download_url", self.signed_download)
