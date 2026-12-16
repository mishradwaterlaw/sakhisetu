import { useState, type FormEvent } from "react";
import { apiFetch } from "../api";
import { stepLabelKeys, useI18n } from "../i18n";
import { humanize, type ReportableWork } from "../workspace";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";

const reasons = [
  "blockerEquipment", "blockerMaterials", "blockerPersonal",
  "blockerQuality", "blockerPower", "blockerOther",
] as const;

type Props = {
  name: string;
  assignments: ReportableWork[];
  onReported: (message: string) => void;
};

export function ReportBlockerModal({ name, assignments, onReported }: Props) {
  const { t, tData } = useI18n();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState("");
  const [quantity, setQuantity] = useState<string | null>(null);
  const [category, setCategory] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  if (!assignments.length) return null;

  const work = assignments.find((a) => a.id === selected);
  const reason = reasons.find((key) => category === key);
  const affected = Number(quantity ?? work?.remaining_units);
  const valid = !!work && Number.isInteger(affected) && affected > 0 && affected <= work.remaining_units
    && !!reason && (reason !== "blockerOther" || !!details.trim());
  function label(a: ReportableWork) {
    const key = stepLabelKeys[a.step_name];
    return [a.order_code, key ? t(key) : humanize(a.step_name), t("unitsRemaining", { count: a.remaining_units })].join(" · ");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !valid || !work || !reason) return;
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/leader/orders/${work.order_id}/blockers`, {
        method: "POST",
        body: JSON.stringify({
          assignment_id: work.id,
          reported_by_member_id: work.member_id,
          remaining_units: work.remaining_units,
          affected_units: affected,
          reason: [t(reason), details.trim()].filter(Boolean).join(" — "),
        }),
      });
      setOpen(false);
      onReported(t("blockerReported"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("failedSubmit"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (busy) return;
      if (next) {
        setSelected(assignments.length === 1 ? assignments[0].id : "");
        setCategory("");
        setQuantity(null);
        setDetails("");
        setError("");
      }
      setOpen(next);
    }}>
      <DialogTrigger asChild>
        <Button type="button" className="min-h-10 px-2 py-1 text-[var(--brand)]" aria-label={`${t("reportBlocker")} · ${tData(name)}`}>
          {t("reportBlocker")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t("reportBlocker")}</DialogTitle>
        <DialogDescription>{t("colMember")} · {tData(name)}</DialogDescription>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <label className="field">
            {t("blockerAssignment")}
            <select required disabled={busy || (assignments.length === 1 && !!work)} value={work?.id ?? ""}
              onChange={(event) => { setSelected(event.target.value); setQuantity(null); }}>
              <option value="" disabled>{t("chooseAssignment")}</option>
              {assignments.map((a) => <option key={a.id} value={a.id}>{label(a)}</option>)}
            </select>
          </label>
          {work && (
            <dl className="grid grid-cols-3 gap-2 rounded-lg bg-[var(--bg-surface-muted)] p-3 text-sm">
              <div><dt>{t("colAssigned")}</dt><dd className="font-bold">{work.assigned_units}</dd></div>
              <div><dt>{t("blockerCompleted")}</dt><dd className="font-bold">{work.assigned_units - work.remaining_units}</dd></div>
              <div>
                <dt>{t("blockerAffected")}</dt>
                <dd><input aria-label={t("blockerAffected")} type="number" min={1} max={work.remaining_units}
                  required disabled={busy} value={quantity ?? work.remaining_units}
                  onChange={(event) => setQuantity(event.target.value)}
                  className="w-full rounded border border-[var(--border-neutral)] bg-white p-1 font-bold" /></dd>
              </div>
            </dl>
          )}
          <label className="field">
            {t("blockerReason")}
            <select required value={category} disabled={busy} onChange={(event) => setCategory(event.target.value)}>
              <option value="" disabled>{t("chooseReason")}</option>
              {reasons.map((key) => <option key={key} value={key}>{t(key)}</option>)}
            </select>
          </label>
          <label className="field">
            {t("blockerDetails")}{category === "blockerOther" && " *"}
            <textarea rows={3} maxLength={500} disabled={busy} required={category === "blockerOther"}
              className="rounded-lg border border-[var(--border-neutral)] p-2 text-sm font-normal"
              value={details} onChange={(event) => setDetails(event.target.value)} />
          </label>
          {error && <p role="alert" className="text-sm text-[var(--status-danger)]">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" disabled={busy} onClick={() => setOpen(false)}>{t("cancel")}</Button>
            <Button type="submit" variant="primary" disabled={!valid || busy}>{busy ? t("submitting") : t("reportBlocker")}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
