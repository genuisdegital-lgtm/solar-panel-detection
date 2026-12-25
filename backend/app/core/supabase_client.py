from functools import lru_cache

from supabase import Client, create_client

from app.core.config import get_settings


@lru_cache
def get_supabase() -> Client:
    """Supabase client using the service_role key.

    WARNING: this key bypasses Row Level Security. Every query made with it
    must be preceded by an explicit permission check (app/security/permissions.py).
    """
    settings = get_settings()
    return create_client(
        settings.supabase_url,
        settings.supabase_service_role_key.get_secret_value(),
    )
