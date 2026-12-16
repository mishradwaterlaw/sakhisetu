"""Leader operations API: quarantine onboarding, order review, CP-SAT planner, QC, recovery, payout, usage (§4-§11)."""

from datetime import datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.api import access
from app.api.auth import current_leader
from app.api.access import group_access as require_group_leader
from app.models.auth import GroupBuyer
from app.models.communications import Conversation, ConversationMessage, ConversationParticipant
from app.services.conversations import insert_for, project_inbound
from app.database import get_db
from app.models.governance import AgentEvent, Approval
from app.models.intake import ExtractedField, InboundMessage, Order
from app.models.money import PayoutBatch
from app.models.people import Member, Party, SHG
from app.models.planning import Blocker, RecoveryOption, Task, TaskAssignment
from app.models.quality import QCCheck, QualityRubric, ReviewRotation
from app.security import blind_index, canonical_member_phone
from app.services.consent import ConsentRequiredError, export_bank_payout_csv, grant_consent
from app.services.payout import (
    approve_payout_by_committee,
    finalize_payout_if_window_elapsed,
    initiate_payout_batch,
)
from app.services.planner import MemberCapacity, TaskSpec, solve_allocation
from app.services.pricing import compute_order_pricing
from app.services.quality import agree_or_flag_rubric, record_human_qc_decision
from app.services.rotation import RotationError, create_review_rotation, opt_out_and_reshuffle
from app.services.state_machine import StateTransitionError, record_approval_and_transition
from app.services.usage import get_shg_monthly_cost_summary

router = APIRouter(prefix="/api/leader", tags=["leader"], dependencies=[Depends(current_leader)])


class OnboardMemberFromQuarantineIn(BaseModel):
    name: str
    phone: str
    _phone = field_validator("phone")(canonical_member_phone)
    preferred_language: str = "kn"
    default_channel: str = "basic_phone_voice"
    skills: list[str] = ["stitching"]
    tools: list[str] = ["sewing_machine"]
    available_minutes_per_day: int = 240


class BuyerIn(BaseModel):
    name: str = Field(max_length=200, pattern=r"\S")
    phone: str
    _phone = field_validator("phone")(canonical_member_phone)
    preferred_language: str = "en"


class ConfirmOrderIn(BaseModel):
    agreed_price_per_unit_inr: float | None = None
    quantity: int | None = None
    reason: str | None = None


class ApprovePricingIn(BaseModel):
    agreed_price_per_unit_inr: float
    reason: str | None = None


class ApproveAllocationIn(BaseModel):
    overrides: list[dict] = []  # [{"assignment_id": ..., "new_member_id": ..., "assigned_units": ..., "reason": ...}]
    new_assignments: list[dict] = []  # [{"task_id": ..., "member_id": ..., "assigned_units": ..., "reason": ...}]


class RubricIn(BaseModel):
    criteria: list[dict]
    reference_media_ids: list[str] = []
    leader_agreed: bool
    buyer_agreed: bool
    disagreement_notes: str | None = None


class QCRecordIn(BaseModel):
    assignment_id: str
    units_checked: int
    outcome: str  # PASS | FLAG | ESCALATE
    flag_reason: str | None = None
    submitted_media_id: str | None = None


class BlockerIn(BaseModel):
    assignment_id: str | None = None
    reported_by_member_id: str
    reason: str
    remaining_units: int


class ApproveRecoveryIn(BaseModel):
    recovery_option_id: str
    reason: str | None = None


class CommitteeApproveIn(BaseModel):
    decision: str = "APPROVED"
    contest_window_hours: int = 24
    reason: str | None = None


class OptOutIn(BaseModel):
    member_id: str


class GrantConsentIn(BaseModel):
    recipient_type: str = "BANK"
    recipient_id: str | None = None
    purpose: str = "Bank payout disbursement file export"
    group_committee_approved: bool = False
    member_ids: list[str] | None = None


@router.get("/shgs/{shg_id}/dashboard", dependencies=[Depends(access.group_access)])
def get_leader_dashboard(shg_id: str, db: Session = Depends(get_db)):
    shg = db.get(SHG, shg_id)
    if not shg:
        raise HTTPException(status_code=404, detail="SHG not found")

    orders = db.scalars(select(Order).where(Order.shg_id == shg_id).order_by(Order.created_at.desc())).all()
    quarantined = db.scalars(
        select(InboundMessage).where(InboundMessage.shg_id == shg_id, InboundMessage.is_quarantined.is_(True))
    ).all()
    unrouted = db.scalars(
        select(InboundMessage).where(InboundMessage.shg_id == shg_id, InboundMessage.intent == "UNROUTED")
    ).all()
    open_blockers = db.scalars(
        select(Blocker).join(Order, Order.id == Blocker.order_id).where(Order.shg_id == shg_id, Blocker.status == "OPEN")
    ).all()
    payouts = db.scalars(
        select(PayoutBatch).where(PayoutBatch.shg_id == shg_id).order_by(PayoutBatch.created_at.desc())
    ).all()
    members = db.scalars(select(Member).where(Member.shg_id == shg_id, Member.is_active.is_(True))).all()
    usage = get_shg_monthly_cost_summary(db, shg_id)

    # Priority 1 & 2 supporting data: buyers, materials, products, live member tracking, and impact metrics
    from app.models.catalogue import Material, Product
    from app.models.pricing import QuoteCheck

    buyers = db.scalars(select(Party).join(GroupBuyer).where(GroupBuyer.shg_id == shg_id, Party.party_type == "buyer")).all()
    materials = db.scalars(select(Material)).all()
    products = db.scalars(select(Product).where(Product.is_active.is_(True))).all()
    product_names = dict(db.execute(select(Product.id, Product.name)).all())
    buyer_names = {buyer.id: buyer.name for buyer in buyers}

    quote_checks = db.scalars(
        select(QuoteCheck).join(Order, Order.id == QuoteCheck.order_id).where(Order.shg_id == shg_id)
    ).all()
    underpricing_caught = 0.0
    for qc in quote_checks:
        if qc.buyer_offer_per_unit_inr is not None and qc.buyer_offer_per_unit_inr < qc.minimum_viable_price_per_unit_inr:
            qty = float((qc.breakdown_details or {}).get("quantity", 1))
            underpricing_caught += (qc.minimum_viable_price_per_unit_inr - qc.buyer_offer_per_unit_inr) * qty

    resolved_blockers = db.scalars(
        select(Blocker)
        .join(Order, Order.id == Blocker.order_id)
        .where(Order.shg_id == shg_id, Blocker.status.in_(["RECOVERY_APPROVED", "RESOLVED"]))
    ).all()

    open_blocker_member_ids = {b.reported_by_member_id for b in open_blockers}
    member_live_status = []
    for m in members:
        m_assignments = db.scalars(
            select(TaskAssignment).join(Order, Order.id == TaskAssignment.order_id).where(
                Order.shg_id == shg_id,
                TaskAssignment.member_id == m.id,
                TaskAssignment.assigned_units > 0,
                TaskAssignment.status.notin_(["OVERRIDDEN", "REASSIGNED"]),
            )
        ).all()
        zero_unit_note = db.scalar(
            select(TaskAssignment.solver_explanation)
            .join(Order, Order.id == TaskAssignment.order_id)
            .where(
                Order.shg_id == shg_id,
                TaskAssignment.member_id == m.id,
                TaskAssignment.assigned_units == 0,
            )
            .order_by(TaskAssignment.created_at.desc())
        )
        total_assigned = sum(a.assigned_units for a in m_assignments)
        total_passed = sum(a.passed_units for a in m_assignments)
        if m.id in open_blocker_member_ids:
            live_state = "BLOCKED"
        elif total_assigned == 0:
            live_state = "NOT_STARTED"
        elif total_passed >= total_assigned:
            live_state = "SUBMITTED"
        else:
            live_state = "IN_PROGRESS"
        member_live_status.append(
            {
                "member_id": m.id,
                "name": m.name,
                "workload_preference": m.workload_preference,
                "live_status": live_state,
                "assigned_units": total_assigned,
                "passed_units": total_passed,
                "unhonored_preference_reason": zero_unit_note,
            }
        )

    return {
        "shg": {
            "id": shg.id,
            "name": shg.name,
            "village": shg.village,
            "language": shg.primary_language,
            "federation_id": shg.federation_id,
        },
        "orders": [
            {
                "id": o.id,
                "order_code": o.order_code,
                "product_name": product_names.get(o.product_id),
                "buyer_name": buyer_names.get(o.buyer_party_id),
                "status": o.status,
                "quantity": o.quantity,
                "offered_price_per_unit_inr": o.offered_price_per_unit_inr,
                "agreed_price_per_unit_inr": o.agreed_price_per_unit_inr,
                "has_uncertain_fields": o.has_uncertain_fields,
                "rubric_disagreement_risk": o.rubric_disagreement_risk,
                "due_date": o.due_date.isoformat() if o.due_date else None,
            }
            for o in orders
        ],
        "quarantined_messages": [
            {"id": m.id, "channel": m.channel, "raw_text": m.raw_text, "created_at": m.created_at.isoformat()}
            for m in quarantined
        ],
        "unrouted_messages": [
            {"id": m.id, "channel": m.channel, "raw_text": m.raw_text, "created_at": m.created_at.isoformat()}
            for m in unrouted
        ],
        "open_blockers": [
            {"id": b.id, "order_id": b.order_id, "reason": b.reason, "remaining_units": b.remaining_units}
            for b in open_blockers
        ],
        "payout_batches": [
            {
                "id": p.id,
                "order_id": p.order_id,
                "total_amount_inr": p.total_amount_inr,
                "status": p.status,
                "rotation_id": p.rotation_id,
                "breakdown_snapshot": p.breakdown_snapshot,
                "contest_window_ends_at": p.contest_window_ends_at.isoformat() if p.contest_window_ends_at else None,
            }
            for p in payouts
        ],
        "members": [
            {
                "id": m.id,
                "name": m.name,
                "role": m.role,
                "created_at": (m.created_at if m.created_at.tzinfo else m.created_at.replace(tzinfo=timezone.utc)).isoformat(),
                "preferred_language": m.preferred_language,
                "default_channel": m.default_channel,
                "skills": m.skills,
                "tools": m.tools,
                "available_minutes_per_day": m.available_minutes_per_day,
                "workload_preference": m.workload_preference,
            }
            for m in members
        ],
        "buyers": [{"id": b.id, "name": b.name} for b in buyers],
        "materials": [{"id": mat.id, "name": mat.name, "unit": mat.unit} for mat in materials],
        "products": [{"id": p.id, "name": p.name, "sku": p.sku} for p in products],
        "member_live_status": member_live_status,
        "impact_metrics": {
            "underpricing_caught_inr": round(underpricing_caught, 2),
            "recovery_actions_resolved": len(resolved_blockers),
        },
        "usage_summary": usage,
    }


class RegisterMemberIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    phone: str
    preferred_language: Literal["en", "kn", "hi"]
    default_channel: Literal["whatsapp_smartphone", "basic_phone_voice", "janai_cafe"] = "basic_phone_voice"
    skills: list[str] = Field(default_factory=list)
    tools: list[str] = Field(default_factory=list)
    available_minutes_per_day: int = Field(default=240, ge=0, le=1440)

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("phone")
    @classmethod
    def canonical_phone(cls, value: str) -> str:
        return canonical_member_phone(value)

    @field_validator("skills", "tools")
    @classmethod
    def clean_capabilities(cls, values: list[str]) -> list[str]:
        return list(dict.fromkeys(value.strip().lower().replace(" ", "_") for value in values if value.strip()))


@router.post("/shgs/{shg_id}/members", status_code=201, dependencies=[Depends(access.group_access)])
def register_member(
    body: RegisterMemberIn, leader: Member = Depends(require_group_leader), db: Session = Depends(get_db),
):
    # Older onboarding records may use the domestic spelling of an Indian phone.
    if body.phone.startswith("+91") and len(body.phone) == 13:
        domestic_hash = blind_index(body.phone[3:])
        if db.scalar(select(Member.id).where(Member.phone_hash == domestic_hash)):
            raise HTTPException(409, "Phone number already registered")
    member_id = db.scalar(
        insert_for(db, Member).values(
            shg_id=leader.shg_id, name=body.name, role="member", phone_enc=body.phone,
            phone_hash=blind_index(body.phone), preferred_language=body.preferred_language,
            default_channel=body.default_channel, skills=body.skills, tools=body.tools,
            available_minutes_per_day=body.available_minutes_per_day,
        ).on_conflict_do_nothing(index_elements=["phone_hash"]).returning(Member.id)
    )
    if member_id is None:
        raise HTTPException(409, "Phone number already registered")
    db.commit()
    return {"member_id": member_id}


@router.get("/shgs/{shg_id}/members/{member_id}", dependencies=[Depends(access.group_access), Depends(access.member_access)])
def get_member_work_profile(
    member_id: str, leader: Member = Depends(require_group_leader), db: Session = Depends(get_db),
):
    member = db.scalar(select(Member).where(
        Member.id == member_id, Member.shg_id == leader.shg_id, Member.is_active.is_(True)
    ))
    if member is None:
        raise HTTPException(404, "Member not found")
    work = db.execute(
        select(TaskAssignment.id, Order.id.label("order_id"), Order.order_code, Task.step_name,
               TaskAssignment.assigned_units, TaskAssignment.passed_units, TaskAssignment.status)
        .join_from(TaskAssignment, Order, Order.id == TaskAssignment.order_id)
        .join(Task, (Task.id == TaskAssignment.task_id) & (Task.order_id == Order.id))
        .where(TaskAssignment.member_id == member_id, Order.shg_id == leader.shg_id,
               TaskAssignment.assigned_units > 0)
        .order_by(TaskAssignment.created_at.desc(), TaskAssignment.id.desc()).limit(3)
    ).mappings().all()
    threads = db.execute(
        select(Conversation.channel, Conversation.id)
        .join(ConversationParticipant).outerjoin_from(Conversation, ConversationMessage)
        .where(Conversation.shg_id == leader.shg_id, Conversation.kind == "member",
               ConversationParticipant.member_id == member_id)
        .group_by(Conversation.channel, Conversation.id)
        .order_by(func.max(ConversationMessage.created_at).desc().nulls_last(), func.max(ConversationMessage.position).desc())
    ).all()
    by_channel = {}
    for channel, thread_id in threads:
        by_channel.setdefault(channel, thread_id)
    return {"recent_assignments": work, "conversation_id": threads[0].id if threads else None,
            "conversations_by_channel": by_channel}


@router.get("/shgs/{shg_id}/communications", dependencies=[Depends(access.group_access)])
def get_communications(
    shg_id: str,
    leader: Member = Depends(require_group_leader),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(InboundMessage, Member.name, Party.name, Order.id, Order.order_code)
        .outerjoin(Member, (Member.id == InboundMessage.sender_member_id) & (Member.shg_id == shg_id))
        .outerjoin(Party, Party.id == InboundMessage.sender_party_id)
        .outerjoin(Order, (Order.source_message_id == InboundMessage.id) & (Order.shg_id == shg_id))
        .where(InboundMessage.shg_id == shg_id)
        .order_by(InboundMessage.created_at.desc(), InboundMessage.id)
    )
    return {
        "messages": [
            {
                "id": msg.id,
                "channel": msg.channel,
                "sender": member_name or party_name,
                "text": msg.raw_text or msg.normalized_text,
                "intent": msg.intent,
                "quarantined": msg.is_quarantined,
                "created_at": msg.created_at.isoformat(),
                "order_id": order_id,
                "order_code": order_code,
            }
            for msg, member_name, party_name, order_id, order_code in rows
        ]
    }


