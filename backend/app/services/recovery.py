"""Recovery proposals, assignment handoffs and buyer-controlled delivery changes."""

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.governance import Approval
from app.models.intake import Order
from app.models.people import Member
from app.models.planning import Blocker, DeadlineExtension, RecoveryOption, Task, TaskAssignment
from app.services.blockers import ACTIVE_BLOCKERS, PRODUCTION_STATES, outstanding_work, remaining
from app.services.notifications import enqueue_comms_dispatch, queue_blocker_recovery_notifications
from app.services.state_machine import record_approval_and_transition

INDIA = timezone(timedelta(hours=5, minutes=30))


class RecoveryConflict(ValueError):
    pass


def _day(due, today):
    if not due:
        return today
    return (due if due.tzinfo else due.replace(tzinfo=timezone.utc)).astimezone(INDIA).date()


def candidates(db: Session, order: Order, task: Task, source_id: str, *, lock=False):
    """Reserve existing commitments by deadline, including those on other orders."""
    today = datetime.now(INDIA).date()
    due = _day(order.due_date, today)
    if due < today or task.minutes_per_unit <= 0 or order.status not in PRODUCTION_STATES:
        return []

    query = select(Member).where(Member.shg_id == order.shg_id, Member.is_active.is_(True)).order_by(Member.id)
    if lock:
        # Serialize competing handoffs before reading outstanding work.
        query = query.with_for_update().execution_options(populate_existing=True)
    members = db.scalars(query).all()
    blocked = set(db.scalars(select(Blocker.reported_by_member_id).join(Order).where(
        Order.shg_id == order.shg_id, Blocker.status.in_(ACTIVE_BLOCKERS),
    )))
    loads = defaultdict(lambda: defaultdict(Decimal))
    for work, _, _, deadline, minutes in db.execute(
        outstanding_work(order.shg_id).add_columns(Order.due_date, Task.minutes_per_unit)
    ):
        loads[work.member_id][max(today, _day(deadline, today))] += remaining(work) * Decimal(str(minutes))

    result = []
    per_unit = Decimal(str(task.minutes_per_unit))
    for m in members:
        if (m.id == source_id or m.id in blocked or task.required_skill not in (m.skills or [])
                or not set(task.required_tools or []).issubset(m.tools or [])
                or m.available_minutes_per_day < per_unit):
            continue
        # Extra work due on D must fit at D and at every later commitment.
        # A pre-existing shortfall before D disqualifies this member too.
        booked = Decimal(0)
        free = Decimal("Infinity")
        for day in sorted(set(loads[m.id]) | {due}):
            booked += loads[m.id][day]
            slack = m.available_minutes_per_day * ((day - today).days + 1) - booked
            if slack < 0 or day >= due:
                free = min(free, slack)
        limit = int(free // per_unit)
        if limit > 0:
            result.append(dict(member_id=m.id, name=m.name, max_units=limit, free_minutes=float(free)))
    return sorted(result, key=lambda r: (-r["max_units"], r["name"], r["member_id"]))


def extension_summary(request):
    if not request:
        return None
    return dict(id=request.id, status=request.status, current_due_date=request.current_due_date,
                proposed_due_date=request.proposed_due_date)


def latest_extension(db, order_id, *, buyer_id=None, blocker_id=None):
    query = select(DeadlineExtension).where(DeadlineExtension.order_id == order_id)
    if buyer_id:
        query = query.where(DeadlineExtension.buyer_party_id == buyer_id)
    if blocker_id:
        query = query.where(DeadlineExtension.blocker_id == blocker_id)
    return db.scalar(query.order_by(DeadlineExtension.created_at.desc()).limit(1))


def recovery_details(db, order, blocker):
    if blocker.status not in ACTIVE_BLOCKERS:
        return {}
    work = db.get(TaskAssignment, blocker.assignment_id) if blocker.assignment_id else None
    task = db.get(Task, work.task_id) if work else None
    last = latest_extension(db, order.id, blocker_id=blocker.id)
    pending = db.scalar(select(DeadlineExtension.id).where(
        DeadlineExtension.order_id == order.id, DeadlineExtension.status == "PENDING",
    ))
    return {
        "extension": extension_summary(last),
        "proposed_due_date": order.due_date + timedelta(hours=48)
        if order.buyer_party_id and order.due_date and not pending else None,
        "candidates": candidates(db, order, task, work.member_id)
        if task and task.order_id == order.id and blocker.status == "OPEN" else [],
    }


def _handoff(db, order, blocker, work, option, target_id, units):
    task = db.get(Task, work.task_id)
    if not 0 < units <= min(blocker.remaining_units, remaining(work)):
        raise RecoveryConflict("Choose a quantity within the outstanding blocked units.")
    choices = candidates(db, order, task, work.member_id, lock=True)
    target = next((c for c in choices if (target_id is None or c["member_id"] == target_id)
                   and c["max_units"] >= units), None)
    if not target:
        raise RecoveryConflict("No eligible replacement has enough capacity for this quantity.")

    def append_assignment(member_id, count, retained=False):
        assignment = TaskAssignment(
            order_id=order.id, task_id=task.id, member_id=member_id, assigned_units=count,
            completed_units=work.completed_units if retained else 0,
            passed_units=work.passed_units if retained else 0,
            estimated_minutes=round(count * task.minutes_per_unit, 2),
            solver_explanation="Retained after handoff" if retained else "Leader-approved recovery handoff",
            solver_metadata={"blocker_id": blocker.id, "replaced_assignment_id": work.id,
                             "recovery_option_id": option.id, "retained": retained},
            status=work.status if retained else "APPROVED",
        )
        db.add(assignment)
        db.flush()
        return assignment

    replacement = append_assignment(target["member_id"], units)
    if work.assigned_units > units:
        retained = append_assignment(work.member_id, work.assigned_units - units, retained=True)
        work.solver_metadata = {**work.solver_metadata, "retained_assignment_id": retained.id}
        if units < blocker.remaining_units:
            blocker.assignment_id = retained.id
    work.status = "REASSIGNED"
    option.is_selected = True
    blocker.remaining_units -= units
    if blocker.remaining_units:
        # Issue a new option so retrying the previous approval cannot transfer twice.
        db.add(RecoveryOption(
            blocker_id=blocker.id, option_type="REASSIGN_UNITS",
            summary=f"Reassign {blocker.remaining_units} remaining units to another member",
            proposed_payload={"remaining_units": blocker.remaining_units, "from_member_id": work.member_id},
        ))
    return replacement


def approve_option(db, order, blocker, option, leader_id, body):
    if blocker.status != "OPEN" or option.is_selected:
        raise RecoveryConflict("This recovery option is no longer available.")
    work = db.scalar(outstanding_work(order.shg_id).where(
        TaskAssignment.order_id == order.id, TaskAssignment.id == blocker.assignment_id,
        TaskAssignment.member_id == blocker.reported_by_member_id,
    ).with_for_update(of=TaskAssignment).execution_options(populate_existing=True))
    if not work or blocker.remaining_units > remaining(work):
        raise RecoveryConflict("The assignment changed. Refresh the order.")
    evidence = {"option_id": option.id, "assignment_id": work.id}
    created = []
    if option.option_type == "REASSIGN_UNITS":
        units = body.units if body.units is not None else blocker.remaining_units
        replacement = _handoff(db, order, blocker, work, option, body.target_member_id, units)
        created.append(replacement.id)
        evidence.update(target_member_id=replacement.member_id, units=units, replacement_id=replacement.id)
        state = "OPEN" if blocker.remaining_units else "RECOVERY_APPROVED"
    elif option.option_type == "EXTEND_DEADLINE":
        if body.units is not None or body.target_member_id is not None:
            raise RecoveryConflict("An extension cannot include a transfer.")
        if not order.due_date or not order.buyer_party_id:
            raise RecoveryConflict("A buyer and a delivery date are required.")
        if db.scalar(select(DeadlineExtension.id).where(
            DeadlineExtension.order_id == order.id, DeadlineExtension.status == "PENDING",
        )):
            raise RecoveryConflict("The buyer already has a pending request for this order.")
        request = DeadlineExtension(
            order_id=order.id, buyer_party_id=order.buyer_party_id, blocker_id=blocker.id,
            option_id=option.id, current_due_date=order.due_date,
            proposed_due_date=order.due_date + timedelta(hours=48),
        )
        db.add(request)
        db.flush()
        evidence.update(request_id=request.id, proposed_due_date=request.proposed_due_date.isoformat())
        state = "AWAITING_BUYER"
    else:
        raise RecoveryConflict("Unsupported recovery option.")
    approval = record_approval_and_transition(
        db, shg_id=order.shg_id, entity_obj=blocker, entity_type="blocker", entity_id=blocker.id,
        current_state="OPEN", target_state=state, actor_type="LEADER", actor_id=leader_id,
        reason=body.reason or option.option_type, evidence=evidence,
    )
    return approval, created


def decide_extension(db, order, request, actor_id, decision):
    blocker = db.get(Blocker, request.blocker_id, with_for_update=True, populate_existing=True)
    if (request.status != "PENDING" or blocker.status != "AWAITING_BUYER"
            or blocker.order_id != order.id or order.status not in PRODUCTION_STATES):
        raise RecoveryConflict("This request is no longer awaiting a decision.")
    evidence = {"request_id": request.id, "current_due_date": request.current_due_date.isoformat(),
                "proposed_due_date": request.proposed_due_date.isoformat()}
    if decision == "APPROVE":
        if order.due_date != request.current_due_date:
            raise RecoveryConflict("The order deadline changed. This request is out of date.")
        record_approval_and_transition(
            db, shg_id=order.shg_id, entity_obj=blocker, entity_type="blocker", entity_id=blocker.id,
            current_state=blocker.status, target_state="RECOVERY_APPROVED",
            actor_type="BUYER", actor_id=actor_id, evidence=evidence,
        )
        order.due_date = request.proposed_due_date
        request.status = "APPROVED"
        db.get(RecoveryOption, request.option_id).is_selected = True
    else:
        db.add(Approval(shg_id=order.shg_id, entity_type="blocker", entity_id=blocker.id,
                        transition_name="AWAITING_BUYER->OPEN", actor_type="BUYER",
                        actor_id=actor_id, decision="REJECTED", evidence=evidence))
        request.status = "DECLINED"
        blocker.status = "OPEN"
    db.flush()
    return blocker


def commit_recovery(db, blocker, created):
    ids = queue_blocker_recovery_notifications(
        db, blocker_id=blocker.id, created_assignment_ids=created,
    ) if created or blocker.status == "RECOVERY_APPROVED" else []
    db.commit()
    if ids and enqueue_comms_dispatch(ids, db=db).get("mode") == "inline_fallback":
        db.commit()
    return len(ids)
