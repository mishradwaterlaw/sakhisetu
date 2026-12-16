"""Outbound communications queue, channel dispatch, and lifecycle notifications."""

import asyncio
import hashlib
import secrets
import time
from collections import defaultdict
from datetime import timedelta
import os
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adapters.channels.base import OutboundChoicePrompt, render_prompt_for_channel
from app.adapters.channels.exotel_voice import trigger_exotel_outbound_call
from app.adapters.channels.whatsapp_bsp import send_whatsapp_prompt
from app.config import get_settings
from app.database import SessionLocal
from app.models.catalogue import Product
from app.models.governance import CommsLog
from app.models.intake import Order
from app.models.people import Member
from app.models.planning import Blocker, Task, TaskAssignment
from app.models.quality import QCCheck
from app.services.conversations import project_outbound
from app.services.usage import record_usage


def _prompt_from_log(log: CommsLog) -> OutboundChoicePrompt:
    return OutboundChoicePrompt(
        fact=log.fact_text,
        action=log.action_text,
        request=log.request_text,
        language=log.language or "kn",
    )


async def dispatch_comms_by_id(comms_id: str, db: Session | None = None) -> dict[str, Any]:
    """Dispatch a single CommsLog record over the recipient's configured channel."""
    owns_db = db is None
    session = db or SessionLocal()
    try:
        log = session.get(CommsLog, comms_id)
        if not log:
            return {"comms_id": comms_id, "status": "NOT_FOUND"}

        member = session.get(Member, log.recipient_member_id) if log.recipient_member_id else None
        prompt = _prompt_from_log(log)
        rendered = render_prompt_for_channel(prompt, log.channel)
        log.rendered_payload = rendered

        if not member or not member.is_active or member.shg_id != log.shg_id or not member.shg.is_active:
            log.delivery_status = "SKIPPED_NO_RECIPIENT"
            if owns_db:
                session.commit()
            else:
                session.flush()
            return {"comms_id": comms_id, "status": log.delivery_status}

        settings = get_settings()
        if log.channel == "whatsapp_smartphone":
            res = await send_whatsapp_prompt(member.phone_enc, prompt)
            log.delivery_status = res.get("status", "FAILED_RETRYABLE")
            if res.get("error"):
                log.rendered_payload = {**(log.rendered_payload or rendered), "delivery_error": str(res["error"])}
            else:
                cleaned = dict(log.rendered_payload or rendered)
                cleaned.pop("delivery_error", None)
                log.rendered_payload = cleaned
            if log.delivery_status == "SENT" and log.shg_id:
                record_usage(
                    session,
                    shg_id=log.shg_id,
                    resource_type="WHATSAPP_MSG",
                    provider=settings.whatsapp_provider,
                    quantity=1,
                    unit="messages",
                )
        elif log.channel == "basic_phone_voice":
            base_url = getattr(settings, "public_base_url", "http://localhost:8000").rstrip("/")
            ticket = secrets.token_urlsafe(32)
            log.rendered_payload = {**rendered, "playback": {
                "digest": hashlib.sha256(ticket.encode()).hexdigest(), "expires": int(time.time()) + 3600}}
            # The provider can request playback before its outbound-call API returns.
            session.commit()
            exoml_url = f"{base_url}/api/webhooks/exotel/comms/{log.id}?ticket={ticket}"
            res = await trigger_exotel_outbound_call(member.phone_enc, exoml_url)
            log.delivery_status = res.get("status", "FAILED_RETRYABLE")
            if res.get("error"):
                log.rendered_payload = {**(log.rendered_payload or rendered), "delivery_error": str(res["error"])}
            else:
                cleaned = dict(log.rendered_payload or rendered)
                cleaned.pop("delivery_error", None)
                log.rendered_payload = cleaned
            if log.delivery_status == "CALL_INITIATED" and log.shg_id:
                record_usage(
                    session,
                    shg_id=log.shg_id,
                    resource_type="VOICE_MINUTES",
                    provider=settings.voice_provider,
                    quantity=1.0,
                    unit="minutes",
                )
        else:
            # janai_cafe or offline pickup
            log.delivery_status = "READY_FOR_CAFE_PICKUP"

        if owns_db:
            session.commit()
        else:
            session.flush()
        return {"comms_id": comms_id, "channel": log.channel, "status": log.delivery_status}
    finally:
        if owns_db:
            session.close()


