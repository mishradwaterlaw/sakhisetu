"""Unified multi-channel webhook endpoints: WhatsApp (Gupshup/Karix), Exotel Voice/DTMF, JanAI Café."""

import hashlib
import secrets
import time
from app.api.auth import current_leader
from app.api.channel_access import receiving_group, registered_phone, voice_scope, whatsapp_scope
from app.models.people import Member
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.adapters.channels.base import ChoiceOption, OutboundChoicePrompt
from app.adapters.channels.exotel_voice import build_exoml_response, parse_exotel_webhook
from app.adapters.channels.janai_cafe import parse_janai_cafe_submission
from app.adapters.channels.whatsapp_bsp import parse_whatsapp_webhook
from app.adapters.lyzr.orchestrator import run_intake_pipeline
from app.database import get_db

router = APIRouter(prefix="/api/webhooks", tags=["webhooks"])


class WhatsAppWebhookIn(BaseModel):
    shg_id: str | None = None
    sender_phone: str | None = None
    text: str | None = None
    audio_base64: str | None = None
    button_id: str | None = None
    message_id: str | None = None
    payload: dict | None = None


class ExotelWebhookIn(BaseModel):
    shg_id: str | None = None
    From: str | None = None
    CallSid: str | None = None
    transcript: str | None = None
    digits: str | None = None


class JanAICafeIn(BaseModel):
    shg_id: str | None = None
    member_phone: str
    notes_text: str
    member_consented: bool = False
    intent_override: str | None = None
    submission_id: str | None = None


@router.post("/whatsapp")
def whatsapp_inbound(body: WhatsAppWebhookIn, scope: str = Depends(whatsapp_scope), db: Session = Depends(get_db)):
    inbound = parse_whatsapp_webhook(body.model_dump())
    member, inbound.sender_phone = registered_phone(db, inbound.sender_phone)
    shg_id = receiving_group(db, scope, body.shg_id, member)
    outcome = run_intake_pipeline(db, shg_id=shg_id, inbound=inbound)
    db.commit()
    return {
        "trace_id": outcome.trace_id,
        "inbound_message_id": outcome.inbound_message_id,
        "status": outcome.status,
        "order_id": outcome.order_id,
        "clarification_prompt": outcome.clarification_prompt,
        "onboarding_played": outcome.onboarding_played,
    }


@router.post("/exotel")
def exotel_inbound(body: ExotelWebhookIn, scope: str = Depends(voice_scope), db: Session = Depends(get_db)):
    inbound = parse_exotel_webhook(body.model_dump())
    member, inbound.sender_phone = registered_phone(db, inbound.sender_phone)
    shg_id = receiving_group(db, scope, body.shg_id, member)
    outcome = run_intake_pipeline(db, shg_id=shg_id, inbound=inbound)
    db.commit()

    if outcome.status == "UNROUTED":
        prompt = OutboundChoicePrompt(
            fact="We received your call.",
            action="Tell us what you are calling about.",
            request="Choose an option on your keypad.",
            options=[
                ChoiceOption("NEW_ORDER", "New Order", "1"),
                ChoiceOption("BLOCKER_REPORT", "Problem or Blocker", "2"),
                ChoiceOption("FINISHED_WORK", "Finished Work", "3"),
            ],
        )
        return Response(content=build_exoml_response(prompt), media_type="application/xml")

    return {
        "trace_id": outcome.trace_id,
        "inbound_message_id": outcome.inbound_message_id,
        "status": outcome.status,
        "order_id": outcome.order_id,
        "clarification_prompt": outcome.clarification_prompt,
        "onboarding_played": outcome.onboarding_played,
    }


