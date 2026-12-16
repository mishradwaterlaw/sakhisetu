"""Self-service leader registration and password sessions."""
import hashlib
import os
import re
import secrets
import time
from typing import Literal

from cryptography.exceptions import InvalidKey
from cryptography.hazmat.primitives.kdf.argon2 import Argon2id
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.auth import DEMO_LEADER_ID, LeaderAccount, LeaderSession, LoginWindow
from app.models.people import Member, SHG
from app.security import blind_index, canonical_member_phone
from app.services.conversations import insert_for

COOKIE = "sakhi_session"
TTL = 24 * 3600
router = APIRouter(prefix="/api/auth", tags=["authentication"])


def hash_password(password: str) -> str:
    return Argon2id(salt=os.urandom(16), length=32, iterations=3, lanes=1,
                    memory_cost=65536).derive_phc_encoded(password.encode())


DUMMY_HASH = hash_password(secrets.token_urlsafe())


class EmailDetails(BaseModel):
    email: str = Field(max_length=254)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("email")
    @classmethod
    def valid_email(cls, value):
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter an email address")
        return value


class Credentials(EmailDetails):
    username: str = Field(max_length=80)
    password: str = Field(min_length=10, max_length=256, repr=False)

    @field_validator("username", mode="before")
    @classmethod
    def normalize(cls, value):
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("username")
    @classmethod
    def valid_username(cls, value):
        if not re.fullmatch(r"[a-z0-9_.-]{3,80}", value):
            raise ValueError("Use 3–80 letters, numbers, dots, hyphens or underscores")
        return value


class Register(Credentials):
    group_name: str = Field(min_length=1, max_length=200)
    village: str = Field(min_length=1, max_length=150)
    language: Literal["en", "kn", "hi"]
    name: str = Field(min_length=1, max_length=200)
    phone: str

    _phone = field_validator("phone")(canonical_member_phone)

    @field_validator("group_name", "village", "name", mode="before")
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value


class Login(BaseModel):
    identifier: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=256, repr=False)


