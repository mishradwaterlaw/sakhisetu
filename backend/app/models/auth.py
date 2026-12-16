"""Leader credentials, revocable sessions, and group contacts."""
from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


# Identify the shared demo login independently of editable profile fields.
DEMO_LEADER_ID = "b9665487-5cfb-41b3-9893-dca827f5b9d5"


class LeaderAccount(Base):
    __tablename__ = "leader_accounts"
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id", ondelete="CASCADE"), primary_key=True)
    username: Mapped[str] = mapped_column(String(80), unique=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(256))


class LeaderSession(Base):
    __tablename__ = "leader_sessions"
    digest: Mapped[str] = mapped_column(String(64), primary_key=True)
    member_id: Mapped[str] = mapped_column(ForeignKey("leader_accounts.member_id", ondelete="CASCADE"), index=True)
    expires: Mapped[int] = mapped_column(index=True)


class LoginWindow(Base):
    __tablename__ = "login_windows"
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    expires: Mapped[int]
    attempts: Mapped[int]


class GroupBuyer(Base):
    __tablename__ = "group_buyers"
    shg_id: Mapped[str] = mapped_column(ForeignKey("shgs.id", ondelete="CASCADE"), primary_key=True)
    party_id: Mapped[str] = mapped_column(ForeignKey("parties.id", ondelete="CASCADE"), primary_key=True)
