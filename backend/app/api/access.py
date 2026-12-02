"""Group ownership checks shared by the leader routes."""
from fastapi import Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.api.auth import current_leader
from app.database import get_db
from app.models.governance import ConsentEvent
from app.models.intake import InboundMessage, Order
from app.models.money import PayoutBatch
from app.models.people import Member
from app.models.planning import Blocker
from app.models.quality import Contest, ReviewRotation


def owned(db, model, identifier, shg_id):
    record = db.get(model, identifier)
    if record is None or record.shg_id != shg_id:
        raise HTTPException(404, "Record not found")
    return record


def group_access(shg_id: str, leader: Member = Depends(current_leader)):
    if shg_id != leader.shg_id:
        raise HTTPException(403, "Group leader access required")
    return leader


def order_access(order_id: str, leader=Depends(current_leader), db=Depends(get_db)):
    return owned(db, Order, order_id, leader.shg_id)


def payout_access(batch_id: str, leader=Depends(current_leader), db=Depends(get_db)):
    return owned(db, PayoutBatch, batch_id, leader.shg_id)


def rotation_access(rotation_id: str, leader=Depends(current_leader), db=Depends(get_db)):
    return owned(db, ReviewRotation, rotation_id, leader.shg_id)


def contest_access(contest_id: str, leader=Depends(current_leader), db=Depends(get_db)):
    return owned(db, Contest, contest_id, leader.shg_id)


def member_access(member_id: str, leader=Depends(current_leader), db=Depends(get_db)):
    return owned(db, Member, member_id, leader.shg_id)


def message_access(message_id: str, leader=Depends(current_leader), db=Depends(get_db)):
    return owned(db, InboundMessage, message_id, leader.shg_id)


def blocker_access(blocker_id: str, leader=Depends(current_leader), db=Depends(get_db)):
    blocker = db.get(Blocker, blocker_id)
    if not blocker:
        raise HTTPException(404, "Blocker not found")
    owned(db, Order, blocker.order_id, leader.shg_id)


def consent_access(consent_event_id: str | None = None, leader=Depends(current_leader), db=Depends(get_db)):
    if consent_event_id:
        owned(db, ConsentEvent, consent_event_id, leader.shg_id)


def federation_authority():
    raise HTTPException(403, "Federation authority required")


def check_members(db: Session, shg_id: str, ids):
    requested = set(ids or [])
    if requested and requested != set(db.scalars(select(Member.id).where(
            Member.id.in_(requested), Member.shg_id == shg_id, Member.is_active.is_(True)))):
        raise HTTPException(404, "Member not found")


def check_order_child(db, model, identifier, order_id):
    if identifier:
        row = db.get(model, identifier)
        if row is None or row.order_id != order_id:
            raise HTTPException(404, "Order record not found")


def check_media(db, ids, order):
    for identifier in ids:
        if identifier not in (order.reference_media_ids or []) and not db.scalar(select(InboundMessage.id).where(
                InboundMessage.shg_id == order.shg_id, InboundMessage.media_id == identifier)):
            raise HTTPException(404, "Media not found")