@router.post("/janai-cafe")
def janai_cafe_inbound(body: JanAICafeIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    try:
        inbound = parse_janai_cafe_submission({**body.model_dump(), "operator_id": leader.id})
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    member, inbound.sender_phone = registered_phone(db, inbound.sender_phone)
    if not member:
        raise HTTPException(404, "Member not found")
    receiving_group(db, leader.shg_id, body.shg_id, member)
    if body.intent_override not in ("NEW_ORDER", "FINISHED_WORK"):
        raise HTTPException(422, "Choose new order or finished work. Report blockers in Production or Orders.")
    outcome = run_intake_pipeline(db, shg_id=leader.shg_id, inbound=inbound)
    db.commit()
    return {
        "trace_id": outcome.trace_id,
        "inbound_message_id": outcome.inbound_message_id,
        "status": outcome.status,
        "order_id": outcome.order_id,
        "clarification_prompt": outcome.clarification_prompt,
        "onboarding_played": outcome.onboarding_played,
    }


@router.api_route("/exotel/comms/{comms_id}", methods=["GET", "POST"])
def exotel_comms_exoml(comms_id: str, ticket: str = "", db: Session = Depends(get_db)):
    """Serve ExoML spoken script for an outbound voice notification queued via CommsLog."""
    from app.models.governance import CommsLog

    log = db.get(CommsLog, comms_id)
    proof = (log.rendered_payload or {}).get("playback", {}) if log else {}
    if not proof or proof.get("expires", 0) <= time.time() or not secrets.compare_digest(
            proof["digest"], hashlib.sha256(ticket.encode()).hexdigest()):
        raise HTTPException(401, "Valid playback ticket required")
    member = db.get(Member, log.recipient_member_id) if log.recipient_member_id else None
    if not member or not member.is_active or not member.shg.is_active or member.shg_id != log.shg_id:
        raise HTTPException(status_code=404, detail="CommsLog not found")
    prompt = OutboundChoicePrompt(
        fact=log.fact_text,
        action=log.action_text,
        request=log.request_text,
        language=log.language or "kn",
    )
    return Response(content=build_exoml_response(prompt), media_type="application/xml")


class ExotelSelfServiceIn(BaseModel):
    From: str | None = None
    sender_phone: str | None = None
    digits: str | None = None
    shg_id: str | None = None


@router.post("/exotel/self-service")
def exotel_member_self_service(body: ExotelSelfServiceIn, scope: str = Depends(voice_scope), db: Session = Depends(get_db)):
    """Automated member self-service IVR: Press 1=job allocation, 2=earnings, 3=replay last message, 4=report."""
    from sqlalchemy import select

    from app.models.governance import CommsLog
    from app.models.intake import Order
    from app.models.money import LedgerAccount, PayoutBatch
    from app.models.people import Member
    from app.models.planning import Task, TaskAssignment

    phone = body.From or body.sender_phone
    if not phone:
        prompt = OutboundChoicePrompt(
            fact="Welcome to SakhiSetu member helpline.",
            action="We could not read your phone number.",
            request="Please call from your registered number.",
            language="en",
        )
        return Response(content=build_exoml_response(prompt), media_type="application/xml")

    member, _ = registered_phone(db, phone)
    if member or scope != "*":
        receiving_group(db, scope, body.shg_id, member)
    if not member:
        prompt = OutboundChoicePrompt(
            fact="Your number is not registered with a SakhiSetu group.",
            action="Ask your SHG leader to add your phone number.",
            request="Thank you for calling.",
            language="en",
        )
        return Response(content=build_exoml_response(prompt), media_type="application/xml")

    digits = (body.digits or "").strip()
    lang = member.preferred_language or "kn"

    if not digits:
        prompt = OutboundChoicePrompt(
            fact=f"Namaste {member.name}.",
            action="Welcome to SakhiSetu automated member helpline.",
            request="Choose what you want to hear.",
            language=lang,
            options=[
                ChoiceOption("JOB_ALLOCATION", "your current job allocation", "1"),
                ChoiceOption("EARNINGS", "your earnings and payout status", "2"),
                ChoiceOption("REPLAY_LAST", "your latest message replay", "3"),
                ChoiceOption("REPORT_STATUS", "report a blocker or finished work", "4"),
            ],
        )
        return Response(
            content=build_exoml_response(prompt, gather_action_url="/api/webhooks/exotel/self-service"),
            media_type="application/xml",
        )

    if digits == "1":
        assignments = db.scalars(
            select(TaskAssignment)
            .where(
                TaskAssignment.member_id == member.id,
                TaskAssignment.status.in_(["APPROVED", "IN_PROGRESS", "PROPOSED"]),
                TaskAssignment.assigned_units > 0,
            )
            .order_by(TaskAssignment.created_at.desc())
        ).all()
        if not assignments:
            fact = "You have no active work assignments right now."
        else:
            parts = []
            for a in assignments[:3]:
                order = db.get(Order, a.order_id)
                task = db.get(Task, a.task_id)
                o_code = order.order_code if order else "order"
                step = task.step_name if task else "task"
                parts.append(
                    f"{o_code} {step}: {a.assigned_units} units, {max(a.completed_units, a.passed_units)} completed"
                )
            fact = "Your current job allocations: " + "; ".join(parts) + "."
        prompt = OutboundChoicePrompt(
            fact=fact,
            action="This allocation is saved in your group record.",
            request="Press 2 for earnings, 3 for latest message, or hang up.",
            language=lang,
            options=[
                ChoiceOption("EARNINGS", "earnings", "2"),
                ChoiceOption("REPLAY_LAST", "latest message", "3"),
            ],
        )
        return Response(
            content=build_exoml_response(prompt, gather_action_url="/api/webhooks/exotel/self-service"),
            media_type="application/xml",
        )

    if digits == "2":
        acct = db.scalar(select(LedgerAccount).where(LedgerAccount.member_id == member.id))
        bal = acct.balance_inr if acct else 0.0
        latest_batch = db.scalar(
            select(PayoutBatch).where(PayoutBatch.shg_id == member.shg_id).order_by(PayoutBatch.created_at.desc())
        )
        batch_info = (
            f"Latest group payout batch is {latest_batch.status}."
            if latest_batch
            else "No group payout batches yet."
        )
        prompt = OutboundChoicePrompt(
            fact=f"Your recorded ledger balance is {bal:.2f} rupees. {batch_info}",
            action="No payout happens without rotating committee review.",
            request="Press 1 for job allocations or hang up.",
            language=lang,
            options=[ChoiceOption("JOB_ALLOCATION", "job allocations", "1")],
        )
        return Response(
            content=build_exoml_response(prompt, gather_action_url="/api/webhooks/exotel/self-service"),
            media_type="application/xml",
        )

    if digits == "3":
        latest_log = db.scalar(
            select(CommsLog)
            .where(CommsLog.recipient_member_id == member.id, CommsLog.is_replayable.is_(True))
            .order_by(CommsLog.created_at.desc())
        )
        if not latest_log:
            prompt = OutboundChoicePrompt(
                fact="You have no saved messages yet.",
                action="New allocations and payout notices will appear here.",
                request="Thank you for calling SakhiSetu.",
                language=lang,
            )
        else:
            prompt = OutboundChoicePrompt(
                fact=latest_log.fact_text,
                action=latest_log.action_text,
                request=latest_log.request_text,
                language=latest_log.language or lang,
            )
        return Response(content=build_exoml_response(prompt), media_type="application/xml")

    # digits == "4" or anything else -> prompt for blocker/finished work
    prompt = OutboundChoicePrompt(
        fact="To report a blocker or finished work, stay on the line or call the main intake menu.",
        action="Press 2 for a blocker or 3 for finished work on the main intake menu.",
        request="Your SHG leader will be notified immediately.",
        language=lang,
    )
    return Response(content=build_exoml_response(prompt), media_type="application/xml")


@router.post("/twilio/whatsapp")
async def twilio_whatsapp_inbound(
    request: Request,
    shg_id: str | None = None,
    db: Session = Depends(get_db),
):
    """Twilio WhatsApp Sandbox / Business form-encoded inbound webhook -> intake pipeline + TwiML reply."""
    import xml.etree.ElementTree as ET
    from sqlalchemy import select
    from app.models.people import SHG

    form = await request.form()
    raw_from = str(form.get("From") or "").strip()
    sender_phone = raw_from.removeprefix("whatsapp:")
    body_text = str(form.get("Body") or "").strip()
    msg_sid = str(form.get("MessageSid") or "") or None

    resolved_shg_id = shg_id
    if not resolved_shg_id:
        shg = db.scalar(select(SHG))
        if not shg:
            raise HTTPException(status_code=404, detail="No SHG configured")
        resolved_shg_id = shg.id

    inbound = parse_whatsapp_webhook(
        {
            "sender_phone": sender_phone,
            "text": body_text,
            "message_id": msg_sid,
        }
    )
    outcome = run_intake_pipeline(db, shg_id=resolved_shg_id, inbound=inbound)
    db.commit()

    reply_text = (
        (outcome.clarification_prompt or {}).get("body")
        or f"SakhiSetu received your message ({outcome.status}). Trace: {outcome.trace_id}"
    )
    root = ET.Element("Response")
    msg_el = ET.SubElement(root, "Message")
    msg_el.text = reply_text
    return Response(content=ET.tostring(root, encoding="unicode"), media_type="application/xml")


@router.post("/twilio/voice")
async def twilio_voice_inbound(
    request: Request,
    shg_id: str | None = None,
    db: Session = Depends(get_db),
):
    """Twilio Programmable Voice form-encoded inbound webhook -> automated Member Self-Service IVR TwiML."""
    form = await request.form()
    sender_phone = str(form.get("From") or "").strip() or None
    digits = str(form.get("Digits") or "").strip() or None
    return exotel_member_self_service(
        ExotelSelfServiceIn(From=sender_phone, digits=digits, shg_id=shg_id),
        scope="*",
        db=db,
    )
