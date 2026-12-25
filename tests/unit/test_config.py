import base64
import json

import pytest
from pydantic import ValidationError

from app.core.config import Settings

URL = "https://testproj.supabase.co"


def make(key: str) -> Settings:
    # _env_file=None: ignore any real backend/.env while testing
    return Settings(supabase_url=URL, supabase_service_role_key=key, _env_file=None)


def fake_legacy_jwt(role: str) -> str:
    enc = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b"=").decode()
    return f"{enc({'alg': 'HS256'})}.{enc({'role': role})}.signature"


def test_secret_key_is_accepted():
    assert make("sb_secret_abc123").supabase_service_role_key.get_secret_value() == "sb_secret_abc123"


def test_legacy_service_role_key_is_accepted():
    key = fake_legacy_jwt("service_role")
    assert make(key).supabase_service_role_key.get_secret_value() == key


def test_publishable_key_is_rejected():
    with pytest.raises(ValidationError, match="PUBLIC key"):
        make("sb_publishable_abc123")


def test_legacy_anon_key_is_rejected():
    with pytest.raises(ValidationError, match="PUBLIC key"):
        make(fake_legacy_jwt("anon"))


def test_empty_key_is_rejected():
    with pytest.raises(ValidationError, match="empty"):
        make("   ")


def test_surrounding_whitespace_is_stripped():
    assert make("  sb_secret_abc\n").supabase_service_role_key.get_secret_value() == "sb_secret_abc"


def test_rejected_key_is_not_echoed_in_the_error():
    with pytest.raises(ValidationError) as exc:
        make("sb_publishable_VERYSECRETVALUE")
    assert "VERYSECRETVALUE" not in str(exc.value)
