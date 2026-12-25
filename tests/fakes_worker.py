"""In-memory mirror of the worker SQL functions (migration 007).

The real SQL is tested against Postgres; here the REAL processing service,
result validation and retry logic run against this stand-in.
"""

from postgrest.exceptions import APIError

from tests.fakes import uid


class FakeWorkerDB:
    def __init__(self):
        self.jobs: dict[str, dict] = {}
        self.completed_payloads: dict[str, dict] = {}
        self.downloads: dict[str, bytes | Exception] = {}  # storage path -> bytes or error to raise
        self.complete_error: Exception | None = None
        self.fail_calls: list[dict] = []

    def add_job(self, *, status="queued", attempts=0, path=None, bucket="originals") -> str:
        jid = uid()
        path = path or f"{uid()}/{uid()}/photo.jpg"
        self.jobs[jid] = {"id": jid, "status": status, "attempts": attempts,
                          "storage_bucket": bucket, "storage_path": path,
                          "error_code": None, "error_message": None}
        return jid

    # ---- repository stand-ins (same signatures as inspection_repo) ----
    def claim(self, inspection_id, *, max_attempts, stale_minutes):
        j = self.jobs.get(str(inspection_id))
        if not j or j["status"] != "queued" or j["attempts"] >= max_attempts:
            return None
        j["status"], j["attempts"] = "processing", j["attempts"] + 1
        return {"id": j["id"], "organization_id": uid(), "attempts": j["attempts"],
                "storage_bucket": j["storage_bucket"], "storage_path": j["storage_path"]}

    def complete(self, inspection_id, payload):
        if self.complete_error:
            raise self.complete_error
        j = self.jobs[str(inspection_id)]
        if j["status"] != "processing":
            return False
        j["status"] = "completed"
        self.completed_payloads[str(inspection_id)] = payload
        return True

    def fail(self, inspection_id, *, code, message, requeue):
        self.fail_calls.append({"code": code, "message": message, "requeue": requeue})
        j = self.jobs[str(inspection_id)]
        if j["status"] != "processing":
            return False
        j["status"] = "queued" if requeue else "failed"
        j["error_code"], j["error_message"] = code, message
        return True

    def download(self, bucket, path, dest, *, max_bytes, timeout=60):
        data = self.downloads.get(path)
        if isinstance(data, Exception):
            raise data
        if data is None:
            raise FileNotFoundError(path)
        if len(data) > max_bytes:
            raise ValueError("too big")
        with open(dest, "wb") as fh:
            fh.write(data)
        return len(data)

    def install(self, monkeypatch):
        from app.repositories import inspection_repo
        from app.services import storage_service

        monkeypatch.setattr(inspection_repo, "claim", self.claim)
        monkeypatch.setattr(inspection_repo, "complete", self.complete)
        monkeypatch.setattr(inspection_repo, "fail", self.fail)
        monkeypatch.setattr(storage_service, "download_to_file", self.download)


def api_error(code="XX000"):
    return APIError({"message": "db exploded: secret-detail", "code": code, "details": "", "hint": ""})
