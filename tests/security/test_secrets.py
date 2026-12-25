from app.core.config import get_settings

SECRET = "test-service-role-key-do-not-leak"


def test_service_role_key_is_hidden_in_settings_repr():
    assert SECRET not in repr(get_settings())
    assert SECRET not in str(get_settings())


def test_service_role_key_is_never_in_api_responses(client, make_token, bearer, monkeypatch):
    from app.repositories import membership_repo

    monkeypatch.setattr(membership_repo, "list_for_user", lambda user_id: [])
    for path, headers in [
        ("/health", {}),
        ("/api/v1/me", {}),  # 401 body
        ("/api/v1/me", bearer(make_token())),
        ("/openapi.json", {}),
    ]:
        assert SECRET not in client.get(path, headers=headers).text
