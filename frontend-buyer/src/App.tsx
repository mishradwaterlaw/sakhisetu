import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCheck,
  ChevronRight,
  ClipboardList,
  Flag,
  Languages,
  Package,
  Search,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { LANGUAGES, localeTag, type BuyerTranslationKey, type Language, useI18n } from "./i18n";

const statusKeys: Record<string, BuyerTranslationKey> = {
  DRAFT: "statusDRAFT",
  CONFIRMED: "statusCONFIRMED",
  COUNTER_OFFER_SENT: "statusCOUNTER_OFFER_SENT",
  NEGOTIATING: "statusNEGOTIATING",
  PRICING_APPROVED: "statusPRICING_APPROVED",
  ALLOCATION_PROPOSED: "statusALLOCATION_PROPOSED",
  ALLOCATION_APPROVED: "statusALLOCATION_APPROVED",
  IN_PRODUCTION: "statusIN_PRODUCTION",
  QC_PENDING: "statusQC_PENDING",
  QC_CLEARED: "statusQC_CLEARED",
  PAYOUT_PENDING: "statusPAYOUT_PENDING",
  PAYOUT_APPROVED: "statusPAYOUT_APPROVED",
  DISPUTED: "statusDISPUTED",
  DECLINED: "statusDECLINED",
  DISBURSED: "statusDISBURSED",
};

