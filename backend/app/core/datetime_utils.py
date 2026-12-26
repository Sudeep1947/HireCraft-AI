"""Centralized timezone and deadline utilities for HireCraft AI.

Standardizes all recruitment deadline validation, comparison, and display
across Asia/Kolkata (IST) while storing UTC-aware timestamps safely in both
SQLite (which returns naive datetimes) and PostgreSQL.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

try:
    IST = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:  # pragma: no cover - defensive fallback (IST has no DST)
    IST = timezone(timedelta(hours=5, minutes=30), name="Asia/Kolkata")  # type: ignore[assignment]

UTC = timezone.utc

# Standard notification/display warning windows
CLOSING_SOON_DAYS = 3
UPCOMING_WARNING_HOURS = 48
OFFER_EXPIRING_SOON_HOURS = 48
DOCUMENT_DUE_SOON_HOURS = 48
TASK_DUE_SOON_HOURS = 48


def now_utc() -> datetime:
    """Return the current UTC-aware datetime."""
    return datetime.now(UTC)


def now_ist() -> datetime:
    """Return the current Asia/Kolkata (IST) timezone-aware datetime."""
    return datetime.now(IST)


def today_ist() -> date:
    """Return today's calendar date in Asia/Kolkata (IST)."""
    return now_ist().date()


def ensure_utc(dt: datetime | date | None) -> datetime | None:
    """Normalize a datetime (or date) into a UTC timezone-aware datetime.

    Naive datetimes coming back from SQLite or legacy rows are treated as UTC.
    Date-only values are converted to end-of-day IST expressed in UTC so
    date-only deadlines stay inclusive through 11:59:59 PM IST.
    """
    if dt is None:
        return None
    if isinstance(dt, date) and not isinstance(dt, datetime):
        return end_of_day_ist_to_utc(dt)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def ensure_ist(dt: datetime | date | None) -> datetime | None:
    """Convert any datetime/date value into an Asia/Kolkata aware datetime."""
    utc_dt = ensure_utc(dt)
    if utc_dt is None:
        return None
    return utc_dt.astimezone(IST)


def normalize_input_to_utc(dt: datetime | None, *, naive_is_ist: bool = False) -> datetime | None:
    """Normalize a user- or API-supplied datetime to UTC-aware.

    Offset-aware datetimes are always converted accurately to UTC.
    Naive datetimes default to UTC to preserve existing API behavior unless
    ``naive_is_ist=True`` is explicitly requested for IST wall-clock inputs.
    """
    if dt is None:
        return None
    if dt.tzinfo is None:
        tz = IST if naive_is_ist else UTC
        return dt.replace(tzinfo=tz).astimezone(UTC)
    return dt.astimezone(UTC)


def end_of_day_ist_to_utc(d: date) -> datetime:
    """Return 23:59:59.999999 IST on date ``d`` converted to UTC."""
    return datetime.combine(d, time(23, 59, 59, 999999), tzinfo=IST).astimezone(UTC)


def is_past_date_ist(d: date, ref_date: date | None = None) -> bool:
    """Return True if date ``d`` is strictly before today in IST."""
    today = ref_date or today_ist()
    return d < today


def is_past_datetime(dt: datetime, ref_dt: datetime | None = None) -> bool:
    """Return True if ``dt`` is strictly in the past compared to ``ref_dt``."""
    now = ensure_utc(ref_dt) or now_utc()
    target = ensure_utc(dt)
    assert target is not None
    return target < now


def format_ist(dt: datetime | date | None, *, include_time: bool = True) -> str | None:
    """Format a date or datetime consistently for user-facing messages in IST."""
    if dt is None:
        return None
    if isinstance(dt, date) and not isinstance(dt, datetime):
        return dt.strftime("%d %b %Y")
    ist_dt = ensure_ist(dt)
    if ist_dt is None:
        return None
    if not include_time:
        return ist_dt.strftime("%d %b %Y")
    hour_12 = ist_dt.strftime("%I").lstrip("0") or "12"
    return f"{ist_dt.strftime('%d %b %Y')}, {hour_12}:{ist_dt.strftime('%M %p')} IST"


def compute_job_deadline_status(
    status: str | None,
    deadline: date | None,
    *,
    is_archived: bool = False,
    ref_date: date | None = None,
) -> str:
    """Compute standardized job application deadline status.

    Returns one of: ``open``, ``closing_soon``, ``closed``, ``paused``, ``draft``.
    """
    status_str = str(getattr(status, "value", status) or "").lower()
    if is_archived or status_str == "archived":
        return "closed"
    if status_str in ("draft", "unpublished"):
        return "draft"
    if status_str == "paused":
        return "paused"
    if status_str == "closed":
        return "closed"
    if deadline is None:
        return "closed"
    today = ref_date or today_ist()
    if today > deadline:
        return "closed"
    days_remaining = (deadline - today).days
    if days_remaining <= CLOSING_SOON_DAYS:
        return "closing_soon"
    return "open"


