import { useState } from "react";
import { apiFetch } from "../api";
import { localeTag, useI18n } from "../i18n";
import { dateLabel, type OrderDetail } from "../workspace";
import { Button } from "./ui/button";

type Blocker = NonNullable<OrderDetail["blockers"]>[number];

export function isActiveBlocker(blocker: Blocker) {
  return blocker.status === "OPEN" || blocker.status === "AWAITING_BUYER";
}

export function RecoveryActions({ blocker, refresh }: { blocker: Blocker; refresh: (message?: string) => void }) {
  const { lang, t, tData } = useI18n();
  const [target, setTarget] = useState("");
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const candidates = blocker.candidates ?? [];
  const candidate = candidates.find((c) => c.member_id === target);
  const limit = Math.min(blocker.remaining_units, candidate?.max_units ?? 0);
  const units = Number(quantity);
  const transfer = blocker.options.find((o) => o.option_type === "REASSIGN_UNITS" && !o.is_selected);
  const extension = blocker.options.find((o) => o.option_type === "EXTEND_DEADLINE" && !o.is_selected);
  const pending = blocker.status === "AWAITING_BUYER";

  async function approve(id: string, handoff: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/leader/blockers/${blocker.id}/approve-recovery`, {
        method: "POST",
        body: JSON.stringify({
          recovery_option_id: id,
          ...(handoff ? { target_member_id: target, units } : {}),
        }),
      });
      refresh(t(handoff ? "handoffApproved" : "extensionRequested"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("actionFailed"));
      setBusy(false);
    }
  }

  return (
    <fieldset disabled={busy} className="space-y-3 min-w-0 text-[var(--text-primary)]">
      {pending ? (
        <p role="status">{t("awaitingBuyer", { date: dateLabel(blocker.extension?.proposed_due_date ?? null, localeTag(lang)) })}</p>
      ) : (
        <>
          {transfer && (candidates.length ? (
            <div className="space-y-2">
              <label className="field">
                {t("transferTo")}
                <select value={target} onChange={(event) => {
                  const id = event.target.value;
                  const next = candidates.find((c) => c.member_id === id);
                  setTarget(id);
                  setQuantity(next ? String(Math.min(blocker.remaining_units, next.max_units)) : "");
                }}>
                  <option value="">{t("chooseReplacement")}</option>
                  {candidates.map((c) => (
                    <option key={c.member_id} value={c.member_id}>
                      {tData(c.name)} · {t("capacityUnits", { count: c.max_units })}
                    </option>
                  ))}
                </select>
              </label>
              {candidate && (
                <>
                  <label className="field">
                    {t("transferUnits")}
                    <input type="number" min={1} max={limit} value={quantity}
                      onChange={(event) => setQuantity(event.target.value)} />
                  </label>
                  {Number.isInteger(units) && units > 0 && units <= limit && (
                    <p>{t("stillBlocked", { count: blocker.remaining_units - units })}</p>
                  )}
                  <Button variant="approvalGate" disabled={!Number.isInteger(units) || units < 1 || units > limit}
                    onClick={() => approve(transfer.id, true)}>
                    {t("approveTransfer")}
                  </Button>
                </>
              )}
            </div>
          ) : <p>{t("noReplacement")}</p>)}
          {blocker.extension?.status === "DECLINED" && <p>{t("extensionDeclined")}</p>}
          {extension && (blocker.proposed_due_date ? (
            <Button variant="approvalGate" onClick={() => approve(extension.id, false)}>
              {t("requestExtension", { date: dateLabel(blocker.proposed_due_date, localeTag(lang)) })}
            </Button>
          ) : <p>{t("extensionUnavailable")}</p>)}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <Button type="button" onClick={() => refresh()}>{t("refreshRecovery")}</Button>
    </fieldset>
  );
}
