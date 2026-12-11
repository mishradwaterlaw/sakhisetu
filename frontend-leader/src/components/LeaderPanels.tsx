import { useEffect, useState } from "react";
import { AlertTriangle, Camera, CheckCircle2, ClipboardList, Copy, Scale, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api";
import { liveStatusKeys, stepLabelKeys, useI18n } from "../i18n";
import { humanize, type OrderDetail } from "../workspace";
import { Button } from "./ui/button";
import { Card, CardHeader, CardTitle } from "./ui/card";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { Input } from "./ui/tabs-toast";

export function ImpactMetricWidget({
  underpricingCaughtInr,
  recoveryActionsResolved,
  loading,
}: {
  underpricingCaughtInr: number;
  recoveryActionsResolved: number;
  loading?: boolean;
}) {
  const { t, tData } = useI18n();
  if (loading) {
    return (
      <Card aria-busy="true">
        <div className="type-scale-sm text-[var(--text-secondary)]">{t("loadingImpactMetrics")}</div>
      </Card>
    );
  }

  return (
    <Card>
      <div className="panel-heading"><h2><TrendingUp />{t("groupProtection")}</h2></div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-lg bg-[var(--status-success-bg)] p-4">
          <p className="type-scale-sm">{t("underpricingCaught")}</p>
          <strong className="large-value">₹{underpricingCaughtInr.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong>
        </div>
        <div className="rounded-lg bg-[var(--bg-surface-muted)] p-4">
          <p className="type-scale-sm">{t("recoveryActionsResolved")}</p>
          <strong className="large-value">{recoveryActionsResolved}</strong>
        </div>
      </div>
    </Card>
  );
}

export function ManualOrderForm({
  shgId,
  leaderId,
  buyers,
  products,
  onCreated,
}: {
  shgId: string;
  leaderId: string;
  buyers: { id: string; name: string }[];
  products: { id: string; name: string }[];
  onCreated: (orderId: string) => void;
}) {
  const { t, tData } = useI18n();
  const [buyerId, setBuyerId] = useState(buyers[0]?.id || "");
  const [productName, setProductName] = useState(products[0]?.name || "Cotton Tote Bag");
  const [qty, setQty] = useState(25);
  const [days, setDays] = useState(10);
  const [price, setPrice] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ order_id: string }>("/api/leader/orders/manual", {
        method: "POST",
        body: JSON.stringify({
          shg_id: shgId,
          leader_id: leaderId,
          buyer_party_id: buyerId || buyers[0]?.id,
          product_name: productName,
          quantity: Number(qty),
          offered_price_per_unit_inr: Number(price),
          due_in_days: days,
        }),
      });
      if (!res.order_id) throw new Error("The request was received without a draft. Review it in Communications.");
      onCreated(res.order_id);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("failedCreateDraft"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="form-stack">
      {err && <div className="error-box" role="alert">{err}</div>}
      {!buyers.length ? <p className="quiet">{t("onboardBuyerToCreate")}</p> : (
        <form onSubmit={submit} className="form-stack">
          <label className="field">{t("buyer")}<select value={buyerId || buyers[0]?.id || ""} onChange={e => setBuyerId(e.target.value)}>
            {buyers.map(buyer => <option key={buyer.id} value={buyer.id}>{tData(buyer.name)}</option>)}
          </select></label>
          <label className="field">{t("product")}<Input required value={productName} onChange={e => setProductName(e.target.value)}/></label>
          <div className="field-pair"><label className="field">{t("quantityUnits")}<Input required type="number" min={1} value={qty || ""} onChange={e => setQty(Number(e.target.value))}/></label>
          <label className="field">{t("offerPerUnitRs")}<Input required type="number" min={0.01} step="0.01" value={price || ""} onChange={e => setPrice(Number(e.target.value))}/></label></div>
          <label className="field">{t("dueInDays")}<Input required type="number" min={1} value={days || ""} onChange={e => setDays(Number(e.target.value))}/></label>
          <Button type="submit" variant="primary" disabled={submitting || !productName.trim()}>{submitting ? t("creating") : t("createDraftOrder")}</Button>
        </form>
      )}
    </div>
  );
}

export function LiveMemberTrackingTable({
  rows,
  loading,
}: {
  rows: {
    member_id: string;
    name: string;
    workload_preference: string;
    live_status: string;
    assigned_units: number;
    passed_units: number;
    unhonored_preference_reason?: string | null;
  }[];
  loading?: boolean;
}) {
  const { t, tData } = useI18n();
  const localizedRows = rows.map((r) => ({ ...r, displayName: tData(r.name) }));
  const statusStyle: Record<string, string> = {
    NOT_STARTED: "bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border-[var(--border-neutral)]",
    IN_PROGRESS: "bg-[#E0F2FE] text-[#075985] border-[#7DD3FC]",
    BLOCKED: "bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-[var(--status-danger)]",
    SUBMITTED: "bg-[var(--status-success-bg)] text-[var(--status-success)] border-[var(--status-success)]",
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <ClipboardList className="w-4 h-4" strokeWidth={1.75} />
          <span>{t("memberProduction")}</span>
        </CardTitle>
      </CardHeader>

      {loading ? (
        <div className="type-scale-sm text-[var(--text-secondary)] py-4" aria-busy="true">
          {t("loadingMemberStatuses")}
        </div>
      ) : rows.length === 0 ? (
        <div className="type-scale-sm text-[var(--text-secondary)] py-4">{t("noActiveMembers")}</div>
      ) : (
        <div className="space-y-3">
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={localizedRows} margin={{ top: 8, right: 12, bottom: 8, left: -12 }}>
                <CartesianGrid stroke="#eee7e6" strokeDasharray="3 4" vertical={false} />
                <XAxis
                  dataKey="displayName"
                  interval={0}
                  tick={{ fontSize: 11, fill: "#756e71" }}
                  axisLine={false}
                  tickLine={false}
                  tickMargin={8}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#756e71" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={{ borderRadius: 8, borderColor: "#e4d9dc", fontSize: 12 }} />
                <Bar dataKey="assigned_units" name={t("colAssigned")} fill="#973659" radius={[4, 4, 0, 0]} />
                <Bar dataKey="passed_units" name={t("qcPassed")} fill="#538069" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("colMember")}</TableHead>
                <TableHead>{t("colStatus")}</TableHead>
                <TableHead>{t("colPassedAssigned")}</TableHead>
                <TableHead>{t("colWorkloadPref")}</TableHead>
              </TableRow>
            </TableHeader>
            <tbody>
              {rows.map((r) => (
                <TableRow key={r.member_id}>
                  <TableCell>
                    <div className="font-bold">{tData(r.name)}</div>
                    {r.unhonored_preference_reason && (
                      <div className="type-scale-xs text-[var(--status-warning)] mt-0.5">{tData(r.unhonored_preference_reason)}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className={`inline-block px-2 py-0.5 rounded border type-scale-xs ${statusStyle[r.live_status] || statusStyle.NOT_STARTED}`}>
                      {liveStatusKeys[r.live_status] ? t(liveStatusKeys[r.live_status]) : r.live_status.replace("_", " ")}
                    </span>
                  </TableCell>
                  <TableCell>
                    {r.passed_units} / {r.assigned_units}
                  </TableCell>
                  <TableCell className="uppercase">{tData(r.workload_preference)}</TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </Card>
  );
}

export function SideBySideQCQueue({
  orderId,
  leaderId,
  members = [],
  tasks = [],
  qualityRotation,
  assignments,
  qcChecks = [],
  rubric,
  onRecorded,
}: {
  orderId: string;
  leaderId: string;
  members?: { id: string; name: string }[];
  tasks?: NonNullable<OrderDetail["tasks"]>;
  qualityRotation?: { id: string; selected_member_ids: string[] } | null;
  assignments: OrderDetail["assignments"];
  qcChecks?: NonNullable<OrderDetail["qc_checks"]>;
  rubric: { status: string; criteria: { criterion: string; target: string }[] } | null;
  onRecorded: () => void;
}) {
  const { t, tData } = useI18n();
  const [passInputs, setPassInputs] = useState<Record<string, number>>({});
  const [flagForms, setFlagForms] = useState<Record<string, { open: boolean; units: number; reason: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const eligible = assignments.filter((a) => a.assigned_units > 0 && a.status !== "OVERRIDDEN");
  const rotationIds = qualityRotation?.selected_member_ids || [];
  const eligibleReviewers =
    rotationIds.length > 0
      ? members.filter((m) => rotationIds.includes(m.id))
      : members.filter((m) => !assignments.some((a) => a.member_id === m.id));
  const [selectedReviewerId, setSelectedReviewerId] = useState(
    eligibleReviewers[0]?.id || rotationIds[0] || leaderId,
  );
  const activeReviewerId =
    eligibleReviewers.some((m) => m.id === selectedReviewerId)
      ? selectedReviewerId
      : eligibleReviewers[0]?.id || rotationIds[0] || leaderId;
  const leaderOnRotation = rotationIds.length === 0 || rotationIds.includes(leaderId);

  async function recordDecision(
    assignmentId: string,
    outcome: "PASS" | "FLAG" | "ESCALATE",
    units: number,
    reason?: string,
  ) {
    setErr(null);
    setBusyId(assignmentId);
    try {
      await apiFetch(`/api/leader/orders/${orderId}/qc`, {
        method: "POST",
        body: JSON.stringify({
          assignment_id: assignmentId,
          reviewer_member_id: activeReviewerId,
          units_checked: Math.max(1, units),
          outcome,
          flag_reason: outcome === "PASS" ? null : reason?.trim() || "Quality issue flagged",
        }),
      });
      setFlagForms((prev) => ({
        ...prev,
        [assignmentId]: { open: false, units: 1, reason: "" },
      }));
      setPassInputs((prev) => {
        const next = { ...prev };
        delete next[assignmentId];
        return next;
      });
      onRecorded();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("failedRecordQc"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card id="qc-queue" tabIndex={-1} className="bg-[var(--bg-surface-muted)]">
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Camera className="w-4 h-4" strokeWidth={1.75} />
          <span>{t("qualityChecks")}</span>
        </CardTitle>
        <span className="type-scale-xs text-[var(--text-secondary)]">{t("rubricLabel")}: {tData(rubric?.status || "STUB")}</span>
      </CardHeader>

      {!leaderOnRotation && (
        <div className="mb-2 rounded border border-[var(--status-warning)] bg-[var(--status-warning-bg)] px-3 py-2 type-scale-xs text-[var(--status-warning)]">
          {t("notOnQcRotationNotice")}
        </div>
      )}

      {eligibleReviewers.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 type-scale-xs">
          <span className="font-bold">{t("rotatingQcReviewer")}</span>
          <select
            aria-label={t("rotatingQcReviewer")}
            value={activeReviewerId}
            onChange={(e) => setSelectedReviewerId(e.target.value)}
            className="rounded border border-[var(--border-neutral)] bg-[var(--bg-surface)] px-2 py-1"
          >
            {eligibleReviewers.map((m) => (
              <option key={m.id} value={m.id}>
                {tData(m.name)}{rotationIds.includes(m.id) ? ` (${t("onRotation")})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {err && (
        <div className="mb-2 rounded border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-3 py-2 type-scale-xs text-[var(--status-danger)]">
          {err}
        </div>
      )}

      {eligible.length === 0 ? (
        <div className="type-scale-sm text-[var(--text-secondary)]">{t("noActiveAssignmentsQc")}</div>
      ) : (
        <div className="space-y-2.5">
          {(rubric?.criteria || []).length > 0 && (
            <div className="rounded border border-[var(--border-neutral)] bg-[var(--bg-surface)] p-2.5 type-scale-xs">
              <div className="font-bold mb-1">{t("agreedReferenceRubric")}</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {(rubric?.criteria || []).map((c, idx) => (
                  <div key={idx} className="text-[var(--text-secondary)]">
                    • <strong>{tData(c.criterion)}:</strong> {tData(c.target)}
                  </div>
                ))}
              </div>
            </div>
          )}

          {eligible.map((a) => {
            const remaining = Math.max(0, a.assigned_units - a.passed_units);
            const passCount = passInputs[a.id] ?? Math.max(1, remaining);
            const flagState = flagForms[a.id] ?? { open: false, units: 1, reason: "" };
            const task = tasks.find((tk) => tk.id === a.task_id);
            const stepText = task
              ? stepLabelKeys[task.step_name]
                ? t(stepLabelKeys[task.step_name])
                : humanize(task.step_name)
              : "";
            const memberFlags = a.member_id
              ? qcChecks.filter((q) => q.member_id === a.member_id && q.outcome !== "PASS")
              : [];

            return (
              <div
                key={a.id}
                className="rounded border border-[var(--border-neutral)] bg-[var(--bg-surface)] p-3 type-scale-sm space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong>{tData(a.member_name)}</strong>
                    {stepText && (
                      <span className="ml-2 type-scale-xs text-[var(--text-secondary)]">· {stepText}</span>
                    )}
                  </div>
                  <span
                    className={`type-scale-xs px-2 py-0.5 rounded border ${
                      remaining === 0
                        ? "bg-[var(--status-success-bg)] text-[var(--status-success)] border-[var(--status-success)]"
                        : "bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border-[var(--border-neutral)]"
                    }`}
                  >
                    {t("qcPassedProgress", { passed: a.passed_units, assigned: a.assigned_units })}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {remaining > 0 ? (
                    <div className="flex flex-wrap items-center gap-2 type-scale-xs">
                      <label className="flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
                        <span>{t("unitsToPassLabel")}:</span>
                        <input
                          type="number"
                          min={1}
                          max={remaining}
                          aria-label={`${t("unitsToPassLabel")} (${a.member_name})`}
                          value={passCount}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(remaining, Math.floor(Number(e.target.value) || 1)));
                            setPassInputs((prev) => ({ ...prev, [a.id]: val }));
                          }}
                          className="w-16 rounded border border-[var(--border-neutral)] bg-[var(--bg-surface)] px-2 py-1 font-bold text-[var(--text-primary)] text-center"
                        />
                      </label>
                      <Button
                        variant="success"
                        disabled={busyId === a.id || passCount < 1 || passCount > remaining}
                        onClick={() => recordDecision(a.id, "PASS", passCount)}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} /> {t("recordPass")}
                      </Button>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 type-scale-xs text-[var(--status-success)] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {t("allUnitsPassed")}
                    </span>
                  )}

                  <Button
                    variant="danger"
                    disabled={busyId === a.id}
                    onClick={() =>
                      setFlagForms((prev) => ({
                        ...prev,
                        [a.id]: { ...flagState, open: !flagState.open },
                      }))
                    }
                  >
                    <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} /> {t("flag")}
                  </Button>
                </div>

                {flagState.open && (
                  <div className="rounded border border-[var(--status-danger)] bg-[var(--status-danger-bg)] p-2.5 space-y-2 type-scale-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 font-semibold text-[var(--status-danger)]">
                        <span>{t("unitsFlaggedLabel")}:</span>
                        <input
                          type="number"
                          min={1}
                          max={a.assigned_units}
                          value={flagState.units}
                          onChange={(e) => {
                            const val = Math.max(
                              1,
                              Math.min(a.assigned_units, Math.floor(Number(e.target.value) || 1)),
                            );
                            setFlagForms((prev) => ({
                              ...prev,
                              [a.id]: { ...flagState, units: val },
                            }));
                          }}
                          className="w-16 rounded border border-[var(--border-neutral)] bg-[var(--bg-surface)] px-2 py-1 font-bold text-[var(--text-primary)] text-center"
                        />
                      </label>
                      <Input
                        value={flagState.reason}
                        placeholder={t("flagReasonPlaceholder")}
                        aria-label={t("flagReasonPlaceholder")}
                        onChange={(e) =>
                          setFlagForms((prev) => ({
                            ...prev,
                            [a.id]: { ...flagState, reason: e.target.value },
                          }))
                        }
                        className="flex-1 min-w-[180px] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 justify-end">
                      <Button
                        onClick={() =>
                          setFlagForms((prev) => ({
                            ...prev,
                            [a.id]: { ...flagState, open: false },
                          }))
                        }
                      >
                        {t("cancel")}
                      </Button>
                      <Button
                        variant="danger"
                        disabled={busyId === a.id || flagState.units < 1}
                        onClick={() => {
                          if (!flagState.reason.trim()) {
                            setErr(t("flagReasonRequired"));
                            return;
                          }
                          recordDecision(a.id, "FLAG", flagState.units, flagState.reason);
                        }}
                      >
                        {t("confirmFlag")}
                      </Button>
                    </div>
                  </div>
                )}

                {memberFlags.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-[var(--border-neutral)]">
                    {memberFlags.map((flg) => (
                      <div key={flg.id} className="type-scale-xs text-[var(--status-danger)] flex items-center gap-1.5">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>
                          {t("flaggedSummary", {
                            count: flg.units_checked,
                            reason: flg.flag_reason ? tData(flg.flag_reason) : t("none"),
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function SupplierAndCounterOfferPanel({
  orderId,
  leaderId,
  orderStatus,
  sentCounterOffer,
  materials,
  recommendation,
  buyerOffer,
  mvpPrice,
  onCounterOfferSent,
}: {
  orderId: string;
  leaderId?: string;
  orderStatus?: string;
  sentCounterOffer?: string | null;
  materials: { id: string; name: string; unit: string }[];
  recommendation?: string;
  buyerOffer?: number | null;
  mvpPrice?: number | null;
  onCounterOfferSent?: () => void;
}) {
  const { t, tData } = useI18n();
  const [quotes, setQuotes] = useState<
    { supplier_quote_id: string; supplier_name: string; unit_price_inr: number; total_cost_inr: number; delivery_days: number }[]
  >([]);
  const [hasCompared, setHasCompared] = useState(false);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [draftMsg, setDraftMsg] = useState("");
  const [rationale, setRationale] = useState<string | null>(null);
  const [sendingOffer, setSendingOffer] = useState(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const isOfferGood = recommendation === "ACCEPT";
  const isInsufficient = recommendation === "INSUFFICIENT_DATA";
  const isCounterOfferSent = orderStatus === "COUNTER_OFFER_SENT";
  const displayedCounterOffer = sentCounterOffer || (isCounterOfferSent ? draftMsg : "");

  useEffect(() => {
    if (orderStatus === "CONFIRMED") {
      setDraftMsg("");
      setSentNotice(null);
      setRationale(null);
    }
  }, [orderId, orderStatus, buyerOffer]);

  async function loadQuotes() {
    if (!materials[0]) return;
    setLoadingQuotes(true);
    setErr(null);
    try {
      const res = await apiFetch<{ quotes: typeof quotes }>(
        `/api/leader/supplier-quotes/compare?material_id=${materials[0].id}&required_quantity=50`
      );
      setQuotes(res.quotes);
      setHasCompared(true);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("failedLoadQuotes"));
    } finally {
      setLoadingQuotes(false);
    }
  }

  async function loadCounterOffer(forceDraft = false) {
    setSentNotice(null);
    setErr(null);
    try {
      const res = await apiFetch<{
        draft_message: string | null;
        rationale?: string;
        needs_counter_offer?: boolean;
      }>(`/api/leader/orders/${orderId}/counter-offer-draft${forceDraft ? "?force_draft=true" : ""}`, {
        method: "POST",
      });
      setRationale(res.rationale || null);
      setDraftMsg(res.draft_message || "");
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("failedDraftCounterOffer"));
    }
  }

  return (
    <Card className="bg-[var(--bg-surface-muted)] space-y-2.5">
      <CardHeader className="mb-1">
        <CardTitle className="flex items-center gap-1.5">
          <Scale className="w-4 h-4" strokeWidth={1.75} />
          <span>{t("supplierQuotesTitle")}</span>
        </CardTitle>
        <div className="flex gap-1.5">
          <Button disabled={loadingQuotes || !materials.length} onClick={loadQuotes}>{t("compareSuppliers")}</Button>
          {!isCounterOfferSent && !isInsufficient && (
            <Button variant={isOfferGood ? "outline" : "primary"} onClick={() => loadCounterOffer(isOfferGood)}>
              {t("draftCounterOffer")}
            </Button>
          )}
        </div>
      </CardHeader>

      {!isCounterOfferSent && isOfferGood && !draftMsg && (
        <div className="rounded border border-[var(--status-success)] bg-[var(--status-success-bg)] px-3 py-2 type-scale-xs flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-[var(--status-success)]">
            {t("buyerOfferMeetsMvp", {
              offer: buyerOffer != null ? `₹${buyerOffer.toFixed(2)}` : t("offeredWord"),
              mvp: mvpPrice != null ? `₹${mvpPrice.toFixed(2)}` : "MVP",
            })}
          </span>
          <button
            type="button"
            onClick={() => loadCounterOffer(true)}
            className="text-[var(--text-secondary)] underline"
          >
            {t("draftCustomQuote")}
          </button>
        </div>
      )}

      {!isCounterOfferSent && isInsufficient && (
        <div className="rounded border border-[var(--status-warning)] bg-[var(--status-warning-bg)] px-3 py-2 type-scale-xs text-[var(--status-warning)]">
          {t("insufficientPricingData")}
        </div>
      )}

      {!isCounterOfferSent && rationale && !draftMsg && !isOfferGood && (
        <div className="type-scale-xs text-[var(--text-secondary)]">{tData(rationale)}</div>
      )}

      {err && (
        <div className="rounded border border-[var(--status-danger)] bg-[var(--status-danger-bg)] px-3 py-2 type-scale-xs text-[var(--status-danger)]">
          {err}
        </div>
      )}

      {loadingQuotes ? (
        <div className="type-scale-xs text-[var(--text-secondary)]" aria-busy="true">
          {t("comparingQuotes")}
        </div>
      ) : quotes.length === 0 ? (
        <div className="type-scale-xs text-[var(--text-secondary)]">{hasCompared ? t("noSupplierQuotes") : t("compareMaterialCosts")}</div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("colSupplier")}</TableHead>
              <TableHead>{t("colUnitPrice")}</TableHead>
              <TableHead>{t("colTotalCost")}</TableHead>
              <TableHead>{t("colDelivery")}</TableHead>
            </TableRow>
          </TableHeader>
          <tbody>
            {quotes.map((q) => (
              <TableRow key={q.supplier_quote_id}>
                <TableCell className="font-bold">{q.supplier_name}</TableCell>
                <TableCell>₹{q.unit_price_inr}</TableCell>
                <TableCell className="font-bold">₹{q.total_cost_inr}</TableCell>
                <TableCell>{t("daysCount", { count: q.delivery_days })}</TableCell>
              </TableRow>
            ))}
          </tbody>
        </Table>
      )}

      {isCounterOfferSent && displayedCounterOffer && (
        <div className="space-y-1.5 rounded border border-[var(--status-success)] bg-[var(--status-success-bg)] p-3">
          <div className="type-scale-xs font-bold text-[var(--status-success)] uppercase">
            {t("sentCounterOfferLabel")}
          </div>
          <p className="type-scale-sm text-[var(--text-primary)] whitespace-pre-wrap">{displayedCounterOffer}</p>
          <div className="type-scale-xs text-[var(--text-secondary)]">{t("counterOfferSentWaiting")}</div>
        </div>
      )}

      {!isCounterOfferSent && draftMsg && (
        <div className="space-y-2 rounded border-2 border-[#0F172A] bg-[var(--bg-surface)] p-3">
          <div className="type-scale-xs text-[var(--status-warning)]">
            {t("reviewCounterOfferWording")}
          </div>
          <textarea
            rows={3}
            aria-label={t("draftCounterOffer")} value={draftMsg}
            onChange={(e) => { setDraftMsg(e.target.value); setSentNotice(null); }}
            className="w-full rounded border border-[var(--border-neutral)] p-2 type-scale-sm"
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!draftMsg.trim()} onClick={async () => {
              try { await navigator.clipboard.writeText(draftMsg); setSentNotice(t("counterOfferCopied")); }
              catch { setErr(t("selectDraftToCopy")); }
            }}><Copy size={15}/>{t("copyCounterOffer")}</Button>
            {leaderId && (orderStatus === "DRAFT" || orderStatus === "CONFIRMED" || orderStatus === "NEGOTIATING") && (
              <Button
                variant="approvalGate"
                disabled={sendingOffer || !draftMsg.trim()}
                onClick={async () => {
                  setSendingOffer(true);
                  setErr(null);
                  try {
                    await apiFetch(`/api/leader/orders/${orderId}/send-counter-offer`, {
                      method: "POST",
                      body: JSON.stringify({ leader_id: leaderId, message: draftMsg }),
                    });
                    setSentNotice(t("counterOfferSentWaiting"));
                    onCounterOfferSent?.();
                  } catch (e: unknown) {
                    setErr(e instanceof Error ? e.message : t("failedSendCounterOffer"));
                  } finally {
                    setSendingOffer(false);
                  }
                }}
              >
                {sendingOffer ? t("sending") : t("sendCounterOfferBuyer")}
              </Button>
            )}
          </div>
          {sentNotice && <div className="type-scale-xs text-[var(--status-success)]">{sentNotice}</div>}
        </div>
      )}
    </Card>
  );
}

export function BankSummaryPanel({
  shgId,
  leaderId,
}: {
  shgId: string;
  leaderId: string;
}) {
  const { t, tData } = useI18n();
  const [summary, setSummary] = useState<{
    completed_orders: number;
    total_orders: number;
    group_quality_score_pct: number;
    total_group_disbursed_inr: number;
    required_member_count?: number;
    consented_member_count?: number;
    privacy_guarantee: string;
  } | null>(null);
  const [sharedStatus, setSharedStatus] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function loadSummary() {
    setErr(null);
    try {
      const res = await apiFetch<NonNullable<typeof summary>>(`/api/leader/shgs/${shgId}/bank-summary`);
      setSummary(res);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("failedLoadBankSummary"));
    }
  }

  async function grantAndShare() {
    setBusy(true);
    setErr(null);
    setSharedStatus(null);
    try {
      const consent = await apiFetch<{ consent_event_id: string }>(`/api/leader/shgs/${shgId}/consent`, {
        method: "POST",
        body: JSON.stringify({
          granted_by_member_id: leaderId,
          recipient_type: "BANK",
          recipient_id: "SBI",
          purpose: "Group creditworthiness summary share",
          group_committee_approved: true,
        }),
      });
      const shared = await apiFetch<{ consented_member_count?: number; shared_with?: string }>(
        `/api/leader/shgs/${shgId}/bank-summary/share?consent_event_id=${consent.consent_event_id}`,
        { method: "POST" },
      );
      setSharedStatus(
        t("sharedWithBankNotice", {
          target: shared.shared_with || "BANK",
          count: shared.consented_member_count ?? 0,
        }),
      );
      await loadSummary();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("failedShareBankSummary"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3">
      <CardHeader>
        <CardTitle>{t("bankSummaryTitle")}</CardTitle>
        <div className="flex gap-2">
          <Button onClick={loadSummary}>{t("previewSummary")}</Button>
          {summary && (
            <Button variant="approvalGate" disabled={busy} onClick={grantAndShare}>
              {busy ? t("sharing") : t("recordConsentShare")}
            </Button>
          )}
        </div>
      </CardHeader>
      {err && <div className="error-box" role="alert">{err}</div>}
      {sharedStatus && (
        <div className="rounded border border-[var(--status-success)] bg-[var(--status-success-bg)] px-3 py-2 type-scale-xs text-[var(--status-success)]">
          {sharedStatus}
        </div>
      )}
      {summary ? (
        <div className="space-y-2 type-scale-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded border border-[var(--border-neutral)] p-2.5">
              <div className="type-scale-xs text-[var(--text-secondary)]">{t("completedTotalOrders")}</div>
              <strong>{summary.completed_orders} / {summary.total_orders}</strong>
            </div>
            <div className="rounded border border-[var(--border-neutral)] p-2.5">
              <div className="type-scale-xs text-[var(--text-secondary)]">{t("groupQualityScore")}</div>
              <strong>{summary.group_quality_score_pct}%</strong>
            </div>
            <div className="rounded border border-[var(--border-neutral)] p-2.5">
              <div className="type-scale-xs text-[var(--text-secondary)]">{t("groupDisbursed")}</div>
              <strong>₹{summary.total_group_disbursed_inr.toLocaleString("en-IN")}</strong>
            </div>
          </div>
          <div className="type-scale-xs text-[var(--text-secondary)]">
            {t("perMemberConsentSummary", {
              consented: summary.consented_member_count ?? 0,
              required: summary.required_member_count ?? 0,
              guarantee: tData(summary.privacy_guarantee),
            })}
          </div>
        </div>
      ) : (
        <p className="quiet">{t("bankSummaryHint")}</p>
      )}
    </Card>
  );
}

type AgentEventRow = {
  id: string;
  trace_id: string;
  step_name: string;
  agent_name: string;
  confidence: number | null;
  latency_ms: number;
  status: string;
  created_at: string;
};

export function AgentTracesPanel({ shgId }: { shgId: string }) {
  const [events, setEvents] = useState<AgentEventRow[]>([]);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch<{ events: AgentEventRow[] }>(
        `/api/leader/shgs/${shgId}/agent-events?limit=20`,
      );
      setEvents(res.events || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <div className="panel-heading">
        <h2>Agentic Pipeline Traces</h2>
        <Button onClick={load} disabled={loading}>
          {loading ? "Loading..." : events.length ? "Refresh Traces" : "Load Recent Traces"}
        </Button>
      </div>
      {events.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Step</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Trace ID</TableHead>
              <TableHead>Conf.</TableHead>
              <TableHead>Latency</TableHead>
            </TableRow>
          </TableHeader>
          <tbody>
            {events.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="font-semibold">{e.step_name}</TableCell>
                <TableCell>{e.agent_name}</TableCell>
                <TableCell className="font-mono text-xs">{e.trace_id}</TableCell>
                <TableCell>{e.confidence != null ? `${Math.round(e.confidence * 100)}%` : "—"}</TableCell>
                <TableCell>{e.latency_ms}ms</TableCell>
              </TableRow>
            ))}
          </tbody>
        </Table>
      ) : (
        <p className="quiet">Inspect live Lyzr, OpenAI, Bhashini, and deterministic agent runs with trace IDs and latency.</p>
      )}
    </Card>
  );
}
