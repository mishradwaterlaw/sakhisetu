"""Mandatory ConsentEvent gate for external data & bank-ready payout file release (§8)."""

import csv
import io
import uuid
from datetime import datetime, timedelta, timezone
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.governance import ConsentEvent
from app.models.money import PayoutBatch
from app.models.people import Member


class ConsentRequiredError(PermissionError):
    """Raised when attempting to export or share group/member data without a persisted ConsentEvent."""


def _contributing_member_ids_for_shg(db: Session, shg_id: str, months: int = 6) -> list[str]:
    """Return distinct member IDs whose contribution/payout data feeds the SHG's bank summary."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=30 * months)
    batches = db.scalars(
        select(PayoutBatch).where(PayoutBatch.shg_id == shg_id, PayoutBatch.created_at >= cutoff)
    ).all()
    seen: list[str] = []
    for b in batches:
        for item in b.breakdown_snapshot or []:
            mid = item.get("member_id")
            if mid and mid not in seen:
                seen.append(mid)
    if not seen:
        members = db.scalars(
            select(Member).where(Member.shg_id == shg_id, Member.is_active.is_(True))
        ).all()
        seen = [m.id for m in members]
    return seen


def grant_consent(
    db: Session,
    *,
    shg_id: str,
    granted_by_member_id: str,
    recipient_type: str,  # BANK | BUYER | FEDERATION
    recipient_id: str | None,
    purpose: str,
    scope: dict,
    member_ids: list[str] | None = None,
) -> ConsentEvent:
    """Record individual ConsentEvent row(s).

    When `member_ids` is provided, or when `scope.get("group_committee_approved")` is True
    for BANK/FEDERATION sharing, writes one ConsentEvent row per contributing member
    (never a single blanket row for the whole group).
    """
    target_member_ids: list[str]
    if member_ids is not None:
        target_member_ids = list(dict.fromkeys(member_ids))
    elif scope.get("group_committee_approved") and recipient_type in ("BANK", "FEDERATION"):
        target_member_ids = _contributing_member_ids_for_shg(db, shg_id)
    else:
        target_member_ids = [granted_by_member_id]

    if not target_member_ids:
        target_member_ids = [granted_by_member_id]

    consent_group_id = scope.get("consent_group_id") or f"cg_{uuid.uuid4().hex[:12]}"
    created: list[ConsentEvent] = []
    for mid in target_member_ids:
        row_scope = {**scope, "consent_group_id": consent_group_id, "member_id": mid}
        ev = ConsentEvent(
            shg_id=shg_id,
            granted_by_member_id=mid,
            recipient_type=recipient_type,
            recipient_id=recipient_id,
            purpose=purpose,
            scope=row_scope,
            consented=True,
        )
        db.add(ev)
        created.append(ev)
    db.flush()
    return created[0]


def export_bank_payout_csv(
    db: Session,
    *,
    batch_id: str,
    consent_event_id: str | None,
) -> str:
    """Export bank-ready CSV ONLY if a valid ConsentEvent exists for this SHG and batch."""
    batch = db.get(PayoutBatch, batch_id)
    if not batch:
        raise ValueError("Payout batch not found")

    if not consent_event_id:
        raise ConsentRequiredError("Cannot release bank-ready file without a ConsentEvent (§8)")

    consent = db.scalar(
        select(ConsentEvent).where(
            ConsentEvent.id == consent_event_id,
            ConsentEvent.shg_id == batch.shg_id,
            ConsentEvent.recipient_type == "BANK",
            ConsentEvent.consented.is_(True),
        )
    )
    if not consent:
        raise ConsentRequiredError("Valid BANK ConsentEvent not found for this SHG (§8)")

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["member_name", "bank_account", "ifsc", "amount_inr", "payout_batch_id"])
    for item in batch.breakdown_snapshot or []:
        m = db.get(Member, item["member_id"])
        if not m or m.shg_id != batch.shg_id:
            continue
        writer.writerow(
            [
                m.name,
                m.bank_account_enc or "NOT_ON_FILE",
                m.ifsc_enc or "NOT_ON_FILE",
                f"{item['amount_inr']:.2f}",
                batch.id,
            ]
        )
    return buf.getvalue()


def generate_bank_creditworthiness_summary(
    db: Session,
    *,
    shg_id: str,
    months: int = 6,
) -> dict:
    """Generate group-level creditworthiness summary (§16).
    Never contains individual member names, defect rates, or individual payout amounts.
    """
    from datetime import datetime, timedelta, timezone
    from app.models.intake import Order
    from app.models.people import SHG
    from app.models.quality import QCCheck

    shg = db.get(SHG, shg_id)
    if not shg:
        raise ValueError("SHG not found")

    cutoff = datetime.now(timezone.utc) - timedelta(days=30 * months)
    orders = db.scalars(
        select(Order).where(Order.shg_id == shg_id, Order.created_at >= cutoff)
    ).all()
    completed_orders = [o for o in orders if o.status in ("QC_CLEARED", "DISBURSED")]
    batches = db.scalars(
        select(PayoutBatch).where(PayoutBatch.shg_id == shg_id, PayoutBatch.created_at >= cutoff)
    ).all()
    disbursed_batches = [b for b in batches if b.status == "DISBURSED"]

    qc_rows = db.scalars(
        select(QCCheck).join(Order, Order.id == QCCheck.order_id).where(Order.shg_id == shg_id)
    ).all()
    passed_units = sum(q.units_checked for q in qc_rows if q.outcome == "PASS")
    total_qc_units = sum(q.units_checked for q in qc_rows)
    group_quality_score_pct = round((passed_units / total_qc_units) * 100.0, 1) if total_qc_units > 0 else 100.0

    consented_rows = db.scalars(
        select(ConsentEvent).where(
            ConsentEvent.shg_id == shg_id,
            ConsentEvent.recipient_type.in_(["BANK", "FEDERATION"]),
            ConsentEvent.consented.is_(True),
        )
    ).all()
    required_members = _contributing_member_ids_for_shg(db, shg_id, months=months)
    consented_ids = {
        c.granted_by_member_id
        for c in consented_rows
        if c.scope.get("group_committee_approved") is True and c.granted_by_member_id in required_members
    }

    return {
        "shg_id": shg.id,
        "shg_name": shg.name,
        "village": shg.village,
        "period_months": months,
        "total_orders": len(orders),
        "completed_orders": len(completed_orders),
        "group_quality_score_pct": group_quality_score_pct,
        "total_payout_batches": len(batches),
        "disbursed_payout_batches": len(disbursed_batches),
        "total_group_disbursed_inr": round(sum(b.total_amount_inr for b in disbursed_batches), 2),
        "required_member_count": len(required_members),
        "consented_member_count": len(consented_ids),
        "privacy_guarantee": "Group-level aggregates only; zero individual member identities or payouts included.",
    }


def share_bank_summary_with_group_consent(
    db: Session,
    *,
    shg_id: str,
    consent_event_id: str | None,
    months: int = 6,
) -> dict:
    """External sharing of bank-ready file requires per-member ConsentEvents for all contributing members (§16)."""
    if not consent_event_id:
        raise ConsentRequiredError("External bank sharing requires per-member ConsentEvents (§16)")

    consent = db.scalar(
        select(ConsentEvent).where(
            ConsentEvent.id == consent_event_id,
            ConsentEvent.shg_id == shg_id,
            ConsentEvent.recipient_type.in_(["BANK", "FEDERATION"]),
            ConsentEvent.consented.is_(True),
        )
    )
    if not consent or not consent.scope.get("group_committee_approved"):
        raise ConsentRequiredError(
            "ConsentEvent must carry group_committee_approved=True (leader cannot consent unilaterally)"
        )

    required_members = _contributing_member_ids_for_shg(db, shg_id, months=months)
    all_consents = db.scalars(
        select(ConsentEvent).where(
            ConsentEvent.shg_id == shg_id,
            ConsentEvent.recipient_type == consent.recipient_type,
            ConsentEvent.consented.is_(True),
        )
    ).all()
    consented_member_ids = {
        c.granted_by_member_id
        for c in all_consents
        if c.scope.get("group_committee_approved") is True
    }
    missing = [mid for mid in required_members if mid not in consented_member_ids]
    if missing:
        raise ConsentRequiredError(
            f"Missing individual ConsentEvent for {len(missing)} contributing member(s) before sharing bank file"
        )

    summary = generate_bank_creditworthiness_summary(db, shg_id=shg_id, months=months)
    summary["consent_event_id"] = consent.id
    summary["consented_member_count"] = len(required_members)
    summary["shared_with"] = consent.recipient_type
    return summary
