"""Log in to Supabase, then call YOUR local API with the token. No copy/paste.

Run from the backend/ folder, with the server already running:

    python scripts/check_login.py          (Windows: python scripts\\check_login.py)

It asks for: email, password, and the PUBLIC key (anon / publishable key).
Add --show-password to see the password as you type it (to catch typos or a
wrong keyboard language). Do not use it while sharing your screen.
The token is never printed. Uses only the Python standard library.
"""

import base64
import getpass
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

API_URL = os.environ.get("API_URL", "http://localhost:8000").rstrip("/")


def read_env_value(name: str) -> str | None:
    env_file = Path(__file__).resolve().parent.parent / ".env"
    if not env_file.exists():
        return None
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line.startswith(f"{name}="):
            return line.split("=", 1)[1].strip().strip('"').strip("'") or None
    return None


def http_json(url: str, *, method="GET", headers=None, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, json.loads(resp.read().decode() or "null")
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, raw
    except urllib.error.URLError as e:
        print(f"\nCannot reach {url}\n  -> {e.reason}")
        sys.exit(1)


def describe_token(token: str) -> None:
    parts = token.split(".")
    print(f"  token parts: {len(parts)} (must be 3), length: {len(token)}")
    try:
        pad = lambda s: s + "=" * (-len(s) % 4)
        payload = json.loads(base64.urlsafe_b64decode(pad(parts[1])))
        print(f"  issuer : {payload.get('iss')}")
        print(f"  expires: in {(payload.get('exp', 0) - int(time.time())) // 60} minutes")
    except Exception:
        print("  (could not read the token payload)")


def main() -> None:
    print("=== 1) Login to Supabase ===")
    supabase_url = (read_env_value("SUPABASE_URL") or input("SUPABASE_URL: ").strip()).rstrip("/")
    print(f"Supabase: {supabase_url}")
    email = input("Email [usera@test.com]: ").strip() or "usera@test.com"
    if "--show-password" in sys.argv:
        password = input("Password (VISIBLE, as you type): ")
    else:
        password = getpass.getpass("Password (hidden: nothing appears while typing, this is normal): ")
    public_key = input("Public key (anon / publishable, NOT the secret key): ").strip()

    if public_key.startswith("sb_secret_"):
        print("\nThat is the SECRET key. Do not use it here. Use the anon/publishable key.")
        sys.exit(1)

    status, body = http_json(
        f"{supabase_url}/auth/v1/token?grant_type=password",
        method="POST",
        headers={"apikey": public_key, "Content-Type": "application/json"},
        body={"email": email, "password": password},
    )
    if status != 200 or not isinstance(body, dict) or "access_token" not in body:
        msg = body.get("msg") or body.get("error_description") or body if isinstance(body, dict) else body
        print(f"\nLogin FAILED (HTTP {status}): {msg}")
        print("  -> 'Invalid login credentials' = wrong email or password.")
        print("  -> 'Invalid API key' = wrong public key.")
        sys.exit(1)

    token = body["access_token"]
    print("Login OK.")
    describe_token(token)

    print("\n=== 2) Call your API: GET /api/v1/me ===")
    auth = {"Authorization": f"Bearer {token}"}
    status, me = http_json(f"{API_URL}/api/v1/me", headers=auth)
    print(f"HTTP {status}")
    print(json.dumps(me, indent=2, ensure_ascii=False))

    if status == 200:
        print("\nPHASE 2 GATE (valid token -> your user): PASSED")
        memberships = me.get("memberships") or []
        if memberships:
            org = memberships[0]["organization_id"]
            print(f"\n=== 3) GET /api/v1/organizations/{org}/membership ===")
            s2, m = http_json(f"{API_URL}/api/v1/organizations/{org}/membership", headers=auth)
            print(f"HTTP {s2}: {m}")
        else:
            print("\n(No organization yet: run the 'Test Company' SQL to test permissions.)")
    elif status == 401:
        print("\nThe API rejected the token. Look at the server window for the line")
        print("'Rejected token: <ErrorName>' and send it to me.")
    elif status == 503:
        print("\nThe API cannot reach Supabase (JWKS). Check SUPABASE_URL in .env, then restart the server.")
    else:
        print("\nUnexpected answer. Look at the server window for the error and send it to me.")

    print("\n=== 4) No token must give 401 ===")
    s3, _ = http_json(f"{API_URL}/api/v1/me")
    print(f"HTTP {s3} ({'OK' if s3 == 401 else 'UNEXPECTED'})")


if __name__ == "__main__":
    main()
