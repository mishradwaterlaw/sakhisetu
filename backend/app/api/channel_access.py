"""Credentials identify the receiving channel; member phone records identify the group."""
import secrets
from fastapi import Header, HTTPException
from sqlalchemy import select
from app.config import get_settings
from app.models.people import Member, SHG
from app.security import blind_index, canonical_member_phone


def gateway_scope(header, keys):
    scheme, _, token = (header or "").partition(" ")
    if scheme.lower() == "bearer" and token:
        for key, group in keys.items():
            if secrets.compare_digest(key.encode(), token.encode()):
                return group
    raise HTTPException(401, "Channel authentication required")


def whatsapp_scope(authorization: str | None = Header(default=None)):
    return gateway_scope(authorization, get_settings().whatsapp_gateway_keys)


def voice_scope(authorization: str | None = Header(default=None)):
    return gateway_scope(authorization, get_settings().voice_gateway_keys)


def registered_phone(db, raw):
    if not raw:
        return None, None
    raw = str(raw).strip()
    if raw.isdigit() and len(raw) > 10 and not raw.startswith("0"):
        raw = "+" + raw
    try:
        canonical = canonical_member_phone(raw)
    except ValueError:
        raise HTTPException(422, "Invalid sender phone") from None
    hashes = [blind_index(canonical)]
    if canonical.startswith("+91") and len(canonical) == 13:
        hashes.append(blind_index(canonical[3:]))
    member = db.scalar(select(Member).where(Member.phone_hash.in_(hashes)))
    return member, member.phone_enc if member else canonical


def receiving_group(db, scope, claimed, member):
    group_id = member.shg_id if member else scope
    if group_id == "*" or (claimed and claimed != group_id) or scope not in ("*", group_id):
        raise HTTPException(403, "Receiving group unavailable")
    group = db.get(SHG, group_id)
    if not group or not group.is_active or (member and not member.is_active):
        raise HTTPException(403, "Receiving group unavailable")
    return group_id