def compute_interview_deadline_status(
    status: str | None,
    scheduled_at: datetime | None,
    completion_deadline: datetime | None,
    *,
    duration_minutes: int | None = None,
    ref_dt: datetime | None = None,
) -> str:
    """Compute standardized interview deadline display status.

    Preserves explicit ``completed`` and ``cancelled`` states. Marks an
    incomplete interview ``overdue`` if its ``completion_deadline`` has passed.
    """
    status_str = str(getattr(status, "value", status) or "scheduled").lower()
    if status_str == "completed":
        return "completed"
    if status_str == "cancelled":
        return "cancelled"
    now = ensure_utc(ref_dt) or now_utc()
    deadline_utc = ensure_utc(completion_deadline)
    if deadline_utc and now > deadline_utc:
        return "overdue"
    sched_utc = ensure_utc(scheduled_at)
    if status_str == "in_progress":
        return "in_progress"
    if sched_utc:
        if deadline_utc is None and duration_minutes:
            end_utc = sched_utc + timedelta(minutes=duration_minutes)
            if now > end_utc:
                return "overdue"
        if sched_utc > now and (sched_utc - now) <= timedelta(hours=UPCOMING_WARNING_HOURS):
            return "upcoming"
    return "scheduled"


def compute_assessment_deadline_status(
    status: str | None,
    submission_deadline: datetime | None,
    expires_at: datetime | None = None,
    *,
    ref_dt: datetime | None = None,
) -> str:
    """Compute standardized assessment display status.

    Returns one of: ``pending``, ``in_progress``, ``submitted``, ``expired``, ``overdue``.
    """
    status_str = str(getattr(status, "value", status) or "assigned").lower()
    if status_str == "completed":
        return "submitted"
    if status_str == "expired":
        return "expired"
    if status_str == "abandoned":
        return "expired"
    now = ensure_utc(ref_dt) or now_utc()
    sub_dl = ensure_utc(submission_deadline)
    exp = ensure_utc(expires_at)
    if status_str == "in_progress":
        if exp and now >= exp:
            return "expired"
        if sub_dl and now > sub_dl:
            return "overdue"
        return "in_progress"
    # assigned / pending
    if sub_dl and now > sub_dl:
        return "overdue"
    return "pending"


def compute_offer_deadline_status(
    status: str | None,
    expiry_date: datetime | None,
    *,
    ref_dt: datetime | None = None,
) -> str:
    """Compute standardized offer deadline display status."""
    status_str = str(getattr(status, "value", status) or "draft").lower()
    if status_str in ("accepted", "declined", "withdrawn", "expired"):
        return status_str
    now = ensure_utc(ref_dt) or now_utc()
    exp = ensure_utc(expiry_date)
    if exp and exp < now:
        return "expired"
    if status_str in ("sent", "viewed", "pending_approval") and exp:
        if (exp - now) <= timedelta(hours=OFFER_EXPIRING_SOON_HOURS):
            return "expiring_soon"
    return status_str or "draft"


def compute_document_deadline_status(
    status: str | None,
    submission_deadline: datetime | None,
    *,
    extension_granted_until: datetime | None = None,
    ref_dt: datetime | None = None,
) -> tuple[str, bool]:
    """Compute effective document deadline status and ``is_overdue`` flag."""
    status_str = str(getattr(status, "value", status) or "not_submitted").lower()
    if status_str in ("verified", "submitted", "under_review"):
        return status_str, False
    effective_dl = ensure_utc(extension_granted_until) or ensure_utc(submission_deadline)
    if effective_dl is None:
        return status_str, False
    now = ensure_utc(ref_dt) or now_utc()
    if now > effective_dl:
        return "overdue", True
    if (effective_dl - now) <= timedelta(hours=DOCUMENT_DUE_SOON_HOURS):
        return "due_soon", False
    return status_str, False


def compute_onboarding_task_status(
    is_completed: bool,
    status: str | None,
    deadline: datetime | None,
    *,
    ref_dt: datetime | None = None,
) -> tuple[str, bool]:
    """Compute onboarding task status and ``is_overdue`` flag.

    Completed tasks are NEVER marked overdue.
    """
    status_str = str(getattr(status, "value", status) or "not_started").lower()
    if is_completed or status_str == "completed":
        return "completed", False
    dl = ensure_utc(deadline)
    if dl is None:
        return status_str, False
    now = ensure_utc(ref_dt) or now_utc()
    if now > dl:
        return "overdue", True
    return status_str, False
