from datetime import datetime, timezone
import runpy
from pathlib import Path


MODULE = runpy.run_path(str(Path(__file__).parents[2] / "scripts" / "weekly_summary.py"))


def test_weekly_window_is_seven_days():
    start, end = MODULE["weekly_window"](datetime(2026, 12, 28, 8, tzinfo=timezone.utc))
    assert (end - start).total_seconds() == 7 * 24 * 60 * 60


def test_summarize_statuses_includes_zeroes_and_ignores_unknown():
    result = MODULE["summarize_statuses"]([
        {"status": "completed"},
        {"status": "completed"},
        {"status": "failed"},
        {"status": "unexpected"},
    ])
    assert result == {"queued": 0, "processing": 0, "completed": 2, "failed": 1}


def test_email_escapes_user_name_and_includes_totals():
    start = datetime(2026, 12, 21, tzinfo=timezone.utc)
    end = datetime(2026, 12, 28, tzinfo=timezone.utc)
    html = MODULE["build_email_html"](
        "<script>alert(1)</script>", start, end,
        {"queued": 1, "processing": 0, "completed": 3, "failed": 0},
    )
    assert "<script>" not in html
    assert "&lt;script&gt;" in html
    assert ">3<" in html


def test_email_delivery_is_skipped_without_resend_configuration():
    assert MODULE["email_delivery_configured"]({}) is False
    assert MODULE["email_delivery_configured"]({"RESEND_API_KEY": "re_test"}) is False
    assert MODULE["email_delivery_configured"]({
        "RESEND_API_KEY": "re_test",
        "RESEND_FROM_EMAIL": "noreply@example.com",
    }) is True
