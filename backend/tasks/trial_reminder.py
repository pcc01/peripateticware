# Copyright (c) 2026 Paul Christopher Cerda
# Business Source License 1.1

"""
Daily sweep that emails org admins as their free trial approaches its end.

Previously this nudge was an in-app banner (mobile's TrialExpiryBanner,
removed 2026-12) with a "See plans" button that opened the web billing page
in-browser. That's an in-app call-to-action pointing at an external
purchase destination, which Apple's App Store Guideline 3.1.3 prohibits
outside the US (and the EU, only with its own paid link entitlement) —
there's no blanket entitlement covering this app, since it isn't a
"reader" app and doesn't want the EU entitlement's commission/disclosure-
sheet overhead. Worse, the same dashboard screen is reachable by a child
in some account setups, and Apple's Kids Category / parental-gate rules
(Guideline 1.3/5.1.4) forbid any purchase-adjacent UI on a child-reachable
screen regardless of region.

Email sits outside the reviewed app binary entirely, so it carries none of
that risk, and Guideline 3.1.3/5.1.1(x) explicitly allow using contact info
collected at signup to tell users about non-IAP purchasing options. This
job is the replacement: it emails only TEACHER/HOMESCHOOL admins — never
STUDENT/PARENT, matching the banner's own old role restriction.

trial_reminder_check() finds orgs still on license_status='trial' whose
trial_days_left (same calc as routes/billing.py) matches one of
REMINDER_DAYS, and emails each org's admins once per threshold. Dedup is
via platform_audit_log (action='trial_reminder_sent', detail.days=<n>) so a
daily re-run never double-sends for the same org+threshold.

Registered in startup.py's start_background_tasks(), daily at 03:10 UTC —
staggered between beta_expiry (03:00) and trial_expiry (03:15). Never
raises.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)

# Keep in sync with routes/billing.py::TRIAL_DAYS / tasks/trial_expiry.py.
TRIAL_DAYS = 30

# Days-remaining thresholds to email on. Checked for an exact match against
# each org's current trial_days_left, so this only fires once per org per
# threshold as the daily sweep passes it.
REMINDER_DAYS = (7, 3, 1)

_SYSTEM_ACTOR_ID = "00000000-0000-0000-0000-000000000000"
_ADMIN_ROLES = ("TEACHER", "HOMESCHOOL")


async def _org_admins(db: AsyncSession, org_id: str) -> list[dict]:
    """Active org admins — never STUDENT/PARENT. ORM query (not raw
    text()) because User.email is EncryptedString. Returns dicts with
    id/email/role so callers can branch copy (see _access_phrase in
    services/email_service.py) and, for HOMESCHOOL, look up child_count."""
    from models.user import User

    rows = (await db.execute(
        select(User.id, User.email, User.role).where(
            User.org_id == org_id,
            User.role.in_(_ADMIN_ROLES),
            User.is_active.is_(True),
            User.deleted_at.is_(None),
        )
    )).all()
    return [{"id": r[0], "email": r[1], "role": r[2]} for r in rows if r[1]]


async def _homeschool_child_count(db: AsyncSession, parent_id) -> int:
    """How many children a homeschool parent has added — drives
    singular/plural phrasing in the email (see _access_phrase)."""
    row = (await db.execute(text("""
        SELECT COUNT(*) FROM homeschool_children WHERE parent_id = :pid
    """), {"pid": str(parent_id)})).first()
    return row[0] if row else 0


async def _already_sent(db: AsyncSession, org_id: str, days_left: int) -> bool:
    row = (await db.execute(text("""
        SELECT 1 FROM platform_audit_log
        WHERE action = 'trial_reminder_sent'
          AND target_type = 'org'
          AND target_id = :oid
          AND (detail->>'days')::int = :days
        LIMIT 1
    """), {"oid": org_id, "days": days_left})).first()
    return row is not None


async def _remind_one(db: AsyncSession, org_id: str, org_name: str, days_left: int) -> None:
    """Email one org's admins for one threshold, then record it. Never raises."""
    from core.config import settings
    from services.email_service import send_trial_reminder_email

    try:
        if await _already_sent(db, org_id, days_left):
            return

        manage_url = f"{settings.FRONTEND_URL}/billing/manage"
        admins = await _org_admins(db, org_id)
        for admin in admins:
            child_count = 0
            if (admin["role"] or "").upper() == "HOMESCHOOL":
                child_count = await _homeschool_child_count(db, admin["id"])
            await send_trial_reminder_email(
                admin["email"], org_name, days_left, manage_url,
                role=admin["role"], child_count=child_count,
            )

        await db.execute(text("""
            INSERT INTO platform_audit_log
                (id, actor_id, action, target_type, target_id, detail, created_at)
            VALUES
                (:id, :actor, 'trial_reminder_sent', 'org', :oid, CAST(:detail AS JSONB), :now)
        """), {
            "id":     str(uuid.uuid4()),
            "actor":  _SYSTEM_ACTOR_ID,
            "oid":    org_id,
            "detail": f'{{"days": {days_left}, "org_name": {org_name!r}, "recipients": {len(admins)}}}',
            "now":    datetime.now(timezone.utc),
        })
        await db.commit()
        logger.info(f"[trial_reminder] '{org_name}' ({org_id}) reminded at {days_left}d, {len(admins)} recipient(s)")
    except Exception as exc:
        await db.rollback()
        logger.warning(f"[trial_reminder] Failed for org {org_id} at {days_left}d: {exc}")


async def trial_reminder_check() -> None:
    """
    Find every org still on license_status='trial' whose trial_days_left
    matches a REMINDER_DAYS threshold, and email its admins. Never raises.
    """
    from core.database import get_session_factory

    try:
        factory = get_session_factory()
        async with factory() as db:
            for days_left in REMINDER_DAYS:
                age_days = TRIAL_DAYS - days_left
                rows = (await db.execute(text(f"""
                    SELECT id, name
                    FROM organizations
                    WHERE license_status = 'trial'
                      AND trial_started_at IS NOT NULL
                      AND trial_started_at < NOW() - INTERVAL '{age_days} days'
                      AND trial_started_at >= NOW() - INTERVAL '{age_days + 1} days'
                """))).fetchall()

                for row in rows:
                    await _remind_one(db, str(row[0]), row[1], days_left)

    except Exception as exc:
        logger.warning(f"[trial_reminder] trial_reminder_check failed: {exc}")