@router.post("/quarantine/{message_id}/onboard-member", dependencies=[Depends(access.message_access)])
def onboard_member_from_quarantine(
    message_id: str, body: OnboardMemberFromQuarantineIn, db: Session = Depends(get_db),
):
    msg = db.scalar(select(InboundMessage).where(InboundMessage.id == message_id).with_for_update())
    if not msg or not msg.is_quarantined:
        raise HTTPException(status_code=404, detail="Quarantined message not found")

    member = Member(
        shg_id=msg.shg_id,
        name=body.name,
        role="member",
        phone_enc=body.phone,
        phone_hash=blind_index(body.phone),
        preferred_language=body.preferred_language,
        default_channel=body.default_channel,
        skills=body.skills,
        tools=body.tools,
        available_minutes_per_day=body.available_minutes_per_day,
    )
    if body.phone.startswith("+91") and db.scalar(select(Member.id).where(Member.phone_hash == blind_index(body.phone[3:]))):
        raise HTTPException(409, "Phone number already registered")
    db.add(member)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Phone number already registered") from None

    msg.sender_member_id = member.id
    msg.is_quarantined = False
    msg.intent = "PENDING"
    project_inbound(db, msg)
    db.commit()
    return {"member_id": member.id, "message_id": msg.id, "status": "ONBOARDED_AND_UNQUARANTINED"}


def _add_group_buyer(db: Session, shg_id: str, body: BuyerIn) -> Party:
    buyer = Party(
        party_type="buyer",
        name=body.name.strip(),
        phone_enc=body.phone,
        phone_hash=blind_index(body.phone),
        preferred_language=body.preferred_language,
    )
    db.add(buyer)
    db.flush()

    db.add(GroupBuyer(shg_id=shg_id, party_id=buyer.id))
    return buyer


@router.post("/shgs/{shg_id}/buyers", status_code=201, dependencies=[Depends(require_group_leader)])
def create_group_buyer(shg_id: str, body: BuyerIn, db: Session = Depends(get_db)):
    # Serialize concurrent additions for this group before checking the phone.
    db.scalar(select(SHG.id).where(SHG.id == shg_id).with_for_update())
    existing = db.scalar(select(Party).join(GroupBuyer).where(
        GroupBuyer.shg_id == shg_id, Party.party_type == "buyer", Party.phone_hash == blind_index(body.phone)
    ))
    if existing:
        raise HTTPException(409, f"This phone number already belongs to {existing.name}. Select that buyer instead.")
    buyer = _add_group_buyer(db, shg_id, body)
    db.commit()
    return {"id": buyer.id, "name": buyer.name}


@router.post("/quarantine/{message_id}/onboard-buyer", dependencies=[Depends(access.message_access)])
def onboard_buyer_from_quarantine(
    message_id: str, body: BuyerIn, db: Session = Depends(get_db),
):
    msg = db.scalar(select(InboundMessage).where(InboundMessage.id == message_id).with_for_update())
    if not msg or not msg.is_quarantined:
        raise HTTPException(status_code=404, detail="Quarantined message not found")

    buyer = _add_group_buyer(db, msg.shg_id, body)
    msg.sender_party_id = buyer.id
    msg.is_quarantined = False
    msg.intent = "PENDING"
    project_inbound(db, msg)
    db.commit()
    return {"buyer_party_id": buyer.id, "message_id": msg.id, "status": "ONBOARDED_AND_UNQUARANTINED"}


def _ensure_order_quality_rotation(
    db: Session,
    order: Order,
    assignments: list[TaskAssignment],
) -> ReviewRotation | None:
    """Create the order's rotating QC committee once assignments exist so UI QC actions never deadlock."""
    existing = db.scalar(
        select(ReviewRotation)
        .where(
            ReviewRotation.shg_id == order.shg_id,
            ReviewRotation.purpose == "QUALITY",
            ReviewRotation.target_entity_type == "order",
            ReviewRotation.target_entity_id == order.id,
        )
        .order_by(ReviewRotation.created_at.desc())
    )
    if existing is not None or not assignments:
        return existing

    active_members = db.scalars(
        select(Member).where(Member.shg_id == order.shg_id, Member.is_active.is_(True))
    ).all()
    if not active_members:
        return None

    assigned_ids = {a.member_id for a in assignments if a.status != "OVERRIDDEN"}
    non_assigned = [m.id for m in active_members if m.id not in assigned_ids]
    return create_review_rotation(
        db,
        shg_id=order.shg_id,
        purpose="QUALITY",
        target_entity_type="order",
        target_entity_id=order.id,
        committee_size=2,
        exclude_member_ids=assigned_ids if non_assigned else None,
    )


