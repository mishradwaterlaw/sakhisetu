"""Outstanding production work and blocker creation for leader and member reports."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.intake import Order
from app.models.people import Member
from app.models.planning import Blocker, RecoveryOption, Task, TaskAssignment


ACTIVE_BLOCKERS = ("OPEN", "AWAITING_BUYER")
PRODUCTION_STATES = ("ALLOCATION_APPROVED", "IN_PRODUCTION", "QC_PENDING")


def outstanding_work(shg_id: str):
    return (
        select(TaskAssignment, Order.order_code, Task.step_name)
        .join(Order, Order.id == TaskAssignment.order_id)
        .join(Task, (Task.id == TaskAssignment.task_id) & (Task.order_id == Order.id))
        .join(Member, Member.id == TaskAssignment.member_id)
        .where(
            Order.shg_id == shg_id,
            Order.status.in_(PRODUCTION_STATES),
            Member.shg_id == shg_id, Member.is_active.is_(True),
            TaskAssignment.status.in_(("APPROVED", "IN_PROGRESS")),
            TaskAssignment.assigned_units > TaskAssignment.completed_units,
            TaskAssignment.assigned_units > TaskAssignment.passed_units,
        )
        .order_by(Order.order_code, Task.step_name, TaskAssignment.id)
    )


def remaining(work: TaskAssignment) -> int:
    return work.assigned_units - max(work.completed_units, work.passed_units)


def reportable_work(db: Session, shg_id: str, *, order_id: str | None = None):
    query = outstanding_work(shg_id).where(~select(Blocker.id).where(
        Blocker.assignment_id == TaskAssignment.id, Blocker.status.in_(ACTIVE_BLOCKERS),
    ).exists())
    if order_id:
        query = query.where(TaskAssignment.order_id == order_id)
    return [
        dict(id=a.id, member_id=a.member_id, order_id=a.order_id, order_code=code,
             step_name=step, assigned_units=a.assigned_units, remaining_units=remaining(a))
        for a, code, step in db.execute(query)
    ]


def create_blocker(db: Session, work: TaskAssignment, reason: str, *,
                   affected_units: int | None = None, leader_id: str | None = None, message_id: str | None = None) -> Blocker | None:
    # Both entry points lock the assignment before this separate duplicate check.
    if db.scalar(select(Blocker.id).where(Blocker.assignment_id == work.id, Blocker.status.in_(ACTIVE_BLOCKERS))):
        return None

    units = affected_units if affected_units is not None else remaining(work)
    blocker = Blocker(
        order_id=work.order_id, assignment_id=work.id, reported_by_member_id=work.member_id,
        submitted_by_leader_id=leader_id, source_message_id=message_id,
        reason=reason, remaining_units=units, status="OPEN",
        recovery_options=[
            RecoveryOption(option_type="REASSIGN_UNITS",
                           summary=f"Reassign {units} remaining units to another member",
                           proposed_payload={"remaining_units": units, "from_member_id": work.member_id}),
            RecoveryOption(option_type="EXTEND_DEADLINE",
                           summary="Request 48-hour deadline extension from buyer",
                           proposed_payload={"extension_hours": 48}),
        ],
    )
    db.add(blocker)
    db.flush()
    return blocker