async def _enqueue_arq_jobs(comms_ids: list[str], defer_seconds: int = 0) -> None:
    from arq import create_pool
    from arq.connections import RedisSettings

    settings = get_settings()
    pool = await create_pool(RedisSettings.from_dsn(settings.redis_url))
    try:
        defer_by = timedelta(seconds=defer_seconds) if defer_seconds > 0 else None
        await asyncio.gather(
            *(pool.enqueue_job("dispatch_comms_job", cid, _defer_by=defer_by) for cid in comms_ids)
        )
    finally:
        await pool.close()


def _run_coro_sync(coro):
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)
    # Already inside an event loop (e.g., async test or async route): run on a helper thread.
    import concurrent.futures

    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


def enqueue_comms_dispatch(
    comms_ids: list[str],
    *,
    defer_seconds: int = 0,
    db: Session | None = None,
) -> dict[str, Any]:
    """Enqueue outbound CommsLog IDs onto Redis/arq for concurrent or scheduled dispatch.

    Falls back cleanly to in-process dispatch when running under pytest or if Redis is unreachable.
    """
    if not comms_ids:
        return {"queued": 0, "mode": "noop", "comms_ids": []}

    in_test = bool(os.environ.get("PYTEST_CURRENT_TEST"))
    if not in_test:
        try:
            _run_coro_sync(_enqueue_arq_jobs(comms_ids, defer_seconds=defer_seconds))
            return {
                "queued": len(comms_ids),
                "mode": "arq_redis",
                "defer_seconds": defer_seconds,
                "comms_ids": comms_ids,
            }
        except Exception:
            pass

    if defer_seconds > 0:
        return {
            "queued": len(comms_ids),
            "mode": "scheduled_deferred",
            "defer_seconds": defer_seconds,
            "comms_ids": comms_ids,
        }

    results = [_run_coro_sync(dispatch_comms_by_id(cid, db=db)) for cid in comms_ids]
    return {"queued": len(comms_ids), "mode": "inline_fallback", "results": results, "comms_ids": comms_ids}


def queue_allocation_notifications(db: Session, *, order_id: str) -> list[str]:
    """Create QUEUED CommsLog notifications for every member assigned units on an approved order."""
    order = db.get(Order, order_id)
    if not order:
        return []
    product = db.get(Product, order.product_id) if order.product_id else None
    product_name = product.name if product else "Order items"
    due_label = order.due_date.strftime("%d %b %Y") if order.due_date else "TBD"

    assignments = db.scalars(
        select(TaskAssignment).where(
            TaskAssignment.order_id == order_id,
            TaskAssignment.status == "APPROVED",
            TaskAssignment.assigned_units > 0,
        )
    ).all()
    if not assignments:
        return []

    by_member: dict[str, list[str]] = defaultdict(list)
    for ta in assignments:
        task = db.get(Task, ta.task_id)
        step = task.step_name if task else "Production"
        by_member[ta.member_id].append(f"{step}: {ta.assigned_units} units (~{int(ta.estimated_minutes)}m)")

    comms_ids: list[str] = []
    for member_id, parts in by_member.items():
        member = db.get(Member, member_id)
        if not member:
            continue
        summary = "; ".join(parts)
        log = CommsLog(
            shg_id=order.shg_id,
            recipient_member_id=member.id,
            channel=member.default_channel,
            language=member.preferred_language,
            message_category="ALLOCATION_ASSIGNED",
            fact_text=f"Order {order.order_code} ({product_name}) work plan is approved.",
            action_text=f"Your assigned work: {summary}. Due {due_label}.",
            request_text="Reply or call if you face any blocker before the due date.",
            delivery_status="QUEUED",
            is_replayable=True,
        )
        db.add(log)
        db.flush()
        project_outbound(db, log, order_id=order.id)
        comms_ids.append(log.id)
    return comms_ids


