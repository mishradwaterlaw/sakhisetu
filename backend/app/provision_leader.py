"""Provision or reset an existing leader: python -m app.provision_leader MEMBER_ID USERNAME EMAIL"""
import argparse
from getpass import getpass
from pydantic import ValidationError
from sqlalchemy import delete
from sqlalchemy.exc import IntegrityError
from app.api.auth import Credentials, hash_password
from app.database import SessionLocal
from app.models.auth import LeaderAccount, LeaderSession
from app.models.people import Member


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("member_id", "username", "email"):
        parser.add_argument(field)
    args = parser.parse_args()
    password = getpass("New password: ")
    if password != getpass("Repeat password: "):
        parser.exit(1, "Passwords differ\n")
    try:
        credentials = Credentials(username=args.username, email=args.email, password=password)
    except ValidationError as exc:
        parser.exit(1, "\n".join(error["msg"] for error in exc.errors()) + "\n")
    with SessionLocal.begin() as db:
        leader = db.get(Member, args.member_id, with_for_update=True)
        if not leader or leader.role != "leader" or not leader.is_active or not leader.shg.is_active:
            parser.exit(1, "Active leader not found\n")
        db.merge(LeaderAccount(member_id=leader.id, username=credentials.username, email=credentials.email,
                               password_hash=hash_password(credentials.password)))
        db.execute(delete(LeaderSession).where(LeaderSession.member_id == leader.id))
        try:
            db.flush()
        except IntegrityError:
            parser.exit(1, "Username or email already registered\n")


if __name__ == "__main__":
    main()
