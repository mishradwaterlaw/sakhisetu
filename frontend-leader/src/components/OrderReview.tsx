import { useEffect, useState } from "react";
import { ArrowDown, Check, ChevronDown, ChevronUp, IndianRupee, Minus, Package, Plus } from "lucide-react";
import { apiFetch } from "../api";
import { formatSolverExplanation, localeTag, useI18n, type TranslationKey } from "../i18n";
import {
  dateLabel,
  humanize,
  money,
  stage,
  type DashboardData,
  type OrderDetail,
  type Order,
} from "../workspace";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import {
  Dialog,
  DialogContent,
  DialogClose,
  DialogTrigger,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { SideBySideQCQueue, SupplierAndCounterOfferPanel } from "./LeaderPanels";
import { StatusBadge } from "./StatusBadge";

export function OrderReview({
  order,
  leaderId,
  materials,
  members = [],
  onChange,
}: {
  order: Order;
  leaderId: string;
  materials: DashboardData["materials"];
  members?: DashboardData["members"];
  onChange: (message?: string) => void;
}) {
  const { lang, t, tData } = useI18n();
  const locale = localeTag(lang);
  const [orderDetail, setDetail] = useState<OrderDetail | null>(null);
  const [pricingInfo, setPricingInfo] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [agreedPrice, setAgreedPrice] = useState(
    order.agreed_price_per_unit_inr ?? order.offered_price_per_unit_inr ?? 0,
  );
  const [revisedBuyerOffer, setRevisedBuyerOffer] = useState(
    order.offered_price_per_unit_inr ?? 0,
  );
  const [overrides, setOverrides] = useState<
    Record<string, { new_member_id: string; assigned_units: number; reason: string }>
  >({});
  const [addedRows, setAddedRows] = useState<
    { key: string; task_id: string; member_id: string; assigned_units: number; reason: string }[]
  >([]);
  const [expandedReason, setExpandedReason] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let active = true;
    apiFetch<OrderDetail>(`/api/leader/orders/${order.id}`)
      .then((result) => {
        if (active) {
          setDetail(result);
          setPricingInfo(result.latest_quote_check ?? null);
          setAgreedPrice(
            result.order.agreed_price_per_unit_inr ?? result.order.offered_price_per_unit_inr ?? 0,
          );
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [order.id, version]);
  function refresh(message?: string) {
    setError("");
    setVersion((v) => v + 1);
    onChange(message);
  }
  async function runAction(action: () => Promise<void>, message?: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      refresh(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("couldNotUpdateOrder"));
    } finally {
      setBusy(false);
    }
  }
  const fieldLabelKeys: Record<string, TranslationKey> = {
    product: "fieldProduct",
    quantity: "fieldQuantity",
    offered_price: "fieldOfferedPrice",
    due_date: "fieldDueDate",
  };
  const stepLabelKeys: Record<string, TranslationKey> = {
    cut: "stepCut",
    stitch: "stepStitch",
    check_and_pack: "stepCheckAndPack",
  };

  function displayField(field: OrderDetail["extracted_fields"][number]) {
    if (!field.extracted_value) return t("missing");
    if (field.field_name === "product")
      return tData(order.product_name || field.source_span || field.extracted_value);
    if (field.field_name === "offered_price") {
      const liveOffered = orderDetail?.order.offered_price_per_unit_inr ?? order.offered_price_per_unit_inr;
      if (liveOffered != null) return money(liveOffered);
      if (Number.isFinite(Number(field.extracted_value))) return money(Number(field.extracted_value));
    }
    if (field.field_name === "due_date" && Number.isFinite(Date.parse(field.extracted_value)))
      return dateLabel(field.extracted_value, locale, t("unscheduled"));
    return field.extracted_value;
  }
  const stageKeys: { key: "Draft" | "Planning" | "Production" | "Quality"; labelKey: TranslationKey }[] = [
    { key: "Draft", labelKey: "stageDraft" },
    { key: "Planning", labelKey: "stagePlanning" },
    { key: "Production", labelKey: "stageProduction" },
    { key: "Quality", labelKey: "stageQuality" },
  ];
  const currentStage = stageKeys.findIndex((s) => s.key === stage(orderDetail?.order.status || order.status));
  return (
    <Card className="order-review" id="order-review" tabIndex={-1}>
      <div className="review-heading">
        <span className="tile rose">
          <Package />
        </span>
        <div>
          <h2>{order.order_code}</h2>
          <p>{order.product_name ? tData(order.product_name) : t("orderDetails")}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <dl className="detail-stats">
        <div>
          <dt>{t("colQuantity")}</dt>
          <dd>{t("unitsCount", { count: order.quantity })}</dd>
        </div>
        <div>
          <dt>{t("colDueDate")}</dt>
          <dd>{dateLabel(order.due_date, locale, t("unscheduled"))}</dd>
        </div>
        <div>
          <dt>{t("offerPerUnit")}</dt>
          <dd>
            {(orderDetail?.order.offered_price_per_unit_inr ?? order.offered_price_per_unit_inr) == null
              ? t("pending")
              : money((orderDetail?.order.offered_price_per_unit_inr ?? order.offered_price_per_unit_inr)!)}
          </dd>
        </div>
      </dl>
      {currentStage >= 0 && (
        <ol className="stage-track" aria-label={t("orderDetails")}>
          {stageKeys.map((s, i) => (
            <li
              key={s.key}
              data-done={i < currentStage}
              aria-current={i === currentStage ? "step" : undefined}
            >
              <span>{i < currentStage ? <Check size={12} /> : <i />}</span>
              {t(s.labelKey)}
            </li>
          ))}
        </ol>
      )}
      {error && (
        <div className="error-box" role="alert">
          {error}
          <Button onClick={() => refresh()}>{t("retry")}</Button>
        </div>
      )}
      {!orderDetail && !error && (
        <p className="quiet" aria-busy="true">
          {t("loadingOrderDetails")}
        </p>
      )}
      {orderDetail && (
        <fieldset disabled={busy} className="space-y-4 min-w-0">
          {orderDetail.raw_input && (
            <div className="source-note">
              <strong>{t("sourceMessage")}</strong>
              <p>{tData(orderDetail.raw_input)}</p>
            </div>
          )}
          {(() => {
            const needsPriceApproval =
              orderDetail.order.status === "DRAFT" ||
              (orderDetail.order.status === "CONFIRMED" &&
                orderDetail.order.agreed_price_per_unit_inr == null);
            const canDecline = [
              "DRAFT",
              "COUNTER_OFFER_SENT",
              "NEGOTIATING",
              "PRICING_APPROVED",
            ].includes(orderDetail.order.status);
            const activeAssignments = orderDetail.assignments.filter(
              (a) => a.status !== "OVERRIDDEN" && a.status !== "REASSIGNED",
            );
            const allQcApproved =
              activeAssignments.length > 0 &&
              activeAssignments.every((a) => a.passed_units >= a.assigned_units);
            const isQcCleared =
              orderDetail.order.status === "QC_CLEARED" ||
              (orderDetail.order.status === "ALLOCATION_APPROVED" && allQcApproved);

            return (
              <>
                {needsPriceApproval && (
                  <label className="field">
                    {t("agreedUnitPriceLabel")}
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={agreedPrice || ""}
                      onChange={(event) => setAgreedPrice(Number(event.target.value))}
                    />
                  </label>
                )}
                {/* Approval-Gate Dominant Action Container (DESIGN.md §7) */}
                {[
                  "DRAFT",
                  "CONFIRMED",
                  "COUNTER_OFFER_SENT",
                  "NEGOTIATING",
                  "PRICING_APPROVED",
                  "ALLOCATION_PROPOSED",
                  "ALLOCATION_APPROVED",
                  "QC_CLEARED",
                ].includes(orderDetail.order.status) && (
                  <div className="rounded-lg bg-[var(--brand-dark)] text-white p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="type-scale-xs uppercase text-rose-100">{t("nextStep")}</div>
                      <div className="type-scale-sm mt-0.5">
                        {needsPriceApproval && t("stepConfirmedHint")}
                        {orderDetail.order.status === "COUNTER_OFFER_SENT" && t("stepCounterOfferHint")}
                        {orderDetail.order.status === "NEGOTIATING" && t("stepNegotiatingHint")}
                        {orderDetail.order.status === "PRICING_APPROVED" && t("stepAcceptOrderHint")}
                        {orderDetail.order.status === "CONFIRMED" &&
                          orderDetail.order.agreed_price_per_unit_inr != null &&
                          t("stepPricingHint")}
                        {orderDetail.order.status === "ALLOCATION_PROPOSED" && t("stepAllocProposedHint")}
                        {orderDetail.order.status === "ALLOCATION_APPROVED" && !isQcCleared && t("stepAllocApprovedHint")}
                        {isQcCleared && t("stepQcClearedHint")}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 ml-auto">
                      {orderDetail.order.status === "ALLOCATION_APPROVED" && !isQcCleared && (
                        <Button
                          variant="approvalGate"
                          onClick={() => {
                            const el = document.getElementById("qc-queue");
                            el?.scrollIntoView({ behavior: "smooth", block: "start" });
                            el?.focus();
                          }}
                        >
                          {t("goToQc")}
                          <ArrowDown className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {isQcCleared && (
                        <Button
                          variant="approvalGate"
                          onClick={() =>
                            runAction(async () => {
                              await apiFetch(`/api/leader/orders/${orderDetail.order.id}/payouts/initiate`, {
                                method: "POST",
                              });
                            }, t("payoutInitiatedToast"))
                          }
                        >
                          {t("initiatePayout")}
                        </Button>
                      )}
                      {needsPriceApproval && (
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button
                              variant="approvalGate"
                              disabled={!Number.isFinite(agreedPrice) || agreedPrice <= 0}
                            >
                              {t("approvePrice")}
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogTitle>{t("approvePriceTitle")}</DialogTitle>
                            <DialogDescription>
                              {money(agreedPrice)} × {order.quantity} = {money(agreedPrice * order.quantity)} ({order.order_code})
                            </DialogDescription>
                            <div className="dialog-actions">
                              <DialogClose asChild>
                                <Button>{t("cancel")}</Button>
                              </DialogClose>
                              <DialogClose asChild>
                                <Button
                                  variant="approvalGate"
                                  onClick={() =>
                                    runAction(async () => {
                                      await apiFetch(`/api/leader/orders/${order.id}/approve-pricing`, {
                                        method: "POST",
                                        body: JSON.stringify({
                                          leader_id: leaderId,
                                          agreed_price_per_unit_inr: agreedPrice,
                                        }),
                                      });
                                    }, t("approvePrice"))
                                  }
                                >
                                  {t("confirmPrice")}
                                </Button>
                              </DialogClose>
                            </div>
                          </DialogContent>
                        </Dialog>
                      )}
                      {orderDetail.order.status === "PRICING_APPROVED" && (
                        <Button
                          variant="approvalGate"
                          onClick={() =>
                            runAction(async () => {
                              await apiFetch(`/api/leader/orders/${orderDetail.order.id}/confirm`, {
                                method: "POST",
                                body: JSON.stringify({ leader_id: leaderId }),
                              });
                              await apiFetch(`/api/leader/orders/${orderDetail.order.id}/plan`, {
                                method: "POST",
                              });
                            }, t("acceptOrder"))
                          }
                        >
                          {t("acceptOrder")}
                        </Button>
                      )}
                      {orderDetail.order.status === "CONFIRMED" &&
                        orderDetail.order.agreed_price_per_unit_inr != null && (
                          <Button
                            variant="approvalGate"
                            onClick={() =>
                              runAction(async () => {
                                await apiFetch(`/api/leader/orders/${orderDetail.order.id}/plan`, { method: "POST" });
                              }, t("generateWorkPlan"))
                            }
                          >
                            {t("generateWorkPlan")}
                          </Button>
                        )}
                      {(orderDetail.order.status === "COUNTER_OFFER_SENT" ||
                        orderDetail.order.status === "NEGOTIATING") && (
                        <div className="flex flex-wrap items-end gap-2">
                          <label className="field">
                            {t("buyerRevisedOfferLabel")}
                            <input
                              type="number"
                              min={1}
                              step="1"
                              value={revisedBuyerOffer || ""}
                              onChange={(e) => setRevisedBuyerOffer(Number(e.target.value))}
                            />
                          </label>
                          <Button
                            variant="primary"
                            disabled={!Number.isFinite(revisedBuyerOffer) || revisedBuyerOffer <= 0}
                            onClick={() =>
                              runAction(async () => {
                                await apiFetch(`/api/leader/orders/${order.id}/buyer-revised-offer`, {
                                  method: "POST",
                                  body: JSON.stringify({
                                    offered_price_per_unit_inr: revisedBuyerOffer,
                                  }),
                                });
                                setAgreedPrice(revisedBuyerOffer);
                              }, t("recordBuyerRevisedOffer"))
                            }
                          >
                            {t("recordBuyerRevisedOffer")}
                          </Button>
                        </div>
                      )}
                      {orderDetail.order.status === "ALLOCATION_PROPOSED" && (
                        <Button
                          variant="approvalGate"
                          onClick={() =>
                            runAction(async () => {
                              const overridesPayload = Object.entries(overrides)
                                .map(([assignment_id, ov]) => {
                                  const orig = orderDetail.assignments.find((x) => x.id === assignment_id);
                                  const origMemberId =
                                    orig?.member_id ||
                                    members.find((m) => m.name === orig?.member_name)?.id ||
                                    "";
                                  if (
                                    !orig ||
                                    (ov.new_member_id === origMemberId && ov.assigned_units === orig.assigned_units)
                                  ) {
                                    return null;
                                  }
                                  return {
                                    assignment_id,
                                    new_member_id: ov.new_member_id || origMemberId,
                                    assigned_units: ov.assigned_units,
                                    reason: ov.reason.trim() || "Leader adjustment",
                                  };
                                })
                                .filter(Boolean);
                              const newAssignmentsPayload = addedRows
                                .filter((r) => r.assigned_units > 0 && r.member_id)
                                .map((r) => ({
                                  task_id: r.task_id,
                                  member_id: r.member_id,
                                  assigned_units: r.assigned_units,
                                  reason: r.reason.trim() || "Leader manual split",
                                }));
                              await apiFetch(`/api/leader/orders/${orderDetail.order.id}/approve-allocation`, {
                                method: "POST",
                                body: JSON.stringify({
                                  leader_id: leaderId,
                                  overrides: overridesPayload,
                                  new_assignments: newAssignmentsPayload,
                                }),
                              });
                              setOverrides({});
                              setAddedRows([]);
                            }, t("approveAllocation"))
                          }
                        >
                          {t("approveAllocation")}
                        </Button>
                      )}
                      {canDecline && (
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button variant="danger">{t("declineOrder")}</Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogTitle>{t("declineOrderTitle")}</DialogTitle>
                            <DialogDescription>{t("declineOrderDesc")}</DialogDescription>
                            <div className="dialog-actions">
                              <DialogClose asChild>
                                <Button>{t("cancel")}</Button>
                              </DialogClose>
                              <DialogClose asChild>
                                <Button
                                  variant="danger"
                                  onClick={() =>
                                    runAction(async () => {
                                      await apiFetch(`/api/leader/orders/${orderDetail.order.id}/decline`, {
                                        method: "POST",
                                        body: JSON.stringify({ leader_id: leaderId }),
                                      });
                                    }, t("declineOrder"))
                                  }
                                >
                                  {t("confirmDecline")}
                                </Button>
                              </DialogClose>
                            </div>
                          </DialogContent>
                        </Dialog>
                      )}
                    </div>
                  </div>
                )}
              </>
            );
          })()}

          {/* Inline Extraction Values */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {orderDetail.extracted_fields.map((f) => (
              <div
                key={f.id}
                className={`rounded border p-2 ${
                  f.is_uncertain
                    ? "border-[var(--status-warning)] bg-[var(--status-warning-bg)]"
                    : "border-[var(--border-neutral)] bg-[var(--bg-surface-muted)]"
                }`}
              >
                <div className="type-scale-xs uppercase text-[var(--text-secondary)]">
                  {fieldLabelKeys[f.field_name] ? t(fieldLabelKeys[f.field_name]) : humanize(f.field_name)}
                </div>
                <div className="type-scale-sm font-bold mt-0.5">{displayField(f)}</div>
              </div>
            ))}
          </div>

          {pricingInfo && (() => {
            const rec = String(pricingInfo.recommendation || "");
            const recTone =
              rec === "ACCEPT"
                ? {
                    box: "border-[var(--status-success)] bg-[var(--status-success-bg)]",
                    title: "text-[var(--status-success)]",
                  }
                : rec === "DECLINE"
                  ? {
                      box: "border-[var(--status-danger)] bg-[var(--status-danger-bg)]",
                      title: "text-[var(--status-danger)]",
                    }
                  : {
                      box: "border-[var(--status-warning)] bg-[var(--status-warning-bg)]",
                      title: "text-[var(--status-warning)]",
                    };
            return (
              <div className={`rounded-lg border-2 p-3 space-y-1 ${recTone.box}`}>
                {rec === "INSUFFICIENT_DATA" ? (
                  <div className="type-scale-sm font-bold text-[var(--status-warning)]">
                    {t("cannotComputeCostBasis", {
                      note: tData(String(pricingInfo.market_trend_note || "")) || t("missingCatalogueData"),
                    })}
                  </div>
                ) : (
                  <>
                    <div className={`text-[15px] sm:text-[17px] font-extrabold tracking-tight flex items-center gap-1.5 ${recTone.title}`}>
                      <IndianRupee className="w-[17px] h-[17px]" strokeWidth={2.25} />
                      <span>
                        {t("mvpLine", {
                          mvp: String(pricingInfo.minimum_viable_price_per_unit_inr),
                          rec: tData(rec),
                        })}
                      </span>
                    </div>
                    <div className="type-scale-sm font-semibold text-[var(--text-primary)]">
                      {t("materialLabel")} ₹{String(pricingInfo.material_cost_per_unit_inr)} • {t("labourLabel")} ₹
                      {String(pricingInfo.labour_cost_per_unit_inr)} • {t("overheadLabel")} ₹
                      {String(pricingInfo.overhead_per_unit_inr)} • {t("marginLabel")} ₹
                      {String(pricingInfo.margin_per_unit_inr)}
                    </div>
                    <div className="type-scale-xs text-[var(--status-warning)]">{tData(String(pricingInfo.market_trend_note))}</div>
                  </>
                )}
              </div>
            );
          })()}

          {orderDetail.assignments.length > 0 && (() => {
            const isProductionOrLater = ![
              "DRAFT",
              "CONFIRMED",
              "COUNTER_OFFER_SENT",
              "NEGOTIATING",
              "PRICING_APPROVED",
              "ALLOCATION_PROPOSED",
            ].includes(orderDetail.order.status);
            const canEdit = orderDetail.order.status === "ALLOCATION_PROPOSED";
            const visibleAssignments = orderDetail.assignments.filter((a) => a.status !== "OVERRIDDEN");

            if (isProductionOrLater) {
              return (
                <div className="space-y-2">
                  <div className="type-scale-xs uppercase text-[var(--text-secondary)]">
                    {t("workAllocation")}
                  </div>
                  <div className="rounded border border-[var(--border-neutral)] bg-[var(--bg-surface)] overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("colStep")}</TableHead>
                          <TableHead>{t("colMember")}</TableHead>
                          <TableHead>{t("colAssigned")}</TableHead>
                          <TableHead>{t("colPassed")}</TableHead>
                          <TableHead>{t("colTime")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <tbody>
                        {visibleAssignments.map((a) => {
                          const task = (orderDetail.tasks || []).find((tk) => tk.id === a.task_id);
                          const stepName = task
                            ? stepLabelKeys[task.step_name]
                              ? t(stepLabelKeys[task.step_name])
                              : humanize(task.step_name)
                            : t("orderTasksFallback");
                          return (
                            <TableRow key={a.id}>
                              <TableCell className="font-semibold">{stepName}</TableCell>
                              <TableCell className="font-bold">{tData(a.member_name)}</TableCell>
                              <TableCell>{a.assigned_units}{t("unitsShort")}</TableCell>
                              <TableCell>{a.passed_units}{t("unitsShort")}</TableCell>
                              <TableCell>{a.estimated_minutes}{t("minutesShort")}</TableCell>
                            </TableRow>
                          );
                        })}
                      </tbody>
                    </Table>
                  </div>
                </div>
              );
            }

            const taskGroups =
              orderDetail.tasks && orderDetail.tasks.length > 0
                ? orderDetail.tasks.map((t) => ({
                    task: t,
                    rows: visibleAssignments.filter((a) => a.task_id === t.id),
                  }))
                : [
                    {
                      task: {
                        id: "all",
                        step_name: t("orderTasksFallback"),
                        required_skill: "",
                        required_tools: [] as string[],
                        total_units: orderDetail.order.quantity,
                        minutes_per_unit: 0,
                        piece_rate_inr: 0,
                      },
                      rows: visibleAssignments,
                    },
                  ];

            function memberResourceLabel(
              m: DashboardData["members"][number],
              reqSkill: string,
              reqTools: string[],
            ) {
              const hasSkill = !reqSkill || (m.skills || []).includes(reqSkill);
              const missingTools = (reqTools || []).filter((tl) => !(m.tools || []).includes(tl));
              if (hasSkill && missingTools.length === 0) {
                const mins = m.available_minutes_per_day
                  ? `${m.available_minutes_per_day}${t("minutesPerDayShort")}`
                  : "";
                return `${tData(m.name)} (${t("suggestedLabel")}${mins ? ` · ${mins}` : ""})`;
              }
              const missing: string[] = [];
              if (!hasSkill) missing.push(t("noRequirement", { item: tData(reqSkill) }));
              if (missingTools.length) missing.push(t("noRequirement", { item: missingTools.map(tData).join(", ") }));
              return `${tData(m.name)} (${missing.join(", ")})`;
            }

            return (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="type-scale-xs uppercase text-[var(--text-secondary)]">
                    {t("workAllocation")} {canEdit ? `· ${t("leaderControls")}` : ""}
                  </div>
                </div>
                {taskGroups.map(({ task, rows }) => {
                  const taskAdditions = addedRows.filter((r) => r.task_id === task.id);
                  const allocatedUnits =
                    rows.reduce((sum, a) => {
                      const ov = overrides[a.id];
                      return sum + (ov ? ov.assigned_units : a.assigned_units);
                    }, 0) + taskAdditions.reduce((sum, r) => sum + r.assigned_units, 0);
                  const remainingUnits = task.total_units - allocatedUnits;
                  const isExact = allocatedUnits === task.total_units;

                  return (
                    <div
                      key={task.id}
                      className="rounded border border-[var(--border-neutral)] bg-[var(--bg-surface-muted)] p-2.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="type-scale-xs">
                          <span className="font-bold uppercase">
                            {stepLabelKeys[task.step_name] ? t(stepLabelKeys[task.step_name]) : humanize(task.step_name)}
                          </span>
                          {(task.required_skill || (task.required_tools && task.required_tools.length > 0)) && (
                            <span className="text-[var(--text-secondary)] ml-1.5">
                              ({[task.required_skill, ...(task.required_tools || [])].filter(Boolean).map(tData).join(" · ")})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 type-scale-xs">
                          <span
                            className={`font-bold px-2 py-0.5 rounded border ${
                              isExact
                                ? "bg-[var(--status-success-bg)] text-[var(--status-success)] border-[var(--status-success)]"
                                : "bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-[var(--status-warning)]"
                            }`}
                          >
                            {allocatedUnits} / {task.total_units} {t("unitsShort")}
                            {!isExact &&
                              (remainingUnits > 0
                                ? ` ${t("unitsLeftShort", { count: remainingUnits })}`
                                : ` ${t("unitsOverShort", { count: Math.abs(remainingUnits) })}`)}
                          </span>
                          {canEdit && members.length > 0 && task.id !== "all" && (
                            <Button
                              onClick={() => {
                                const fallbackMember =
                                  members.find(
                                    (m) =>
                                      (!task.required_skill || (m.skills || []).includes(task.required_skill)) &&
                                      (task.required_tools || []).every((tl) => (m.tools || []).includes(tl)),
                                  ) || members[0];
                                setAddedRows((prev) => [
                                  ...prev,
                                  {
                                    key: `add-${Date.now()}-${prev.length}`,
                                    task_id: task.id,
                                    member_id: fallbackMember.id,
                                    assigned_units: Math.max(1, remainingUnits > 0 ? remainingUnits : 1),
                                    reason: "",
                                  },
                                ]);
                              }}
                            >
                              {t("addMember")}
                            </Button>
                          )}
                        </div>
                      </div>

                      {rows.map((a) => {
                        const origMemberId =
                          a.member_id || members.find((m) => m.name === a.member_name)?.id || "";
                        const currentOv = overrides[a.id] ?? {
                          new_member_id: origMemberId,
                          assigned_units: a.assigned_units,
                          reason: "",
                        };
                        const isChanged =
                          canEdit &&
                          (currentOv.new_member_id !== origMemberId ||
                            currentOv.assigned_units !== a.assigned_units);
                        const isExpanded = Boolean(expandedReason[a.id]);

                        return (
                          <div
                            key={a.id}
                            className="rounded border border-[var(--border-neutral)] bg-[var(--bg-surface)] p-2 type-scale-xs space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {canEdit && members.length > 0 ? (
                                <select
                                  aria-label={t("assignMemberAria", { step: task.step_name, member: a.member_name })}
                                  value={currentOv.new_member_id}
                                  onChange={(e) =>
                                    setOverrides((prev) => ({
                                      ...prev,
                                      [a.id]: {
                                        ...currentOv,
                                        new_member_id: e.target.value,
                                      },
                                    }))
                                  }
                                  className="rounded border border-[var(--border-neutral)] bg-[var(--bg-surface)] px-2 py-1 font-bold"
                                >
                                  {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {memberResourceLabel(m, task.required_skill, task.required_tools || [])}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="font-bold">{tData(a.member_name)}</span>
                              )}

                              <div className="flex items-center gap-1.5">
                                {canEdit ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      aria-label={t("decreaseUnitsAria", { member: a.member_name })}
                                      disabled={currentOv.assigned_units <= 0}
                                      onClick={() =>
                                        setOverrides((prev) => ({
                                          ...prev,
                                          [a.id]: {
                                            ...currentOv,
                                            assigned_units: Math.max(0, currentOv.assigned_units - 1),
                                          },
                                        }))
                                      }
                                      className="rounded border border-[var(--border-neutral)] p-1 disabled:opacity-40"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <input
                                      type="number"
                                      min={0}
                                      aria-label={t("unitsForAria", { member: a.member_name })}
                                      value={currentOv.assigned_units}
                                      onChange={(e) => {
                                        const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                        setOverrides((prev) => ({
                                          ...prev,
                                          [a.id]: {
                                            ...currentOv,
                                            assigned_units: val,
                                          },
                                        }));
                                      }}
                                      className="w-14 text-center rounded border border-[var(--border-neutral)] px-1 py-0.5 font-bold"
                                    />
                                    <button
                                      type="button"
                                      aria-label={t("increaseUnitsAria", { member: a.member_name })}
                                      onClick={() =>
                                        setOverrides((prev) => ({
                                          ...prev,
                                          [a.id]: {
                                            ...currentOv,
                                            assigned_units: currentOv.assigned_units + 1,
                                          },
                                        }))
                                      }
                                      className="rounded border border-[var(--border-neutral)] p-1"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                    <span className="text-[var(--text-secondary)]">
                                      / {task.total_units}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="font-bold">
                                    {a.assigned_units} / {task.total_units}{t("unitsShort")} ({a.estimated_minutes}{t("minutesShort")})
                                  </span>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedReason((prev) => ({ ...prev, [a.id]: !isExpanded }))
                                  }
                                  className="inline-flex items-center gap-0.5 text-[var(--text-secondary)] underline ml-1"
                                >
                                  <span>{isExpanded ? t("hideReason") : t("whySuggested")}</span>
                                  {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                </button>
                              </div>
                            </div>

                            {isExpanded && (() => {
                              const parsed = formatSolverExplanation(a.solver_explanation, lang);
                              return (
                                <div className="rounded bg-[var(--bg-surface-muted)] p-2.5 text-[var(--text-secondary)] space-y-1.5">
                                  <div className="text-[var(--text-primary)]">{parsed.summary}</div>
                                  {parsed.alternatives.length > 0 && (
                                    <div className="pt-1 border-t border-[var(--border-neutral)]">
                                      <div className="font-semibold text-[var(--text-primary)]">
                                        {t("solverAlternativesLabel")}:
                                      </div>
                                      <ul className="list-disc pl-4 mt-0.5 space-y-0.5">
                                        {parsed.alternatives.map((alt, idx) => (
                                          <li key={idx}>{alt}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                            {isChanged && (
                              <input
                                type="text"
                                placeholder={t("adjustmentNotePlaceholder")}
                                aria-label={t("adjustmentNotePlaceholder")}
                                value={currentOv.reason}
                                onChange={(e) =>
                                  setOverrides((prev) => ({
                                    ...prev,
                                    [a.id]: {
                                      ...currentOv,
                                      reason: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full rounded border border-[var(--border-neutral)] bg-[var(--bg-surface)] px-2 py-1"
                              />
                            )}
                          </div>
                        );
                      })}

                      {taskAdditions.map((added) => (
                        <div
                          key={added.key}
                          className="rounded border border-dashed border-[var(--border-neutral)] bg-[var(--bg-surface)] p-2 type-scale-xs flex flex-wrap items-center justify-between gap-2"
                        >
                          <select
                            aria-label={t("newMemberForAria", { step: task.step_name })}
                            value={added.member_id}
                            onChange={(e) =>
                              setAddedRows((prev) =>
                                prev.map((r) => (r.key === added.key ? { ...r, member_id: e.target.value } : r)),
                              )
                            }
                            className="rounded border border-[var(--border-neutral)] bg-[var(--bg-surface)] px-2 py-1 font-bold"
                          >
                            {members.map((m) => (
                              <option key={m.id} value={m.id}>
                                {memberResourceLabel(m, task.required_skill, task.required_tools || [])}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={added.assigned_units <= 0}
                              onClick={() =>
                                setAddedRows((prev) =>
                                  prev.map((r) =>
                                    r.key === added.key
                                      ? { ...r, assigned_units: Math.max(0, r.assigned_units - 1) }
                                      : r,
                                  ),
                                )
                              }
                              className="rounded border border-[var(--border-neutral)] p-1 disabled:opacity-40"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              value={added.assigned_units}
                              onChange={(e) => {
                                const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                setAddedRows((prev) =>
                                  prev.map((r) => (r.key === added.key ? { ...r, assigned_units: val } : r)),
                                );
                              }}
                              className="w-14 text-center rounded border border-[var(--border-neutral)] px-1 py-0.5 font-bold"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setAddedRows((prev) =>
                                  prev.map((r) =>
                                    r.key === added.key ? { ...r, assigned_units: r.assigned_units + 1 } : r,
                                  ),
                                )
                              }
                              className="rounded border border-[var(--border-neutral)] p-1"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <span className="text-[var(--text-secondary)]">/ {task.total_units}</span>
                            <button
                              type="button"
                              onClick={() => setAddedRows((prev) => prev.filter((r) => r.key !== added.key))}
                              className="ml-2 text-[var(--status-danger)] underline"
                            >
                              {t("remove")}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {["DRAFT", "COUNTER_OFFER_SENT", "NEGOTIATING"].includes(orderDetail.order.status) && (
            <SupplierAndCounterOfferPanel
              orderId={orderDetail.order.id}
              leaderId={leaderId}
              orderStatus={orderDetail.order.status}
              sentCounterOffer={orderDetail.sent_counter_offer}
              materials={materials}
              recommendation={String(pricingInfo?.recommendation || "")}
              buyerOffer={orderDetail.order.offered_price_per_unit_inr}
              mvpPrice={
                pricingInfo?.minimum_viable_price_per_unit_inr != null
                  ? Number(pricingInfo.minimum_viable_price_per_unit_inr)
                  : null
              }
              onCounterOfferSent={() => refresh(t("counterOfferSentToast"))}
            />
          )}

          {(orderDetail.blockers || []).filter((b) => b.status === "OPEN").length > 0 && (
            <div className="space-y-2">
              <div className="type-scale-xs uppercase text-[var(--status-danger)] font-bold">
                {t("openBlockersRecovery")}
              </div>
              {(orderDetail.blockers || [])
                .filter((b) => b.status === "OPEN")
                .map((b) => (
                  <div
                    key={b.id}
                    className="rounded border border-[var(--status-danger)] bg-[var(--status-danger-bg)] p-2.5 type-scale-xs space-y-2"
                  >
                    <div className="font-bold">
                      {tData(b.reason)} ({t("unitsRemaining", { count: b.remaining_units })})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {b.options.map((opt, idx) => {
                        const letter = idx === 0 ? "A" : "B";
                        return (
                          <Button
                            key={opt.id}
                            variant="approvalGate"
                            onClick={() =>
                              runAction(async () => {
                                await apiFetch(`/api/leader/blockers/${b.id}/approve-recovery`, {
                                  method: "POST",
                                  body: JSON.stringify({
                                    leader_id: leaderId,
                                    recovery_option_id: opt.id,
                                  }),
                                });
                              }, t("recoveryOptionApproved", { letter }))
                            }
                          >
                            {t("approveOption", { letter, summary: tData(opt.summary) })}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          )}

          {orderDetail.assignments.filter((a) => a.status !== "OVERRIDDEN" && a.status !== "REASSIGNED").length > 0 &&
            [
              "ALLOCATION_APPROVED",
              "IN_PRODUCTION",
              "QC_PENDING",
              "QC_CLEARED",
              "PAYOUT_PENDING",
              "PAYOUT_APPROVED",
              "DISPUTED",
              "DISBURSED",
            ].includes(orderDetail.order.status) && (
              <SideBySideQCQueue
                orderId={orderDetail.order.id}
                leaderId={leaderId}
                members={members}
                tasks={orderDetail.tasks}
                qualityRotation={orderDetail.quality_rotation}
                assignments={orderDetail.assignments.filter(
                  (a) => a.status !== "OVERRIDDEN" && a.status !== "REASSIGNED",
                )}
                qcChecks={orderDetail.qc_checks}
                rubric={orderDetail.rubric}
                onRecorded={() => refresh(t("qualityDecisionRecorded"))}
              />
            )}
        </fieldset>
      )}
    </Card>
  );
}