def queue_blocker_recovery_notifications(
    db: Session,
    *,
    blocker_id: str,
    created_assignment_ids: list[str],
) -> list[str]:
    """Create QUEUED CommsLog notifications for blocker recovery reassignments."""
    blocker = db.get(Blocker, blocker_id)
    if not blocker:
        return []
    order = db.get(Order, blocker.order_id)
    if not order:
        return []

    comms_ids: list[str] = []
    for ta_id in created_assignment_ids:
        ta = db.get(TaskAssignment, ta_id)
        if not ta:
            continue
        member = db.get(Member, ta.member_id)
        task = db.get(Task, ta.task_id)
        if not member:
            continue
        step = task.step_name if task else "Task"
        log = CommsLog(
            shg_id=order.shg_id,
            recipient_member_id=member.id,
            channel=member.default_channel,
            language=member.preferred_language,
            message_category="BLOCKER_RECOVERY",
            fact_text=f"Recovery reassignment on {order.order_code}: {ta.assigned_units} units of {step}.",
            action_text="Leader approved this handoff to keep delivery on schedule.",
            request_text="Please start when ready and update progress on completion.",
            delivery_status="QUEUED",
            is_replayable=True,
        )
        db.add(log)
        db.flush()
        comms_ids.append(log.id)

    reporter = db.get(Member, blocker.reported_by_member_id)
    if reporter:
        if created_assignment_ids:
            moved = sum(db.get(TaskAssignment, aid).assigned_units for aid in created_assignment_ids)
            fact = f"Your leader reassigned {moved} units on {order.order_code}."
            action = f"{blocker.remaining_units} blocked units remain. Your completed work is preserved."
            request = "Check your updated allocation."
        else:
            fact = f"The buyer approved a new deadline for {order.order_code}."
            action = f"Delivery is now due on {order.due_date.date().isoformat()}."
            request = "Please continue your assigned work."
        log = CommsLog(
            shg_id=order.shg_id,
            recipient_member_id=reporter.id,
            channel=reporter.default_channel,
            language=reporter.preferred_language,
            message_category="BLOCKER_RECOVERY",
            fact_text=fact,
            action_text=action,
            request_text=request,
            delivery_status="QUEUED",
            is_replayable=True,
        )
        db.add(log)
        db.flush()
        comms_ids.append(log.id)
    return comms_ids


def queue_qc_coaching_notification(db: Session, *, qc_check_id: str) -> list[str]:
    """Send a private coaching/flag notification ONLY to the checked member."""
    qc = db.get(QCCheck, qc_check_id)
    if not qc or (qc.outcome != "FLAG" and not qc.private_coaching_note):
        return []
    member = db.get(Member, qc.member_id)
    order = db.get(Order, qc.order_id)
    if not member or not order:
        return []

    note = qc.private_coaching_note or qc.flag_reason or "Please review quality criteria with your QC reviewer."
    log = CommsLog(
        shg_id=order.shg_id,
        recipient_member_id=member.id,
        channel=member.default_channel,
        language=member.preferred_language,
        message_category="COACHING_NOTE",
        fact_text=f"Private QC note for {order.order_code} ({qc.units_checked} units).",
        action_text=note,
        request_text="You can contest a QC flag or replay this note anytime.",
        delivery_status="QUEUED",
        is_replayable=True,
    )
    db.add(log)
    db.flush()
    return [log.id]


def queue_group_broadcast(
    db: Session,
    *,
    shg_id: str,
    fact_text: str,
    action_text: str,
    request_text: str,
    category: str = "GROUP_BROADCAST",
    member_ids: list[str] | None = None,
) -> list[str]:
    """Create QUEUED CommsLog notifications for all active SHG members (or a subset)."""
    stmt = select(Member).where(Member.shg_id == shg_id, Member.is_active.is_(True))
    if member_ids:
        stmt = stmt.where(Member.id.in_(member_ids))
    members = db.scalars(stmt).all()
    comms_ids: list[str] = []
    for m in members:
        log = CommsLog(
            shg_id=shg_id,
            recipient_member_id=m.id,
            channel=m.default_channel,
            language=m.preferred_language,
            message_category=category,
            fact_text=fact_text,
            action_text=action_text,
            request_text=request_text,
            delivery_status="QUEUED",
            is_replayable=True,
        )
        db.add(log)
        db.flush()
        comms_ids.append(log.id)
    return comms_ids
