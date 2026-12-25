"""Supabase Storage: validate uploaded originals, create temporary image links.

React uploads the original DIRECTLY to Storage (never through this API).
Before we accept it as an inspection we check, without downloading it:
  * the path is inside the caller's own folder of the organization,
  * the file really exists,
  * its size is within limits,
  * its REAL type (magic bytes) is JPEG or PNG, not just the file extension.
"""

import logging
import os
import re
from typing import NamedTuple
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from storage3.exceptions import StorageApiError

from app.core.config import get_settings
from app.core.supabase_client import get_supabase

logger = logging.getLogger(__name__)

ORIGINALS_BUCKET = "originals"

_UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
_PATH_RE = re.compile(
    rf"^(?P<org>{_UUID})/(?P<user>{_UUID})/"
    r"(?P<name>[A-Za-z0-9][A-Za-z0-9._-]{0,150})\.(?P<ext>jpg|jpeg|png)$",
    re.IGNORECASE,
)

# Test hook: tests inject an httpx.MockTransport here. Always None in production.
_TRANSPORT: httpx.BaseTransport | None = None


class StoredImage(NamedTuple):
    mime_type: str
    size_bytes: int


def _unprocessable(detail: str) -> HTTPException:
    return HTTPException(status_code=422, detail=detail)


# --------------------------------------------------------------- path ----
def validate_storage_path(path: str, organization_id: UUID, user_id: UUID) -> str:
    """Return the lower-case extension, or raise 422."""
    match = _PATH_RE.match(path)
    if match is None or ".." in path:
        raise _unprocessable(
            "Invalid storage_path. Expected "
            "'{organization_id}/{user_id}/{file-name}.jpg|.jpeg|.png' "
            "(letters, digits, dot, dash, underscore only)."
        )
    if match["org"].lower() != str(organization_id) or match["user"].lower() != str(user_id):
        raise _unprocessable(
            "storage_path must be inside your own folder of this organization."
        )
    return match["ext"].lower()


# --------------------------------------------------------- real type ----
def detect_image_type(head: bytes) -> str | None:
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    return None


def _signed_url(bucket: str, path: str, expires_in: int) -> str:
    res = get_supabase().storage.from_(bucket).create_signed_url(path, expires_in)
    return res.get("signedURL") or res["signedUrl"]


def _total_size(response: httpx.Response) -> int:
    content_range = response.headers.get("content-range", "")  # "bytes 0-15/12345"
    if "/" in content_range:
        tail = content_range.rsplit("/", 1)[1]
        if tail.isdigit():
            return int(tail)
    length = response.headers.get("content-length")
    if length and length.isdigit():
        return int(length)
    raise RuntimeError("storage did not report the file size")


def _fetch_head(url: str) -> tuple[bytes, int]:
    """First 16 bytes + total size, WITHOUT downloading the whole file."""
    with httpx.Client(timeout=10, transport=_TRANSPORT) as client:
        with client.stream("GET", url, headers={"Range": "bytes=0-15"}) as response:
            if response.status_code in (400, 404):
                raise FileNotFoundError(url)
            if response.status_code not in (200, 206):
                raise RuntimeError(f"storage answered HTTP {response.status_code}")
            head = b""
            for chunk in response.iter_bytes():
                head += chunk
                if len(head) >= 16:
                    break
            return head[:16], _total_size(response)


def inspect_original(path: str, expected_ext: str) -> StoredImage:
    settings = get_settings()
    try:
        url = _signed_url(ORIGINALS_BUCKET, path, 60)
        head, total = _fetch_head(url)
    except FileNotFoundError:
        raise _not_uploaded()
    except StorageApiError as exc:
        if str(exc.status) in ("400", "404"):
            raise _not_uploaded()
        logger.error("Storage error while checking an upload: %s", exc)
        raise _storage_down()
    except (httpx.HTTPError, RuntimeError) as exc:
        logger.error("Cannot read the uploaded file: %s", type(exc).__name__)
        raise _storage_down()

    if total < settings.min_image_bytes:
        raise _unprocessable("The file is too small to be a valid image.")
    if total > settings.max_image_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"The image is larger than {settings.max_image_bytes // (1024 * 1024)} MB.",
        )

    mime = detect_image_type(head)
    if mime is None:
        raise _unprocessable("The file is not a valid JPEG or PNG image.")
    expected = "image/jpeg" if expected_ext in ("jpg", "jpeg") else "image/png"
    if mime != expected:
        raise _unprocessable("The file extension does not match the real image type.")

    return StoredImage(mime_type=mime, size_bytes=total)


def _not_uploaded() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Uploaded file not found in storage. Upload it first, then create the inspection.",
    )


def _storage_down() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail="Storage temporarily unavailable. Try again.",
    )


# ------------------------------------------------------ signed links ----
def signed_urls(
    items: list[tuple[str, str]], expires_in: int
) -> dict[tuple[str, str], str]:
    """{(bucket, path): temporary url}. Files that cannot be signed are skipped."""
    by_bucket: dict[str, list[str]] = {}
    for bucket, path in items:
        by_bucket.setdefault(bucket, []).append(path)

    result: dict[tuple[str, str], str] = {}
    for bucket, paths in by_bucket.items():
        try:
            signed = get_supabase().storage.from_(bucket).create_signed_urls(paths, expires_in)
        except StorageApiError as exc:
            logger.error("Cannot sign urls in bucket %s: %s", bucket, exc)
            raise _storage_down()
        for item in signed:
            url = item.get("signedURL")
            if item.get("error") or not url:
                logger.warning("No signed url for %s/%s", bucket, item.get("path"))
                continue
            result[(bucket, item["path"])] = url
    return result


# ----------------------------------------------------------------------------
# Worker side: download a private file (original image, model weights)
# ----------------------------------------------------------------------------
def download_to_file(bucket: str, path: str, dest: str, *, max_bytes: int, timeout: float = 60) -> int:
    """Stream a private Storage object to `dest` (never fully in memory).

    Raises FileNotFoundError (object missing), ValueError (bigger than max_bytes),
    or httpx.HTTPError / RuntimeError / StorageApiError (storage trouble: retry later).
    Returns the number of bytes written.
    """
    url = _signed_url(bucket, path, 120)
    written = 0
    with httpx.Client(timeout=timeout, transport=_TRANSPORT) as client:
        with client.stream("GET", url) as response:
            if response.status_code in (400, 404):
                raise FileNotFoundError(path)
            if response.status_code != 200:
                raise RuntimeError(f"storage answered HTTP {response.status_code}")
            try:
                with open(dest, "wb") as out:
                    for chunk in response.iter_bytes():
                        written += len(chunk)
                        if written > max_bytes:
                            raise ValueError("file too large")
                        out.write(chunk)
            except BaseException:
                try:
                    os.remove(dest)
                except OSError:
                    pass
                raise
    return written


# ----------------------------------------------------------------------------
# Upload (reports) and download links with a file name
# ----------------------------------------------------------------------------
def upload_bytes(bucket: str, path: str, data: bytes, content_type: str) -> None:
    """Upload (or replace) a private object. Raises on any storage trouble."""
    get_supabase().storage.from_(bucket).upload(
        path, data, {"content-type": content_type, "upsert": "true"}
    )


def signed_download_url(bucket: str, path: str, expires_in: int, filename: str) -> str:
    """Signed link that makes the browser SAVE the file under `filename`."""
    res = get_supabase().storage.from_(bucket).create_signed_url(path, expires_in, {"download": filename})
    return res.get("signedURL") or res["signedUrl"]