interface BuyerOrderSummary {
  order_id: string;
  order_code: string;
  shg_name: string;
  status: string;
  quantity: number;
  due_date: string | null;
  agreed_price_per_unit_inr: number | null;
  rubric_disagreement_risk: boolean;
  total_tasks: number;
  completed_tasks: number;
  group_qc_passed_units: number;
  group_qc_flagged_units: number;
  pricing_breakdown?: {
    material_cost_inr: number;
    labour_cost_inr: number;
    overhead_inr: number;
    margin_inr: number;
    minimum_viable_price_per_unit_inr: number;
    buyer_offer_per_unit_inr: number | null;
    recommendation: string;
  } | null;
}
async function read<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(data?.detail || `Unable to load orders (HTTP ${response.status}).`);
  return data;
}
export default function App() {
  const { lang, setLang, t, tData } = useI18n();
  const locale = localeTag(lang);
  const [orders, setOrders] = useState<BuyerOrderSummary[]>([]);
  const [buyerPartyId, setBuyerPartyId] = useState("");
  const [revisedOffers, setRevisedOffers] = useState<Record<string, string>>({});
  const [offerMsg, setOfferMsg] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [term, setTerm] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    read<{ buyer_party_id: string }>("/api/bootstrap", { method: "POST" })
      .then((boot) => {
        if (active) setBuyerPartyId(boot.buyer_party_id);
        return read<{ orders: BuyerOrderSummary[] }>("/api/buyer/orders", {
          headers: { "X-Buyer-Party-Id": boot.buyer_party_id },
        });
      })
      .then((data) => {
        if (active) setOrders(data.orders);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [revision]);
  const visible = orders.filter((o) =>
    (o.order_code + " " + o.shg_name).toLowerCase().includes(term.trim().toLowerCase()),
  );
  return (
    <div>
      <header className="buyer-header">
        <div className="buyer-frame">
          <a href="./" className="brand">
            <img src="/lotus.svg" alt="" />
            <span>
              <strong>SakhiSetu</strong>
              <small>{t("tagline")}</small>
            </span>
          </a>
          <div className="buyer-header-right">
            <label className="lang-switch">
              <Languages />
              <select
                aria-label={t("languageLabel")}
                value={lang}
                onChange={(e) => setLang(e.target.value as Language)}
              >
                {LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeLabel}
                  </option>
                ))}
              </select>
            </label>
            <span className="portal-label">
              <ShoppingBag size={16} />
              {t("buyerPortal")}
            </span>
          </div>
        </div>
      </header>
      <main className="buyer-frame">
        <div className="buyer-crumb">
          {t("buyerWorkspace")} <ChevronRight size={13} /> <b>{t("orders")}</b>
        </div>
        <div className="buyer-title">
          <div>
            <h1>{t("orderProgress")}</h1>
            <p>{t("orderProgressDesc")}</p>
          </div>
          <label className="buyer-search">
            <Search size={16} />
            <input
              aria-label={t("searchOrdersAria")}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder={t("searchOrdersPlaceholder")}
            />
          </label>
        </div>
        {loading ? (
          <div className="buyer-state" aria-busy="true">
            {t("loadingOrders")}
          </div>
        ) : error ? (
          <div className="buyer-state" role="alert">
            <AlertCircle />
            {error}
            <button onClick={() => setRevision((v) => v + 1)}>{t("retry")}</button>
          </div>
        ) : (
          <>
            <div className="summary-grid">
              {[
                { label: t("totalOrders"), value: orders.length, icon: Package, tone: "rose" },
                {
                  label: t("unitsOrdered"),
                  value: orders.reduce((sum, o) => sum + o.quantity, 0),
                  icon: Truck,
                  tone: "amber",
                },
                {
                  label: t("unitsPassedQc"),
                  value: orders.reduce((sum, o) => sum + o.group_qc_passed_units, 0),
                  icon: CheckCheck,
                  tone: "sage",
                },
              ].map(({ label, value, icon: Icon, tone }) => (
                <div className="summary-card" key={label}>
                  <span className={"tile " + tone}>
                    <Icon size={19} />
                  </span>
                  <div>
                    <small>{label}</small>
                    <strong>{value.toLocaleString("en-IN")}</strong>
                  </div>
                </div>
              ))}
            </div>
            <h2 className="list-title">
              <ClipboardList size={20} />
              {t("yourOrders")} <span>{visible.length}</span>
            </h2>
            {visible.length === 0 ? (
              <div className="buyer-state">
                <Package />
                <strong>{orders.length ? t("noMatchingOrders") : t("noOrdersYet")}</strong>
                <p>
                  {orders.length
                    ? t("tryAnotherOrder")
                    : t("ordersAppearHere")}
                </p>
              </div>
            ) : (
              visible.map((o) => {
                const pct = o.total_tasks
                  ? Math.min(100, Math.round((o.completed_tasks / o.total_tasks) * 100))
                  : 0;
                return (
                  <article className="buyer-order" key={o.order_id}>
                    <div className="order-heading">
                      <span className="tile rose">
                        <Package size={20} />
                      </span>
                      <div>
                        <h3>{o.order_code}</h3>
                        <p>{tData(o.shg_name)}</p>
                      </div>
                      <span className="buyer-status">
                        {statusKeys[o.status]
                          ? t(statusKeys[o.status])
                          : o.status.charAt(0) + o.status.slice(1).toLowerCase().replaceAll("_", " ")}
                      </span>
                    </div>
                    <dl className="facts">
                      <div>
                        <dt>{t("quantity")}</dt>
                        <dd>{t("unitsLabel", { count: o.quantity })}</dd>
                      </div>
                      <div>
                        <dt>{t("agreedUnitPrice")}</dt>
                        <dd>
                          {o.agreed_price_per_unit_inr == null
                            ? t("pending")
                            : "₹" + o.agreed_price_per_unit_inr.toLocaleString("en-IN")}
                        </dd>
                      </div>
                      <div>
                        <dt>{t("dueDate")}</dt>
                        <dd>
                          {o.due_date
                            ? new Date(o.due_date).toLocaleDateString(locale, {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : t("unscheduled")}
                        </dd>
                      </div>
                    </dl>
                    <div className="progress-header">
                      <span>{t("milestoneProgress")}</span>
                      <strong>
                        {t("stagesProgress", { done: o.completed_tasks, total: o.total_tasks })}
                      </strong>
                    </div>
                    <progress value={pct} max="100" aria-label={t("milestoneProgress")}>
                      {pct}%
                    </progress>
                    <div className="quality-row">
                      <span>
                        <CheckCheck />
                        {t("unitsPassed", { count: o.group_qc_passed_units })}
                      </span>
                      <span>
                        <Flag />
                        {t("unitsFlagged", { count: o.group_qc_flagged_units })}
                      </span>
                      {Boolean(o.rubric_disagreement_risk) && (
                        <span>
                          <AlertCircle />
                          {t("qualityCriteriaReview")}
                        </span>
                      )}
                    </div>
                    {o.pricing_breakdown && o.pricing_breakdown.recommendation !== "INSUFFICIENT_DATA" && (
                      <div style={{ marginTop: "0.75rem", padding: "0.65rem 0.85rem", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: "0.82rem" }}>
                        <strong>{t("transparentBreakdown", { mvp: o.pricing_breakdown.minimum_viable_price_per_unit_inr })}</strong>{" "}
                        {t("material")} ₹{o.pricing_breakdown.material_cost_inr} · {t("labour")} ₹{o.pricing_breakdown.labour_cost_inr} · {t("overhead")} ₹{o.pricing_breakdown.overhead_inr} · {t("shgMargin")} ₹{o.pricing_breakdown.margin_inr}
                      </div>
                    )}
                    {(o.status === "COUNTER_OFFER_SENT" || o.status === "NEGOTIATING") && (
                      <form
                        style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const priceVal = Number(revisedOffers[o.order_id]);
                          if (!Number.isFinite(priceVal) || priceVal <= 0) return;
                          try {
                            await read(`/api/buyer/orders/${o.order_id}/revised-offer`, {
                              method: "POST",
                              headers: {
                                "Content-Type": "application/json",
                                "X-Buyer-Party-Id": buyerPartyId,
                              },
                              body: JSON.stringify({ offered_price_per_unit_inr: priceVal }),
                            });
                            setOfferMsg((prev) => ({ ...prev, [o.order_id]: t("revisedOfferSubmitted") }));
                            setRevision((v) => v + 1);
                          } catch (err: unknown) {
                            setOfferMsg((prev) => ({
                              ...prev,
                              [o.order_id]: err instanceof Error ? err.message : t("revisedOfferFailed"),
                            }));
                          }
                        }}
                      >
                        <input
                          type="number"
                          min={1}
                          step="0.5"
                          placeholder={t("revisedOfferPlaceholder")}
                          aria-label={`${t("revisedOfferPlaceholder")} ${o.order_code}`}
                          value={revisedOffers[o.order_id] ?? ""}
                          onChange={(e) => setRevisedOffers((prev) => ({ ...prev, [o.order_id]: e.target.value }))}
                          style={{ padding: "0.4rem 0.6rem", border: "1px solid #cbd5e1", borderRadius: "6px", width: "165px" }}
                        />
                        <button type="submit" style={{ padding: "0.4rem 0.85rem", borderRadius: "6px", background: "#7c2d48", color: "#fff", border: "none", fontWeight: 600, cursor: "pointer" }}>
                          {t("submitRevisedOffer")}
                        </button>
                        {offerMsg[o.order_id] && <span style={{ fontSize: "0.82rem" }}>{offerMsg[o.order_id]}</span>}
                      </form>
                    )}
                  </article>
                );
              })
            )}
          </>
        )}
      </main>
    </div>
  );
}