def digest(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def browser_origin(request: Request) -> str:
    return (get_settings().web_origin or str(request.base_url)).rstrip("/")


def leader_login_enabled(leader: Member) -> bool:
    return leader.id != DEMO_LEADER_ID or get_settings().demo_enabled


def current_leader(request: Request, db: Session = Depends(get_db)) -> Member:
    token = request.cookies.get(COOKIE)
    result = db.execute(
        select(Member, LeaderSession.expires)
        .join(LeaderSession, LeaderSession.member_id == Member.id)
        .join(SHG, Member.shg_id == SHG.id)
        .where(LeaderSession.digest == digest(token or ""), LeaderSession.expires > int(time.time()),
               Member.is_active.is_(True), Member.role == "leader", SHG.is_active.is_(True))
    ).one_or_none()
    if result is None or not leader_login_enabled(result[0]):
        raise HTTPException(401, "Sign in to your group")
    leader, request.state.session_expires = result
    return leader


def identity(leader: Member, expires: int):
    return {"leader_id": leader.id, "shg_id": leader.shg_id, "name": leader.name,
            "language": leader.preferred_language, "expires": expires}


def start_session(request, response, db, leader):
    raw = secrets.token_urlsafe(32)
    now = int(time.time())
    previous = request.cookies.get(COOKIE, "")
    db.execute(delete(LeaderSession).where((LeaderSession.expires <= now) |
                                           (LeaderSession.digest == digest(previous))))
    db.add(LeaderSession(digest=digest(raw), member_id=leader.id, expires=now + TTL))
    db.commit()
    response.set_cookie(COOKIE, raw, max_age=TTL, httponly=True, samesite="lax",
                        secure=request.url.scheme == "https" or browser_origin(request).startswith("https://"), path="/api")
    return identity(leader, now + TTL)


def throttle(db, key, limit):
    now = int(time.time())
    db.execute(delete(LoginWindow).where(LoginWindow.expires <= now))
    stmt = insert_for(db, LoginWindow).values(key=digest(key), expires=now + 900, attempts=1)
    count = db.scalar(stmt.on_conflict_do_update(index_elements=["key"],
                      set_={"attempts": LoginWindow.attempts + 1}).returning(LoginWindow.attempts))
    db.commit()
    if count > limit:
        raise HTTPException(429, "Too many attempts. Try again later.")


@router.post("/register", status_code=201)
def register(body: Register, request: Request, response: Response, db: Session = Depends(get_db)):
    throttle(db, "signup:" + request.client.host, 20)
    if body.phone.startswith("+91") and db.scalar(select(Member.id).where(
            Member.phone_hash == blind_index(body.phone[3:]))):
        raise HTTPException(409, "Account details already registered")
    try:
        group = SHG(name=body.group_name, village=body.village, primary_language=body.language)
        db.add(group)
        db.flush()
        leader = Member(shg_id=group.id, role="leader", name=body.name, phone_enc=body.phone,
                        phone_hash=blind_index(body.phone), preferred_language=body.language)
        db.add(leader)
        db.flush()
        db.add(LeaderAccount(member_id=leader.id, username=body.username, email=body.email,
                             password_hash=hash_password(body.password)))
        db.flush()
        return start_session(request, response, db, leader)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Account details already registered") from None


@router.post("/login")
def login(body: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    identifier = body.identifier.strip().lower()
    throttle(db, "client:" + request.client.host, 100)
    throttle(db, "identifier:" + identifier, 15)
    field = LeaderAccount.email if "@" in identifier else LeaderAccount.username
    account = db.scalar(select(LeaderAccount).where(field == identifier).with_for_update())
    try:
        Argon2id.verify_phc_encoded(body.password.encode(), account.password_hash if account else DUMMY_HASH)
    except InvalidKey:
        raise HTTPException(401, "Invalid sign-in details") from None
    leader = db.get(Member, account.member_id) if account else None
    if not leader or not leader_login_enabled(leader) or not leader.is_active or leader.role != "leader" or not leader.shg.is_active:
        raise HTTPException(401, "Invalid sign-in details")
    return start_session(request, response, db, leader)


@router.get("/me")
def me(request: Request, leader: Member = Depends(current_leader)):
    return identity(leader, request.state.session_expires)


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    db.execute(delete(LeaderSession).where(LeaderSession.digest == digest(request.cookies.get(COOKIE, ""))))
    db.commit()
    response.delete_cookie(COOKIE, path="/api")
    return {"signed_out": True}


class PersonalDetails(EmailDetails):
    name: str = Field(min_length=1, max_length=200)
    phone: str
    language: Literal["en", "kn", "hi"]

    _phone = field_validator("phone")(canonical_member_phone)

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value):
        return value.strip() if isinstance(value, str) else value


@router.get("/profile")
def profile(leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    account = db.get(LeaderAccount, leader.id)
    return {"name": leader.name, "phone": leader.phone_enc, "language": leader.preferred_language,
            "email": account.email, "username": account.username, "group": leader.shg.name,
            "village": leader.shg.village, "registered": leader.created_at}


@router.put("/profile")
def update_profile(body: PersonalDetails, leader: Member = Depends(current_leader), db: Session = Depends(get_db)):
    account = db.get(LeaderAccount, leader.id)
    hashes = [blind_index(body.phone)]
    if body.phone.startswith("+91") and len(body.phone) == 13:
        hashes.append(blind_index(body.phone[3:]))
    if db.scalar(select(Member.id).where(Member.id != leader.id, Member.phone_hash.in_(hashes))):
        raise HTTPException(409, "Account details already registered")
    leader.name = body.name
    leader.phone_enc = body.phone
    leader.phone_hash = hashes[0]
    leader.preferred_language = body.language
    account.email = body.email
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Account details already registered") from None
    return profile(leader, db)
