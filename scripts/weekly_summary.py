"""Send opt-in weekly inspection summaries through Resend.

Required environment:
  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, RESEND_FROM_EMAIL

Only users with user_preferences.preferences.notifications.weekly_summary=true
receive a message. No email address is hard-coded.
"""
from __future__ import annotations

import html
import json
import os
import sys
from collections import Counter
from datetime import datetime, timedelta, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def _request_json(url: str, *, headers: dict[str, str], method: str = "GET",
                  payload: dict | None = None) -> dict | list:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = Request(url, data=data, headers=headers, method=method)
    try:
        with urlopen(request, timeout=30) as response:
            raw = response.read()
            return json.loads(raw.decode("utf-8")) if raw else {}
    except HTTPError as exc:
        # Do not print request headers or URLs containing credentials.
        detail = exc.read(1000).decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code}: {detail}") from None
    except (URLError, TimeoutError) as exc:
        raise RuntimeError(f"Network request failed: {type(exc).__name__}") from None


def weekly_window(now: datetime) -> tuple[datetime, datetime]:
    end = now.astimezone(timezone.utc)
    return end - timedelta(days=7), end


def summarize_statuses(rows: list[dict]) -> dict[str, int]:
    counts = Counter(str(row.get("status", "unknown")) for row in rows)
    return {key: counts.get(key, 0) for key in ("queued", "processing", "completed", "failed")}


def build_email_html(name: str, start: datetime, end: datetime, counts: dict[str, int]) -> str:
    labels = {
        "queued": "Queued",
        "processing": "Processing",
        "completed": "Completed",
        "failed": "Failed",
    }
    rows = "".join(
        f"<tr><td style='padding:8px;border-bottom:1px solid #eee'>{labels[key]}</td>"
        f"<td style='padding:8px;text-align:right;border-bottom:1px solid #eee'>{counts[key]}</td></tr>"
        for key in labels
    )
    safe_name = html.escape(name or "there")
    period = f"{start:%Y-%m-%d} – {end:%Y-%m-%d}"
    return (
        "<div style='font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033'>"
        "<h2>Solar Panel – Weekly inspection summary</h2>"
        f"<p>Hello {safe_name},</p><p>Here is your activity for the last 7 days ({period}).</p>"
        "<table style='border-collapse:collapse;width:100%'><thead><tr>"
        "<th style='text-align:left;padding:8px'>Status</th>"
        "<th style='text-align:right;padding:8px'>Inspections</th></tr></thead>"
        f"<tbody>{rows}</tbody></table>"
        "<p style='color:#667085;font-size:12px'>You receive this email because weekly summaries "
        "are enabled in your notification preferences.</p></div>"
    )


def _supabase_headers(key: str) -> dict[str, str]:
    return {"apikey": key, "Authorization": f"Bearer {key}", "Accept": "application/json"}


def email_delivery_configured(environ: dict[str, str]) -> bool:
    return bool(environ.get("RESEND_API_KEY") and environ.get("RESEND_FROM_EMAIL"))


def run() -> int:
    if not email_delivery_configured(os.environ):
        print("Email delivery skipped: Resend is not configured. No emails were sent.")
        return 0

    base = os.environ["SUPABASE_URL"].rstrip("/")
    service_key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    resend_key = os.environ["RESEND_API_KEY"]
    sender = os.environ["RESEND_FROM_EMAIL"]
    headers = _supabase_headers(service_key)

    now = datetime.now(timezone.utc)
    start, end = weekly_window(now)
    query = urlencode({
        "select": "user_id,preferences",
        "preferences->notifications->>weekly_summary": "eq.true",
    })
    preferences = _request_json(
        f"{base}/rest/v1/user_preferences?{query}", headers=headers
    )
    if not isinstance(preferences, list):
        raise RuntimeError("Supabase returned an unexpected preferences response")

    sent = 0
    skipped = 0
    for preference in preferences:
        user_id = str(preference.get("user_id", ""))
        if not user_id:
            skipped += 1
            continue

        user = _request_json(
            f"{base}/auth/v1/admin/users/{user_id}", headers=headers
        )
        if isinstance(user, dict) and isinstance(user.get("user"), dict):
            user = user["user"]
        email = user.get("email") if isinstance(user, dict) else None
        if not email:
            skipped += 1
            continue

        name = ((user.get("user_metadata") or {}).get("full_name")
                or email.split("@", 1)[0])
        params = urlencode({
            "select": "status",
            "created_by": f"eq.{user_id}",
            "created_at": f"gte.{start.isoformat()}",
            "limit": "1000",
        })
        inspections = _request_json(
            f"{base}/rest/v1/inspections?{params}", headers=headers
        )
        if not isinstance(inspections, list):
            raise RuntimeError("Supabase returned an unexpected inspections response")
        counts = summarize_statuses(inspections)

        subject = "Your Solar Panel weekly inspection summary"
        text_body = (
            f"Hello {name},\n\nYour last-7-day inspection totals: "
            + ", ".join(f"{key}: {value}" for key, value in counts.items())
            + f".\nPeriod: {start:%Y-%m-%d} to {end:%Y-%m-%d} UTC."
        )
        week_key = start.date().isoformat()
        payload = {
            "from": sender,
            "to": [email],
            "subject": subject,
            "html": build_email_html(name, start, end, counts),
            "text": text_body,
        }
        resend_headers = {
            "Authorization": f"Bearer {resend_key}",
            "Content-Type": "application/json",
            "Idempotency-Key": f"solar-weekly-{user_id}-{week_key}",
        }
        _request_json(
            "https://api.resend.com/emails",
            headers=resend_headers,
            method="POST",
            payload=payload,
        )
        sent += 1

    print(f"Weekly summaries processed: sent={sent}, skipped={skipped}, opted_in={len(preferences)}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(run())
    except KeyError as exc:
        print(f"Missing required environment variable: {exc.args[0]}", file=sys.stderr)
        raise SystemExit(2)
    except Exception as exc:
        print(f"Weekly summary failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
