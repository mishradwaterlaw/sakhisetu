"""FastAPI authentication & RBAC dependencies."""

from dataclasses import dataclass
from sqlalchemy.orm import Session
from app.config import get_settings
from app.database import get_db
from app.models.people import Member
from fastapi import Depends, Header, HTTPException, status

from app.security import decode_access_token


@dataclass
class ActorContext:
    actor_id: str
    role: str  # LEADER | MEMBER | BUYER | CAFE_OPERATOR
    shg_id: str | None = None
    party_id: str | None = None


def get_optional_actor(authorization: str | None = Header(default=None)) -> ActorContext | None:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    if get_settings().sakhi_jwt_secret in {"", "dev-secret-change-in-production", "change-me-in-production-use-64-char-random-string"}:
        raise HTTPException(401, "Token authentication is not configured")
    token = authorization.removeprefix("Bearer ").strip()
    try:
        payload = decode_access_token(token)
        return ActorContext(
            actor_id=payload["sub"],
            role=payload["role"],
            shg_id=payload.get("shg_id"),
            party_id=payload.get("party_id"),
        )
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token") from exc


def require_buyer_actor(actor: ActorContext | None = Depends(get_optional_actor),
                        x_buyer_party_id: str | None = Header(default=None), db: Session = Depends(get_db)):
    if actor and actor.role == "BUYER" and actor.party_id:
        return actor
    if get_settings().demo_enabled and x_buyer_party_id:
        from app.seed import demo_order
        sample = demo_order(db)
        if sample and sample.buyer_party_id == x_buyer_party_id:
            return ActorContext(x_buyer_party_id, "BUYER", sample.shg_id, x_buyer_party_id)
    raise HTTPException(403 if actor else 401, "Buyer authentication required")


def require_member_self(member_id: str, actor: ActorContext | None = Depends(get_optional_actor),
                        db: Session = Depends(get_db)):
    if not actor:
        raise HTTPException(401, "Member authentication required")
    member = db.get(Member, member_id)
    if (actor.role != "MEMBER" or actor.actor_id != member_id or not member or not member.is_active or member.role != "member"
            or member.shg_id != actor.shg_id or not member.shg.is_active):
        raise HTTPException(403, "Member access required")
    return member_id
