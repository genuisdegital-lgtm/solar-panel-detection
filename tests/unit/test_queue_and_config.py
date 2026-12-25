import logging
from uuid import uuid4

import httpx
import pytest
from pydantic import ValidationError

from app.core import config
from app.core.config import Settings
from app.services import queue
from app.services import storage_service as ss

ENV = {"supabase_url": "https://x.supabase.co", "supabase_service_role_key": "sb_secret_abc123"}


def settings(**kw):
    return Settings(_env_file=None, **{**ENV, **kw})


# --------------------------------------------------------------- config
def test_redis_is_optional():
    assert settings().redis_url is None


@pytest.mark.parametrize("empty", ["", "   "])
def test_empty_redis_url_means_no_worker(empty):
    assert settings(redis_url=empty).redis_url is None


def test_upstash_tls_url_is_accepted_and_hidden():
    s = settings(redis_url="rediss://default:p4ss@host.upstash.io:6379")
    assert "p4ss" not in repr(s) and "p4ss" not in str(s)
    assert s.redis_url.get_secret_value().startswith("rediss://")


@pytest.mark.parametrize("bad", ["https://host.upstash.io", "host:6379", "redis.example.com"])
def test_non_redis_scheme_is_rejected_without_echoing_it(bad):
    with pytest.raises(ValidationError) as exc:
        settings(redis_url=bad)
    assert bad not in str(exc.value)


def test_default_engine_is_mock_and_unknown_engine_is_rejected():
    assert settings().ai_engine == "mock"
    with pytest.raises(ValidationError):
        settings(ai_engine="magic")


# ---------------------------------------------------------------- queue
def test_enqueue_without_redis_does_nothing(monkeypatch, caplog):
    monkeypatch.setattr(queue, "get_settings", lambda: settings())
    with caplog.at_level(logging.INFO):
        assert queue.enqueue_inspection(uuid4()) is False
    assert "no worker" in caplog.text


def test_enqueue_never_raises_when_the_broker_is_down_and_never_logs_the_url(monkeypatch, caplog):
    secret = "rediss://default:TOP-SECRET-PW@nowhere.invalid:6379"
    monkeypatch.setattr(queue, "get_settings", lambda: settings(redis_url=secret))

    class Boom:
        @staticmethod
        def apply_async(*a, **k):
            raise ConnectionError(f"cannot reach {secret}")

    import sys, types
    fake_tasks = types.ModuleType("app.worker.tasks")
    fake_tasks.process_inspection = Boom
    monkeypatch.setitem(sys.modules, "app.worker.tasks", fake_tasks)
    with caplog.at_level(logging.DEBUG):
        assert queue.enqueue_inspection(uuid4()) is False
    assert "TOP-SECRET-PW" not in caplog.text and "ConnectionError" in caplog.text


# ------------------------------------------------------- download helper
def transport(monkeypatch, handler):
    monkeypatch.setattr(ss, "_TRANSPORT", httpx.MockTransport(handler))
    monkeypatch.setattr(ss, "_signed_url", lambda b, p, e: "https://signed.test/x")


def test_download_writes_the_file(monkeypatch, tmp_path):
    transport(monkeypatch, lambda r: httpx.Response(200, content=b"hello" * 100))
    dest = tmp_path / "f.bin"
    assert ss.download_to_file("originals", "a/b.jpg", str(dest), max_bytes=10_000) == 500
    assert dest.read_bytes() == b"hello" * 100


def test_download_over_the_limit_leaves_no_partial_file(monkeypatch, tmp_path):
    transport(monkeypatch, lambda r: httpx.Response(200, content=b"x" * 5000))
    dest = tmp_path / "f.bin"
    with pytest.raises(ValueError):
        ss.download_to_file("originals", "a/b.jpg", str(dest), max_bytes=1000)
    assert not dest.exists()


@pytest.mark.parametrize("code", [400, 404])
def test_download_missing(monkeypatch, tmp_path, code):
    transport(monkeypatch, lambda r: httpx.Response(code))
    with pytest.raises(FileNotFoundError):
        ss.download_to_file("originals", "a/b.jpg", str(tmp_path / "f"), max_bytes=10)


def test_download_server_error(monkeypatch, tmp_path):
    transport(monkeypatch, lambda r: httpx.Response(503))
    with pytest.raises(RuntimeError):
        ss.download_to_file("originals", "a/b.jpg", str(tmp_path / "f"), max_bytes=10)


# ---------------------------------------------------------------- sweeper
def test_sweep_resends_stale_jobs_and_closes_exhausted_ones(monkeypatch):
    from app.repositories import inspection_repo
    from app.services import processing_service as ps

    ids = [str(uuid4()), str(uuid4())]
    monkeypatch.setattr(inspection_repo, "fail_exhausted", lambda **k: 2)
    monkeypatch.setattr(inspection_repo, "list_stale", lambda **k: ids)
    sent = []
    monkeypatch.setattr(queue, "enqueue_inspection", lambda i: sent.append(str(i)))
    assert ps.sweep() == 2 and sent == ids


# ----------------------------------------------------------- celery TLS
@pytest.fixture
def celery_module(monkeypatch):
    """Import app.worker.celery_app with a given REDIS_URL (it builds the app at import)."""
    import importlib
    import sys

    def load(url):
        monkeypatch.setenv("REDIS_URL", url)
        config.get_settings.cache_clear()
        sys.modules.pop("app.worker.celery_app", None)
        return importlib.import_module("app.worker.celery_app")

    yield load
    sys.modules.pop("app.worker.celery_app", None)
    monkeypatch.delenv("REDIS_URL", raising=False)
    config.get_settings.cache_clear()


def test_tls_broker_verifies_certificates_with_certifi(celery_module):
    import ssl

    import certifi

    app = celery_module("rediss://default:pw@h.upstash.io:6379").celery_app
    assert app.conf.broker_use_ssl["ssl_cert_reqs"] == ssl.CERT_REQUIRED  # never disabled
    assert app.conf.broker_use_ssl["ssl_ca_certs"] == certifi.where()


def test_plain_redis_url_has_no_tls(celery_module):
    assert not celery_module("redis://localhost:6379/0").celery_app.conf.broker_use_ssl


def test_httpx_request_urls_are_not_logged_at_info():
    """Signed Storage URLs contain a token: httpx's INFO request log must stay off."""
    import logging

    import app.main  # noqa: F401  (configures logging on import)

    assert logging.getLogger("httpx").getEffectiveLevel() >= logging.WARNING


def test_enqueue_report_without_redis_does_nothing(monkeypatch, caplog):
    monkeypatch.setattr(queue, "get_settings", lambda: settings())
    with caplog.at_level(logging.INFO):
        assert queue.enqueue_report(uuid4()) is False
    assert "no worker" in caplog.text


def test_enqueue_report_never_raises_and_never_logs_the_url(monkeypatch, caplog):
    import sys
    import types

    secret = "rediss://default:TOP-SECRET-PW@nowhere.invalid:6379"
    monkeypatch.setattr(queue, "get_settings", lambda: settings(redis_url=secret))

    class Boom:
        @staticmethod
        def apply_async(*a, **k):
            raise ConnectionError(f"cannot reach {secret}")

    fake_tasks = types.ModuleType("app.worker.tasks")
    fake_tasks.generate_report = Boom
    monkeypatch.setitem(sys.modules, "app.worker.tasks", fake_tasks)
    with caplog.at_level(logging.DEBUG):
        assert queue.enqueue_report(uuid4()) is False
    assert "TOP-SECRET-PW" not in caplog.text