@router.get("/orders/{order_id}", dependencies=[Depends(access.order_access)])
def get_order_review_detail(order_id: str, db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    source_msg = db.scalar(select(InboundMessage).where(
        InboundMessage.id == order.source_message_id, InboundMessage.shg_id == order.shg_id))
    fields = db.scalars(select(ExtractedField).where(ExtractedField.order_id == order_id)).all()
    tasks = db.scalars(select(Task).where(Task.order_id == order_id)).all()
    assignments = db.scalars(select(TaskAssignment).join(Member).where(
        TaskAssignment.order_id == order_id, Member.shg_id == order.shg_id)).all()
    rubric = db.scalar(select(QualityRubric).where(QualityRubric.order_id == order_id))
    qc_checks = db.scalars(select(QCCheck).where(QCCheck.order_id == order_id)).all()
    quality_rot = db.scalar(
        select(ReviewRotation)
        .where(
            ReviewRotation.shg_id == order.shg_id,
            ReviewRotation.purpose == "QUALITY",
            ReviewRotation.target_entity_type == "order",
            ReviewRotation.target_entity_id == order_id,
        )
        .order_by(ReviewRotation.created_at.desc())
    )
    if quality_rot is None and order.status in ("ALLOCATION_APPROVED", "IN_PRODUCTION", "QC_PENDING", "QC_PASSED"):
        from app.services.rotation import create_review_rotation

        try:
            quality_rot = create_review_rotation(
                db,
                shg_id=order.shg_id,
                purpose="QUALITY",
                target_entity_type="order",
                target_entity_id=order_id,
            )
            db.commit()
        except Exception:
            db.rollback()
            quality_rot = None
    order_blockers = db.scalars(
        select(Blocker).where(Blocker.order_id == order_id).order_by(Blocker.created_at.desc())
    ).all()
    from app.models.pricing import QuoteCheck

    latest_quote = db.scalar(
        select(QuoteCheck).where(QuoteCheck.order_id == order_id).order_by(QuoteCheck.created_at.desc())
    )
    if (
        quality_rot is None
        and order.status in ("ALLOCATION_APPROVED", "IN_PRODUCTION", "QC_PENDING", "QC_CLEARED")
        and assignments
    ):
        quality_rot = _ensure_order_quality_rotation(db, order, assignments)
        if quality_rot is not None:
            db.commit()

    latest_counter_approval = db.scalar(
        select(Approval)
        .where(
            Approval.entity_type == "order",
            Approval.entity_id == order_id,
            Approval.transition_name.like("%->COUNTER_OFFER_SENT"),
        )
        .order_by(Approval.created_at.desc())
    )
    sent_counter_offer = (
        ((latest_counter_approval.evidence or {}).get("message") or latest_counter_approval.reason)
        if latest_counter_approval
        else None
    )

    return {
        "order": {
            "id": order.id,
            "order_code": order.order_code,
            "status": order.status,
            "quantity": order.quantity,
            "offered_price_per_unit_inr": order.offered_price_per_unit_inr,
            "agreed_price_per_unit_inr": order.agreed_price_per_unit_inr,
            "due_date": order.due_date.isoformat() if order.due_date else None,
            "has_uncertain_fields": order.has_uncertain_fields,
            "rubric_disagreement_risk": order.rubric_disagreement_risk,
        },
        "raw_input": source_msg.raw_text if source_msg else None,
        "sent_counter_offer": sent_counter_offer,
        "extracted_fields": [
            {
                "id": f.id,
                "field_name": f.field_name,
                "extracted_value": f.extracted_value,
                "confidence": f.confidence,
                "source_span": f.source_span,
                "is_uncertain": f.is_uncertain,
            }
            for f in fields
        ],
        "tasks": [
            {
                "id": t.id,
                "step_name": t.step_name,
                "required_skill": t.required_skill,
                "required_tools": list(t.required_tools or []),
                "total_units": t.total_units,
                "minutes_per_unit": t.minutes_per_unit,
                "piece_rate_inr": t.piece_rate_inr,
            }
            for t in tasks
        ],
        "assignments": [
            {
                "id": a.id,
                "task_id": a.task_id,
                "member_id": a.member_id,
                "member_name": (db.get(Member, a.member_id).name if db.get(Member, a.member_id) else ""),
                "assigned_units": a.assigned_units,
                "completed_units": a.completed_units,
                "passed_units": a.passed_units,
                "estimated_minutes": a.estimated_minutes,
                "solver_explanation": a.solver_explanation,
                "solver_metadata": a.solver_metadata,
                "is_leader_override": a.is_leader_override,
                "status": a.status,
            }
            for a in assignments
        ],
        "rubric": (
            {
                "status": rubric.status,
                "criteria": rubric.criteria,
                "leader_agreed": rubric.leader_agreed,
                "buyer_agreed": rubric.buyer_agreed,
                "disagreement_notes": rubric.disagreement_notes,
            }
            if rubric
            else None
        ),
        "qc_checks": [
            {
                "id": q.id,
                "member_id": q.member_id,
                "units_checked": q.units_checked,
                "outcome": q.outcome,
                "flag_reason": q.flag_reason,
                "rotation_id": q.rotation_id,
            }
            for q in qc_checks
        ],
        "latest_quote_check": (
            {
                "material_cost_per_unit_inr": latest_quote.material_cost_inr,
                "labour_cost_per_unit_inr": latest_quote.labour_cost_inr,
                "overhead_per_unit_inr": latest_quote.overhead_inr,
                "margin_per_unit_inr": latest_quote.margin_inr,
                "minimum_viable_price_per_unit_inr": latest_quote.minimum_viable_price_per_unit_inr,
                "buyer_offer_per_unit_inr": latest_quote.buyer_offer_per_unit_inr,
                "gap_pct": latest_quote.gap_pct,
                "recommendation": latest_quote.recommendation,
                "market_trend_note": (latest_quote.breakdown_details or {}).get("market_trend_note")
                or (latest_quote.breakdown_details or {}).get("reason")
                or "",
            }
            if latest_quote
            else None
        ),
        "quality_rotation": (
            {
                "id": quality_rot.id,
                "selected_member_ids": list(quality_rot.selected_member_ids or []),
            }
            if quality_rot
            else None
        ),
        "blockers": [
            {
                "id": b.id,
                "reason": b.reason,
                "remaining_units": b.remaining_units,
                "status": b.status,
                "options": [
                    {
                        "id": o.id,
                        "option_type": o.option_type,
                        "summary": o.summary,
                        "is_selected": o.is_selected,
                    }
                    for o in db.scalars(
                        select(RecoveryOption).where(RecoveryOption.blocker_id == b.id)
                    ).all()
                ],
            }
            for b in order_blockers
        ],
    }


@router.post("/orders/{order_id}/confirm", dependencies=[Depends(access.order_access)])
def confirm_order(order_id: str, body: ConfirmOrderIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if body.quantity is not None:
        order.quantity = body.quantity
    if body.agreed_price_per_unit_inr is not None:
        order.agreed_price_per_unit_inr = body.agreed_price_per_unit_inr

    try:
        approval = record_approval_and_transition(
            db,
            shg_id=order.shg_id,
            entity_obj=order,
            entity_type="order",
            entity_id=order.id,
            current_state=order.status,
            target_state="CONFIRMED",
            actor_type="LEADER",
            actor_id=leader.id,
            reason=body.reason or "Leader confirmed draft order",
        )
        db.commit()
        return {"order_id": order.id, "status": order.status, "approval_id": approval.id}
    except StateTransitionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/orders/{order_id}/decline", dependencies=[Depends(access.order_access)])
def decline_order(order_id: str, body: ConfirmOrderIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    try:
        approval = record_approval_and_transition(
            db,
            shg_id=order.shg_id,
            entity_obj=order,
            entity_type="order",
            entity_id=order.id,
            current_state=order.status,
            target_state="DECLINED",
            actor_type="LEADER",
            actor_id=leader.id,
            reason=body.reason or "Leader declined order",
        )
        db.commit()
        return {"order_id": order.id, "status": order.status, "approval_id": approval.id}
    except StateTransitionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


class RejectOrderIn(BaseModel):
    leader_id: str | None = None
    reason: str = "Leader rejected draft order"


@router.post("/orders/{order_id}/reject")
def reject_order(
    order_id: str,
    body: RejectOrderIn,
    leader: Member = Depends(access.order_access),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    try:
        approval = record_approval_and_transition(
            db,
            shg_id=order.shg_id,
            entity_obj=order,
            entity_type="order",
            entity_id=order.id,
            current_state=order.status,
            target_state="CANCELLED",
            actor_type="LEADER",
            actor_id=leader.id,
            reason=body.reason or "Leader rejected draft order",
        )
        db.commit()
        return {"order_id": order.id, "status": order.status, "approval_id": approval.id}
    except StateTransitionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/orders/{order_id}/pricing", dependencies=[Depends(access.order_access)])
def evaluate_pricing(order_id: str, db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    breakdown = compute_order_pricing(
        db,
        order_id=order.id,
        product_id=order.product_id,
        quantity=order.quantity,
        buyer_offer_per_unit_inr=order.offered_price_per_unit_inr,
    )
    db.commit()
    return breakdown.__dict__


@router.post("/orders/{order_id}/approve-pricing", dependencies=[Depends(access.order_access)])
def approve_pricing(order_id: str, body: ApprovePricingIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    order.agreed_price_per_unit_inr = body.agreed_price_per_unit_inr
    try:
        approval = record_approval_and_transition(
            db,
            shg_id=order.shg_id,
            entity_obj=order,
            entity_type="order",
            entity_id=order.id,
            current_state=order.status,
            target_state="PRICING_APPROVED",
            actor_type="LEADER",
            actor_id=leader.id,
            reason=body.reason or f"Agreed price ₹{body.agreed_price_per_unit_inr:.2f}/unit",
        )
        db.commit()
        return {"order_id": order.id, "status": order.status, "approval_id": approval.id}
    except StateTransitionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/orders/{order_id}/plan", dependencies=[Depends(access.order_access)])
def run_cpsat_planner(order_id: str, horizon_days: int = 5, db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    tasks = db.scalars(select(Task).where(Task.order_id == order_id)).all()
    members = db.scalars(select(Member).where(Member.shg_id == order.shg_id, Member.is_active.is_(True))).all()

    task_specs = [
        TaskSpec(
            task_id=t.id,
            step_name=t.step_name,
            required_skill=t.required_skill,
            required_tools=list(t.required_tools or []),
            total_units=t.total_units,
            minutes_per_unit=t.minutes_per_unit,
        )
        for t in tasks
    ]
    member_caps = [
        MemberCapacity(
            member_id=m.id,
            name=m.name,
            skills=list(m.skills or []),
            tools=list(m.tools or []),
            available_minutes=m.available_minutes_per_day,
            workload_preference=m.workload_preference,
            consecutive_max_share_cycles=m.consecutive_max_share_cycles,
        )
        for m in members
    ]

    result = solve_allocation(task_specs, member_caps, horizon_days=horizon_days)
    if not result.feasible:
        raise HTTPException(status_code=422, detail=result.infeasibility_reason)

    # Replace any prior PROPOSED assignments
    existing = db.scalars(select(TaskAssignment).where(TaskAssignment.order_id == order_id)).all()
    for e in existing:
        db.delete(e)

    created = []
    for a in result.assignments:
        ta = TaskAssignment(
            order_id=order_id,
            task_id=a.task_id,
            member_id=a.member_id,
            assigned_units=a.assigned_units,
            estimated_minutes=a.estimated_minutes,
            solver_explanation=a.explanation,
            solver_metadata=a.solver_metadata,
            status="PROPOSED",
        )
        db.add(ta)
        created.append(ta)

    if order.status in ("PRICING_APPROVED", "CONFIRMED"):
        order.status = "ALLOCATION_PROPOSED"
    db.commit()
    return {
        "order_id": order.id,
        "status": order.status,
        "fairness_max_utilization_pct": result.fairness_max_utilization_pct,
        "fairness_warnings": result.fairness_warnings,
        "assignments": [
            {
                "id": ta.id,
                "task_id": ta.task_id,
                "member_id": ta.member_id,
                "assigned_units": ta.assigned_units,
                "explanation": ta.solver_explanation,
            }
            for ta in created
        ],
    }


@router.post("/orders/{order_id}/approve-allocation", dependencies=[Depends(access.order_access)])
def approve_allocation(order_id: str, body: ApproveAllocationIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    access.check_members(db, order.shg_id, [row["new_member_id"] for row in body.overrides if row.get("new_member_id")]
                         + [row.get("member_id") for row in body.new_assignments])
    for row in body.new_assignments:
        access.check_order_child(db, Task, row.get("task_id"), order_id)
    for ov in body.overrides:
        access.check_order_child(db, TaskAssignment, ov.get("assignment_id"), order_id)
        ta = db.get(TaskAssignment, ov["assignment_id"])
        if ta and ta.order_id == order_id and ta.status != "OVERRIDDEN":
            new_member_id = ov.get("new_member_id") or ta.member_id
            new_units = int(ov["assigned_units"]) if ov.get("assigned_units") is not None else ta.assigned_units
            if new_member_id == ta.member_id and new_units == ta.assigned_units:
                continue
            override_reason = ov.get("reason") or "Leader adjustment"
            ta.status = "OVERRIDDEN"
            if new_units > 0:
                task = db.get(Task, ta.task_id)
                est_minutes = round(new_units * task.minutes_per_unit, 2) if task else ta.estimated_minutes
                db.add(
                    TaskAssignment(
                        order_id=ta.order_id,
                        task_id=ta.task_id,
                        member_id=new_member_id,
                        assigned_units=new_units,
                        completed_units=0,
                        passed_units=0,
                        estimated_minutes=est_minutes,
                        solver_explanation=f"Leader adjustment replacing assignment {ta.id}: {override_reason}",
                        solver_metadata={
                            "overridden_assignment_id": ta.id,
                            "previous_member_id": ta.member_id,
                            "previous_units": ta.assigned_units,
                        },
                        is_leader_override=True,
                        override_reason=override_reason,
                        status="APPROVED",
                    )
                )

    for na in body.new_assignments:
        units = int(na.get("assigned_units") or 0)
        if units <= 0:
            continue
        task = db.get(Task, na.get("task_id"))
        if not task or task.order_id != order_id:
            continue
        reason = na.get("reason") or "Leader manual addition"
        db.add(
            TaskAssignment(
                order_id=order_id,
                task_id=task.id,
                member_id=na["member_id"],
                assigned_units=units,
                completed_units=0,
                passed_units=0,
                estimated_minutes=round(units * task.minutes_per_unit, 2),
                solver_explanation=f"Leader added assignment: {reason}",
                solver_metadata={"added_by_leader": True},
                is_leader_override=True,
                override_reason=reason,
                status="APPROVED",
            )
        )

    try:
        approval = record_approval_and_transition(
            db,
            shg_id=order.shg_id,
            entity_obj=order,
            entity_type="order",
            entity_id=order.id,
            current_state=order.status,
            target_state="ALLOCATION_APPROVED",
            actor_type="LEADER",
            actor_id=leader.id,
            reason=f"Allocation approved ({len(body.overrides)} overrides, {len(body.new_assignments)} additions)",
        )
        assignments = db.scalars(select(TaskAssignment).where(TaskAssignment.order_id == order_id)).all()
        for a in assignments:
            if a.status == "PROPOSED":
                a.status = "APPROVED"
        _ensure_order_quality_rotation(db, order, assignments)
        db.flush()
        from app.services.notifications import enqueue_comms_dispatch, queue_allocation_notifications

        comms_ids = queue_allocation_notifications(db, order_id=order_id)
        db.commit()
        dispatch_info = enqueue_comms_dispatch(comms_ids, db=db)
        if dispatch_info.get("mode") == "inline_fallback":
            db.commit()
        return {
            "order_id": order.id,
            "status": order.status,
            "approval_id": approval.id,
            "notifications_queued": len(comms_ids),
            "dispatch_mode": dispatch_info.get("mode"),
        }
    except StateTransitionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/orders/{order_id}/rubric", dependencies=[Depends(access.order_access)])
def update_rubric(order_id: str, body: RubricIn, db: Session = Depends(get_db)):
    access.check_media(db, body.reference_media_ids, db.get(Order, order_id))
    rubric = agree_or_flag_rubric(
        db,
        order_id=order_id,
        criteria=body.criteria,
        reference_media_ids=body.reference_media_ids,
        leader_agreed=body.leader_agreed,
        buyer_agreed=body.buyer_agreed,
        disagreement_notes=body.disagreement_notes,
    )
    db.commit()
    return {"rubric_id": rubric.id, "status": rubric.status}


@router.post("/orders/{order_id}/qc", dependencies=[Depends(access.order_access)])
def record_qc(order_id: str, body: QCRecordIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    try:
        access.check_order_child(db, TaskAssignment, body.assignment_id, order_id)
        if body.submitted_media_id:
            access.check_media(db, [body.submitted_media_id], db.get(Order, order_id))
        qc = record_human_qc_decision(
            db,
            order_id=order_id,
            assignment_id=body.assignment_id,
            submitted_media_id=body.submitted_media_id,
            reviewer_member_id=leader.id,
            units_checked=body.units_checked,
            outcome=body.outcome,
            flag_reason=body.flag_reason,
        )
        from app.services.notifications import enqueue_comms_dispatch, queue_qc_coaching_notification

        comms_ids = queue_qc_coaching_notification(db, qc_check_id=qc.id)
        db.commit()
        if comms_ids:
            dispatch_info = enqueue_comms_dispatch(comms_ids, db=db)
            if dispatch_info.get("mode") == "inline_fallback":
                db.commit()
        return {"qc_check_id": qc.id, "outcome": qc.outcome, "rotation_id": qc.rotation_id}
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/orders/{order_id}/blockers", dependencies=[Depends(access.order_access)])
def report_blocker(order_id: str, body: BlockerIn, db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    access.check_members(db, order.shg_id, [body.reported_by_member_id])
    access.check_order_child(db, TaskAssignment, body.assignment_id, order_id)
    blocker = Blocker(
        order_id=order_id,
        assignment_id=body.assignment_id,
        reported_by_member_id=body.reported_by_member_id,
        reason=body.reason,
        remaining_units=body.remaining_units,
        status="OPEN",
    )
    db.add(blocker)
    db.flush()

    opt1 = RecoveryOption(
        blocker_id=blocker.id,
        option_type="REASSIGN_UNITS",
        summary=f"Reassign {body.remaining_units} remaining units to members with free capacity",
        proposed_payload={"remaining_units": body.remaining_units},
    )
    opt2 = RecoveryOption(
        blocker_id=blocker.id,
        option_type="EXTEND_DEADLINE",
        summary="Request 48-hour deadline extension from buyer",
        proposed_payload={"extension_hours": 48},
    )
    db.add_all([opt1, opt2])
    db.commit()
    return {
        "blocker_id": blocker.id,
        "options": [
            {"id": opt1.id, "type": opt1.option_type, "summary": opt1.summary},
            {"id": opt2.id, "type": opt2.option_type, "summary": opt2.summary},
        ],
    }


@router.post("/blockers/{blocker_id}/approve-recovery", dependencies=[Depends(access.blocker_access)])
def approve_recovery(blocker_id: str, body: ApproveRecoveryIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    blocker = db.get(Blocker, blocker_id)
    if not blocker:
        raise HTTPException(status_code=404, detail="Blocker not found")
    order = db.get(Order, blocker.order_id)
    opt = db.get(RecoveryOption, body.recovery_option_id)
    if not opt or opt.blocker_id != blocker_id:
        raise HTTPException(status_code=404, detail="Recovery option not found")

    opt.is_selected = True
    approval = record_approval_and_transition(
        db,
        shg_id=order.shg_id,
        entity_obj=blocker,
        entity_type="blocker",
        entity_id=blocker.id,
        current_state=blocker.status,
        target_state="RECOVERY_APPROVED",
        actor_type="LEADER",
        actor_id=leader.id,
        reason=body.reason or f"Selected {opt.option_type}",
    )

    created_assignment_ids: list[str] = []
    if opt.option_type == "REASSIGN_UNITS" and blocker.remaining_units > 0:
        orig = db.get(TaskAssignment, blocker.assignment_id) if blocker.assignment_id else None
        task = db.get(Task, orig.task_id) if orig else db.scalar(select(Task).where(Task.order_id == order.id))
        if orig:
            orig.status = "REASSIGNED"

        excluded = {blocker.reported_by_member_id}
        if orig:
            excluded.add(orig.member_id)

        candidates = db.scalars(
            select(Member).where(Member.shg_id == order.shg_id, Member.is_active.is_(True))
        ).all()
        eligible = [m for m in candidates if m.id not in excluded]
        if task:
            skilled = [m for m in eligible if task.required_skill in (m.skills or [])]
            if skilled:
                eligible = skilled

        if eligible and task:
            target_member = eligible[0]
            new_ta = TaskAssignment(
                order_id=order.id,
                task_id=task.id,
                member_id=target_member.id,
                assigned_units=blocker.remaining_units,
                completed_units=0,
                passed_units=0,
                estimated_minutes=round(blocker.remaining_units * task.minutes_per_unit, 2),
                solver_explanation=(
                    f"Recovery reassignment from blocker {blocker.id}"
                    + (f" (replaced assignment {orig.id})" if orig else "")
                ),
                solver_metadata={
                    "blocker_id": blocker.id,
                    "replaced_assignment_id": orig.id if orig else None,
                    "recovery_option_id": opt.id,
                },
                is_leader_override=False,
                status="APPROVED",
            )
            db.add(new_ta)
            db.flush()
            created_assignment_ids.append(new_ta.id)

    from app.services.notifications import enqueue_comms_dispatch, queue_blocker_recovery_notifications

    comms_ids = queue_blocker_recovery_notifications(
        db, blocker_id=blocker.id, created_assignment_ids=created_assignment_ids
    )
    db.commit()
    if comms_ids:
        dispatch_info = enqueue_comms_dispatch(comms_ids, db=db)
        if dispatch_info.get("mode") == "inline_fallback":
            db.commit()
    return {
        "blocker_id": blocker.id,
        "status": blocker.status,
        "approval_id": approval.id,
        "created_assignment_ids": created_assignment_ids,
        "notifications_queued": len(comms_ids),
    }


@router.post("/orders/{order_id}/payouts/initiate", dependencies=[Depends(access.order_access)])
def initiate_payout(order_id: str, db: Session = Depends(get_db)):
    try:
        batch = initiate_payout_batch(db, order_id=order_id)
        db.commit()
        rotation = db.get(ReviewRotation, batch.rotation_id)
        return {
            "batch_id": batch.id,
            "status": batch.status,
            "total_amount_inr": batch.total_amount_inr,
            "selected_committee_member_ids": rotation.selected_member_ids if rotation else [],
            "selection_seed": rotation.selection_seed if rotation else None,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/payouts/{batch_id}/committee-approve", dependencies=[Depends(access.payout_access)])
def committee_approve_payout(batch_id: str, body: CommitteeApproveIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    try:
        res = approve_payout_by_committee(
            db,
            batch_id=batch_id,
            reviewer_member_id=leader.id,
            decision=body.decision,
            contest_window_hours=body.contest_window_hours,
            reason=body.reason,
        )
        batch = res["batch"]
        db.commit()
        return {
            "batch_id": batch.id,
            "status": batch.status,
            "required_quorum": res["required_quorum"],
            "approved_member_ids": res["approved_member_ids"],
            "pending_member_ids": res["pending_member_ids"],
            "contest_window_ends_at": batch.contest_window_ends_at.isoformat() if batch.contest_window_ends_at else None,
        }
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except (ValueError, StateTransitionError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/rotations/{rotation_id}/opt-out", dependencies=[Depends(access.rotation_access)])
def rotation_opt_out(rotation_id: str, body: OptOutIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    if body.member_id != leader.id:
        raise HTTPException(403, "Only the selected reviewer may opt out")
    try:
        rot = opt_out_and_reshuffle(db, rotation_id=rotation_id, member_id=leader.id)
    except RotationError as exc:
        raise HTTPException(400, str(exc)) from exc
    db.commit()
    return {
        "rotation_id": rot.id,
        "selected_member_ids": rot.selected_member_ids,
        "opted_out_member_ids": rot.opted_out_member_ids,
        "selection_seed": rot.selection_seed,
    }


@router.post("/payouts/{batch_id}/evaluate-window", dependencies=[Depends(access.payout_access)])
def evaluate_payout_window(batch_id: str, db: Session = Depends(get_db)):
    batch = finalize_payout_if_window_elapsed(db, batch_id=batch_id)
    db.commit()
    return {"batch_id": batch.id, "status": batch.status}


@router.post("/shgs/{shg_id}/consent", dependencies=[Depends(access.group_access)])
def grant_shg_consent(shg_id: str, body: GrantConsentIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    access.check_members(db, shg_id, body.member_ids)
    ev = grant_consent(
        db,
        shg_id=shg_id,
        granted_by_member_id=leader.id,
        recipient_type=body.recipient_type,
        recipient_id=body.recipient_id,
        purpose=body.purpose,
        scope={
            "recorded_by_leader_id": leader.id,
            "shg_id": shg_id,
            "group_committee_approved": body.group_committee_approved,
        },
        member_ids=body.member_ids,
    )
    db.commit()
    return {"consent_event_id": ev.id}


@router.get("/payouts/{batch_id}/export-bank-csv", dependencies=[Depends(access.payout_access), Depends(access.consent_access)])
def export_bank_csv(batch_id: str, consent_event_id: str | None = None, db: Session = Depends(get_db)):
    try:
        csv_text = export_bank_payout_csv(db, batch_id=batch_id, consent_event_id=consent_event_id)
        return Response(content=csv_text, media_type="text/csv")
    except ConsentRequiredError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


@router.get("/traces/{trace_id}")
def get_agent_trace(trace_id: str, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    events = db.scalars(
        select(AgentEvent).where(AgentEvent.trace_id == trace_id, AgentEvent.shg_id == leader.shg_id).order_by(AgentEvent.created_at.asc())
    ).all()
    if not events:
        raise HTTPException(404, "Trace not found")
    return {
        "trace_id": trace_id,
        "events": [
            {
                "step_name": e.step_name,
                "agent_name": e.agent_name,
                "confidence": e.confidence,
                "latency_ms": e.latency_ms,
                "status": e.status,
                "input_summary": e.input_summary,
                "output_summary": e.output_summary,
            }
            for e in events
        ],
    }


class ManualOrderIn(BaseModel):
    shg_id: str
    buyer_party_id: str
    product_name: str
    quantity: int
    offered_price_per_unit_inr: float
    due_in_days: int = 10
    notes: str = ""


@router.post("/orders/manual")
def create_manual_leader_order(body: ManualOrderIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    """§21: Direct manual order-entry by leader. Converges into the exact same InboundMessage -> DRAFT pipeline."""
    if body.shg_id != leader.shg_id or not db.get(GroupBuyer, (leader.shg_id, body.buyer_party_id)):
        raise HTTPException(404, "Group buyer not found")

    return _create_leader_draft(body, leader, db)


@router.post("/orders/simulate")
def simulate_buyer_order(leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    # Keep simulated orders separate from real buyers, including in newly registered groups.
    buyer = db.scalar(select(Party).join(GroupBuyer).where(
        GroupBuyer.shg_id == leader.shg_id, Party.party_type == "buyer",
        Party.name == "Sample Buyer", Party.phone_hash.is_(None),
    ))
    if buyer is None:
        buyer = Party(party_type="buyer", name="Sample Buyer")
        db.add(buyer)
        db.flush()
        db.add(GroupBuyer(shg_id=leader.shg_id, party_id=buyer.id))

    sample = ManualOrderIn(
        shg_id=leader.shg_id, buyer_party_id=buyer.id, product_name="Cotton Tote Bag",
        quantity=40, offered_price_per_unit_inr=185, due_in_days=12, notes="Simulated order",
    )
    return _create_leader_draft(sample, leader, db)


def _create_leader_draft(body: ManualOrderIn, leader: Member, db: Session):
    from app.adapters.channels.base import NormalizedInbound
    from app.adapters.lyzr.orchestrator import run_intake_pipeline

    synthetic_text = (
        f"New order: {body.quantity} {body.product_name} at Rs {body.offered_price_per_unit_inr} "
        f"in {body.due_in_days} days. {body.notes}"
    ).strip()
    inbound = NormalizedInbound(
        channel="leader_manual",
        provider_message_id=None,
        sender_phone=leader.phone_enc,
        raw_text=synthetic_text,
        button_payload_id="NEW_ORDER",
        operator_id=leader.id,
        member_consented=True,
        raw_payload=body.model_dump(),
    )
    outcome = run_intake_pipeline(
        db, shg_id=body.shg_id, inbound=inbound, buyer_party_id_hint=body.buyer_party_id
    )
    db.commit()
    return {
        "trace_id": outcome.trace_id,
        "order_id": outcome.order_id,
        "status": outcome.status,
    }


@router.post("/orders/{order_id}/counter-offer-draft", dependencies=[Depends(access.order_access)])
def get_buyer_counter_offer_draft(order_id: str, force_draft: bool = False, db: Session = Depends(get_db)):
    """§15: Margin-aware analysis & counter-offer draft (never auto-send)."""
    from app.models.catalogue import Product
    from app.services.pricing import analyze_and_draft_pricing
    from app.services.usage import record_usage

    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    product = db.get(Product, order.product_id) if order.product_id else None
    shg = db.get(SHG, order.shg_id)
    breakdown = compute_order_pricing(
        db,
        order_id=order.id,
        product_id=order.product_id,
        quantity=order.quantity,
        buyer_offer_per_unit_inr=order.offered_price_per_unit_inr,
        persist=False,
    )
    result = analyze_and_draft_pricing(
        breakdown,
        shg_id=order.shg_id,
        order_code=order.order_code,
        product_name=product.name if product else "Product",
        quantity=order.quantity,
        leader_language=shg.primary_language if shg else "en",
        session_id=f"pricing_{order.id}",
        force_draft=force_draft,
    )
    if result.get("tokens", 0) > 0:
        record_usage(
            db,
            shg_id=order.shg_id,
            resource_type="LLM_TOKENS",
            provider="lyzr",
            quantity=result["tokens"],
            unit="tokens",
            trace_id=result.get("trace_id"),
        )
        db.commit()
    return result


class SendCounterOfferIn(BaseModel):
    message: str
    counter_price_per_unit_inr: float | None = None


@router.post("/orders/{order_id}/send-counter-offer", dependencies=[Depends(access.order_access)])
def send_counter_offer(order_id: str, body: SendCounterOfferIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    """Explicit leader gate to send a counter-offer and enter COUNTER_OFFER_SENT for negotiation."""
    from app.models.governance import CommsLog

    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    try:
        approval = record_approval_and_transition(
            db,
            shg_id=order.shg_id,
            entity_obj=order,
            entity_type="order",
            entity_id=order.id,
            current_state=order.status,
            target_state="COUNTER_OFFER_SENT",
            actor_type="LEADER",
            actor_id=leader.id,
            reason=body.message[:200],
            evidence={
                "counter_price_per_unit_inr": body.counter_price_per_unit_inr,
                "message": body.message,
            },
        )
        db.add(
            CommsLog(
                shg_id=order.shg_id,
                recipient_party_id=order.buyer_party_id,
                channel="whatsapp_smartphone",
                language="en",
                message_category="COUNTER_OFFER",
                fact_text=body.message,
                action_text="Reply with a revised unit price to continue price review.",
                request_text="Send your revised offer when ready.",
                is_replayable=True,
            )
        )
        db.commit()
        return {"order_id": order.id, "status": order.status, "approval_id": approval.id}
    except StateTransitionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


class BuyerRevisedOfferIn(BaseModel):
    offered_price_per_unit_inr: float
    note: str | None = None


@router.post("/orders/{order_id}/buyer-revised-offer", dependencies=[Depends(access.order_access)])
def record_buyer_revised_offer(order_id: str, body: BuyerRevisedOfferIn, db: Session = Depends(get_db)):
    """Receive a buyer's revised offer and loop the order back to CONFIRMED for leader price re-review."""
    from app.services.state_machine import get_transition_spec

    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if body.offered_price_per_unit_inr <= 0:
        raise HTTPException(status_code=400, detail="offered_price_per_unit_inr must be positive")
    try:
        get_transition_spec("order", order.status, "CONFIRMED")
    except StateTransitionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    order.offered_price_per_unit_inr = body.offered_price_per_unit_inr
    order.status = "CONFIRMED"
    offered_field = db.scalar(
        select(ExtractedField).where(
            ExtractedField.order_id == order.id,
            ExtractedField.field_name == "offered_price",
        )
    )
    if offered_field:
        offered_field.extracted_value = str(body.offered_price_per_unit_inr)
    compute_order_pricing(
        db,
        order_id=order.id,
        product_id=order.product_id,
        quantity=order.quantity,
        buyer_offer_per_unit_inr=order.offered_price_per_unit_inr,
        persist=True,
    )
    db.commit()
    return {
        "order_id": order.id,
        "status": order.status,
        "offered_price_per_unit_inr": order.offered_price_per_unit_inr,
    }


class SupplierQuoteIn(BaseModel):
    federation_id: str | None = None
    shg_id: str | None = None
    supplier_party_id: str
    material_id: str
    unit_price_inr: float
    min_order_qty: int = 1
    delivery_days: int = 5
    notes: str | None = None


@router.post("/supplier-quotes")
def add_supplier_quote(body: SupplierQuoteIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    from app.models.pricing import SupplierQuote

    supplier = db.get(Party, body.supplier_party_id)
    if not supplier or supplier.party_type != "supplier":
        raise HTTPException(404, "Supplier not found")
    if body.shg_id not in (None, leader.shg_id) or body.federation_id not in (None, leader.shg.federation_id):
        raise HTTPException(403, "Group access required")
    q = SupplierQuote(**body.model_dump(exclude={"shg_id"}), shg_id=leader.shg_id)
    db.add(q)
    db.commit()
    return {"supplier_quote_id": q.id}


@router.get("/supplier-quotes/compare")
def compare_quotes(material_id: str, required_quantity: float, federation_id: str | None = None, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    from app.services.pricing import compare_supplier_quotes

    return {
        "material_id": material_id,
        "required_quantity": required_quantity,
        "quotes": compare_supplier_quotes(
            db, material_id=material_id, required_quantity=required_quantity, federation_id=federation_id, shg_id=leader.shg_id
        ),
    }


@router.get("/shgs/{shg_id}/bank-summary", dependencies=[Depends(access.group_access)])
def preview_bank_summary(shg_id: str, months: int = 6, db: Session = Depends(get_db)):
    """§16: Preview group-level bank creditworthiness summary (no external share)."""
    from app.services.consent import generate_bank_creditworthiness_summary

    return generate_bank_creditworthiness_summary(db, shg_id=shg_id, months=months)


@router.post("/shgs/{shg_id}/bank-summary/share", dependencies=[Depends(access.group_access), Depends(access.consent_access)])
def share_bank_summary(shg_id: str, consent_event_id: str | None = None, months: int = 6, db: Session = Depends(get_db)):
    """§16: Share bank-ready summary externally (requires group-approved ConsentEvent)."""
    from app.services.consent import share_bank_summary_with_group_consent

    try:
        return share_bank_summary_with_group_consent(
            db, shg_id=shg_id, consent_event_id=consent_event_id, months=months
        )
    except ConsentRequiredError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


class PooledBuyIn(BaseModel):
    material_id: str
    shg_quantities: dict[str, float]


@router.post("/federations/{federation_id}/pooled-buy", dependencies=[Depends(access.federation_authority)])
def federation_pooled_buy(federation_id: str, body: PooledBuyIn, db: Session = Depends(get_db)):
    """§17a: Federation pooled material buying across SHGs (separate group ledgers preserved)."""
    from app.services.federation import create_pooled_material_buy

    res = create_pooled_material_buy(
        db, federation_id=federation_id, material_id=body.material_id, shg_quantities=body.shg_quantities
    )
    db.commit()
    return res


@router.post("/contests/{contest_id}/escalate-federation", dependencies=[Depends(access.contest_access)])
def escalate_contest(contest_id: str, db: Session = Depends(get_db)):
    from app.services.federation import escalate_contest_to_federation

    c = escalate_contest_to_federation(db, contest_id=contest_id)
    db.commit()
    return {"contest_id": c.id, "status": c.status}


class ResolveFederationContestIn(BaseModel):
    federation_reviewer_id: str
    upheld: bool
    resolution_notes: str


@router.post("/contests/{contest_id}/resolve-federation", dependencies=[Depends(access.contest_access), Depends(access.federation_authority)])
def resolve_contest_federation(contest_id: str, body: ResolveFederationContestIn, db: Session = Depends(get_db)):
    from app.services.federation import resolve_federation_contest

    c = resolve_federation_contest(
        db,
        contest_id=contest_id,
        federation_reviewer_id=body.federation_reviewer_id,
        upheld=body.upheld,
        resolution_notes=body.resolution_notes,
    )
    db.commit()
    return {"contest_id": c.id, "status": c.status}


class WorkloadPreferenceIn(BaseModel):
    workload_preference: str  # standard | more | less


@router.put("/members/{member_id}/workload-preference", dependencies=[Depends(access.member_access)])
def set_member_workload_preference(member_id: str, body: WorkloadPreferenceIn, db: Session = Depends(get_db)):
    if body.workload_preference not in ("standard", "more", "less"):
        raise HTTPException(status_code=400, detail="workload_preference must be standard, more, or less")
    m = db.get(Member, member_id)
    if not m:
        raise HTTPException(status_code=404, detail="Member not found")
    m.workload_preference = body.workload_preference
    db.commit()
    return {"member_id": m.id, "workload_preference": m.workload_preference}


class GroupBroadcastIn(BaseModel):
    fact_text: str
    action_text: str = "Group notice from your SHG leader."
    request_text: str = "Reply or call our helpline if you have questions."
    member_ids: list[str] | None = None
    defer_seconds: int = 0


@router.post("/shgs/{shg_id}/broadcast", dependencies=[Depends(access.group_access)])
def send_group_broadcast(shg_id: str, body: GroupBroadcastIn, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    """Queue and dispatch (or schedule) a multi-channel broadcast to SHG members."""
    from app.services.notifications import enqueue_comms_dispatch, queue_group_broadcast

    shg = db.get(SHG, shg_id)
    if not shg:
        raise HTTPException(status_code=404, detail="SHG not found")

    access.check_members(db, shg_id, body.member_ids)
    comms_ids = queue_group_broadcast(
        db,
        shg_id=shg_id,
        fact_text=body.fact_text,
        action_text=body.action_text,
        request_text=body.request_text,
        member_ids=body.member_ids,
    )
    db.commit()
    dispatch_info = enqueue_comms_dispatch(comms_ids, defer_seconds=max(0, body.defer_seconds), db=db)
    if dispatch_info.get("mode") == "inline_fallback":
        db.commit()
    return {
        "shg_id": shg_id,
        "queued": len(comms_ids),
        "defer_seconds": max(0, body.defer_seconds),
        "dispatch_mode": dispatch_info.get("mode"),
        "comms_ids": comms_ids,
    }


@router.get("/shgs/{shg_id}/comms", dependencies=[Depends(access.group_access)])
def list_shg_comms(shg_id: str, limit: int = 50, db: Session = Depends(get_db)):
    """List outbound CommsLog records (queued, scheduled, and dispatched) for the SHG."""
    from app.models.governance import CommsLog

    shg = db.get(SHG, shg_id)
    if not shg:
        raise HTTPException(status_code=404, detail="SHG not found")
    logs = db.scalars(
        select(CommsLog)
        .where(CommsLog.shg_id == shg_id)
        .order_by(CommsLog.created_at.desc())
        .limit(min(max(limit, 1), 200))
    ).all()
    member_names = {
        m.id: m.name for m in db.scalars(select(Member).where(Member.shg_id == shg_id)).all()
    }
    return {
        "comms": [
            {
                "id": log.id,
                "recipient_member_id": log.recipient_member_id,
                "recipient_name": member_names.get(log.recipient_member_id, "Group"),
                "channel": log.channel,
                "language": log.language,
                "message_category": log.message_category,
                "fact_text": log.fact_text,
                "action_text": log.action_text,
                "request_text": log.request_text,
                "delivery_status": log.delivery_status,
                "delivery_error": (log.rendered_payload or {}).get("delivery_error"),
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ]
    }


class RetryCommsIn(BaseModel):
    fallback_channel: str | None = None  # optional: basic_phone_voice | whatsapp_smartphone | janai_cafe


@router.post("/comms/{comms_id}/retry")
def retry_comms_delivery(comms_id: str, body: RetryCommsIn, db: Session = Depends(get_db)):
    """Retry a failed outbound CommsLog or fall back to another channel (e.g. Voice Call)."""
    from app.models.governance import CommsLog
    from app.services.notifications import enqueue_comms_dispatch

    log = db.get(CommsLog, comms_id)
    if not log:
        raise HTTPException(status_code=404, detail="CommsLog not found")
    if body.fallback_channel:
        if body.fallback_channel not in ("whatsapp_smartphone", "basic_phone_voice", "janai_cafe"):
            raise HTTPException(status_code=400, detail="Unsupported fallback_channel")
        log.channel = body.fallback_channel
        if log.message_category == "ALLOCATION_ASSIGNED":
            from app.services.conversations import project_outbound
            project_outbound(db, log)
    log.delivery_status = "QUEUED"
    if isinstance(log.rendered_payload, dict) and "delivery_error" in log.rendered_payload:
        cleaned = dict(log.rendered_payload)
        cleaned.pop("delivery_error", None)
        log.rendered_payload = cleaned
    db.commit()
    dispatch_info = enqueue_comms_dispatch([log.id], db=db)
    if dispatch_info.get("mode") == "inline_fallback":
        db.commit()
    db.refresh(log)
    return {
        "comms_id": log.id,
        "channel": log.channel,
        "delivery_status": log.delivery_status,
        "dispatch_mode": dispatch_info.get("mode"),
    }


class UpdateMemberContactIn(BaseModel):
    phone: str
    default_channel: str | None = None


@router.put("/members/{member_id}/contact")
def update_member_contact(member_id: str, body: UpdateMemberContactIn, db: Session = Depends(get_db)):
    """Update a member's phone number (re-hashing blind index) and optional default channel."""
    from app.security import blind_index

    m = db.get(Member, member_id)
    if not m:
        raise HTTPException(status_code=404, detail="Member not found")
    cleaned_phone = body.phone.strip()
    if not cleaned_phone:
        raise HTTPException(status_code=400, detail="Phone number is required")
    m.phone_enc = cleaned_phone
    m.phone_hash = blind_index(cleaned_phone)
    if body.default_channel:
        if body.default_channel not in ("whatsapp_smartphone", "basic_phone_voice", "janai_cafe"):
            raise HTTPException(status_code=400, detail="Unsupported default_channel")
        m.default_channel = body.default_channel
    db.commit()
    return {
        "member_id": m.id,
        "phone": m.phone_enc,
        "default_channel": m.default_channel,
    }


@router.get("/shgs/{shg_id}/agent-events")
def list_shg_agent_events(shg_id: str, limit: int = 25, db: Session = Depends(get_db)):
    """Return recent traced AgentEvent rows for Insights observability."""
    events = db.scalars(
        select(AgentEvent)
        .where(AgentEvent.shg_id == shg_id)
        .order_by(AgentEvent.created_at.desc())
        .limit(min(max(limit, 1), 100))
    ).all()
    return {
        "events": [
            {
                "id": e.id,
                "trace_id": e.trace_id,
                "step_name": e.step_name,
                "agent_name": e.agent_name,
                "confidence": e.confidence,
                "latency_ms": e.latency_ms,
                "status": e.status,
                "output_summary": e.output_summary,
                "created_at": e.created_at.isoformat(),
            }
            for e in events
        ]
    }
