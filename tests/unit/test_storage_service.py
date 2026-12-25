import types
import uuid

import httpx
import pytest
from fastapi import HTTPException

from app.services import storage_service as ss
from tests.fakes import JPEG_HEAD, PNG_HEAD

ORG, USER = uuid.uuid4(), uuid.uuid4()


# ------------------------------------------------------------ magic bytes
def test_detect_image_type():
    assert ss.detect_image_type(JPEG_HEAD) == "image/jpeg"
    assert ss.detect_image_type(PNG_HEAD) == "image/png"
    assert ss.detect_image_type(b"GIF89a" + b"\x00" * 10) is None
    assert ss.detect_image_type(b"%PDF-1.7\n" + b"\x00" * 7) is None
    assert ss.detect_image_type(b"") is None


# ------------------------------------------------------------------ paths
def test_valid_path_returns_the_extension():
    assert ss.validate_storage_path(f"{ORG}/{USER}/a-b_c.1.JPG", ORG, USER) == "jpg"
    assert ss.validate_storage_path(f"{ORG}/{USER}/x.png", ORG, USER) == "png"


def test_uppercase_uuids_in_the_path_are_accepted():
    path = f"{str(ORG).upper()}/{str(USER).upper()}/x.jpg"
    assert ss.validate_storage_path(path, ORG, USER) == "jpg"


@pytest.mark.parametrize("path", [
    f"{ORG}/{USER}/../x.jpg", f"{ORG}/{USER}/x.gif", f"{ORG}/{USER}/x", f"{ORG}/{USER}/",
    f"{ORG}/{USER}/sub/x.jpg", f"{ORG}/x.jpg", "", "x.jpg", f"{ORG}/{USER}/a b.jpg",
    f"{ORG}/{USER}/%2e%2e.jpg",
])
def test_bad_paths_are_rejected(path):
    with pytest.raises(HTTPException) as exc:
        ss.validate_storage_path(path, ORG, USER)
    assert exc.value.status_code == 422


# -------------------------------------------------------- _fetch_head (HTTP)
def use_transport(monkeypatch, handler):
    monkeypatch.setattr(ss, "_TRANSPORT", httpx.MockTransport(handler))


def test_fetch_head_reads_range_response(monkeypatch):
    def handler(request):
        assert request.headers["range"] == "bytes=0-15"
        return httpx.Response(206, content=JPEG_HEAD, headers={"content-range": "bytes 0-15/123456"})

    use_transport(monkeypatch, handler)
    assert ss._fetch_head("https://signed.test/x") == (JPEG_HEAD, 123456)


def test_fetch_head_when_server_ignores_range(monkeypatch):
    big = JPEG_HEAD + b"\x00" * 100_000

    use_transport(monkeypatch, lambda r: httpx.Response(200, content=big))
    head, total = ss._fetch_head("https://signed.test/x")
    assert head == JPEG_HEAD and total == len(big)


@pytest.mark.parametrize("code", [400, 404])
def test_fetch_head_missing_file(monkeypatch, code):
    use_transport(monkeypatch, lambda r: httpx.Response(code, json={"error": "nope"}))
    with pytest.raises(FileNotFoundError):
        ss._fetch_head("https://signed.test/x")


def test_fetch_head_server_error(monkeypatch):
    use_transport(monkeypatch, lambda r: httpx.Response(500))
    with pytest.raises(RuntimeError):
        ss._fetch_head("https://signed.test/x")


def test_fetch_head_without_size_information(monkeypatch):
    use_transport(monkeypatch, lambda r: httpx.Response(
        200, content=iter([JPEG_HEAD])))  # streamed body: no Content-Length
    with pytest.raises(RuntimeError):
        ss._fetch_head("https://signed.test/x")


def test_inspect_original_network_failure_is_502(monkeypatch):
    def handler(request):
        raise httpx.ConnectError("down")

    use_transport(monkeypatch, handler)
    monkeypatch.setattr(ss, "_signed_url", lambda b, p, e: "https://signed.test/x")
    with pytest.raises(HTTPException) as exc:
        ss.inspect_original(f"{ORG}/{USER}/x.jpg", "jpg")
    assert exc.value.status_code == 502


# -------------------------------------------------------------- signed urls
class FakeBucket:
    def __init__(self, answer):
        self.answer = answer
        self.calls = []

    def create_signed_urls(self, paths, expires_in):
        self.calls.append((paths, expires_in))
        return self.answer


def fake_supabase(buckets):
    storage = types.SimpleNamespace(from_=lambda name: buckets[name])
    return types.SimpleNamespace(storage=storage)


def test_signed_urls_groups_by_bucket_and_skips_failures(monkeypatch):
    originals = FakeBucket([
        {"path": "a.jpg", "signedURL": "https://x/a", "error": None},
        {"path": "b.jpg", "signedURL": None, "error": "Object not found"},
    ])
    processed = FakeBucket([{"path": "o.png", "signedURL": "https://x/o", "error": None}])
    monkeypatch.setattr(ss, "get_supabase", lambda: fake_supabase({"originals": originals, "processed": processed}))

    urls = ss.signed_urls([("originals", "a.jpg"), ("originals", "b.jpg"), ("processed", "o.png")], 600)

    assert urls == {("originals", "a.jpg"): "https://x/a", ("processed", "o.png"): "https://x/o"}
    assert originals.calls == [(["a.jpg", "b.jpg"], 600)]  # ONE call per bucket
    assert processed.calls == [(["o.png"], 600)]
