import { useEffect, useState } from "react";
import {
  Archive,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Factory,
  ListFilter,
  Package,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { localeTag, useI18n, type TranslationKey } from "../i18n";
import { dateLabel, filters, stage, type DashboardData, type Order, type OrderFilter } from "../workspace";
import { StatusBadge } from "./StatusBadge";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { OrderReview } from "./OrderReview";
import { Metric } from "./Metric";

const filterLabelKeys: Record<OrderFilter, TranslationKey> = {
  "All orders": "filterAllOrders",
  Draft: "filterDraft",
  Planning: "filterPlanning",
  Production: "filterProduction",
  Quality: "filterQuality",
};

export function OrdersTable({
  orders,
  selectOrder,
  selected,
}: {
  orders: Order[];
  selectOrder: (order: Order) => void;
  selected?: string;
}) {
  const { lang, t, tData } = useI18n();
  const locale = localeTag(lang);
  return (
    <Table className="orders-table">
      <TableHeader>
        <TableRow>
          <TableHead>{t("colOrder")}</TableHead>
          <TableHead>{t("colQuantity")}</TableHead>
          <TableHead>{t("colDueDate")}</TableHead>
          <TableHead>{t("colStatus")}</TableHead>
          <TableHead>
            <span className="sr-only">{t("orderDetails")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <tbody>
        {orders.map((order) => (
          <TableRow key={order.id} data-selected={order.id === selected} onClick={() => selectOrder(order)}>
            <TableCell>
              <button
                className="order-link"
                onClick={(e) => {
                  e.stopPropagation();
                  selectOrder(order);
                }}
              >
                <span className="order-icon">
                  <Package />
                </span>
                <span>
                  <b>{order.order_code}</b>
                  <small>{tData(order.product_name) || tData(order.buyer_name) || t("productionOrder")}</small>
                </span>
              </button>
            </TableCell>
            <TableCell>{t("unitsCount", { count: order.quantity })}</TableCell>
            <TableCell>{dateLabel(order.due_date, locale, t("unscheduled"))}</TableCell>
            <TableCell>
              <StatusBadge status={order.status} />
            </TableCell>
            <TableCell>
              <ChevronRight size={14} />
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}
export function Orders({
  dash,
  leaderId,
  selectedId,
  selectOrder,
  create,
  simulate,
  busy,
  onChange,
}: {
  dash: DashboardData;
  leaderId: string;
  selectedId: string | null;
  selectOrder: (order: Order) => void;
  create: () => void;
  simulate: () => void;
  busy: boolean;
  onChange: (message?: string) => void;
}) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<OrderFilter>("All orders");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const visible = dash.orders.filter(
    (order) =>
      (filter === "All orders" || stage(order.status) === filter) &&
      [order.order_code, order.product_name, order.buyer_name].some((value) =>
        value?.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  if (sort === "due") visible.sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  const selected = visible.find((order) => order.id === selectedId) || visible[0];
  useEffect(() => {
    if (selectedId && selected?.id === selectedId && window.matchMedia("(max-width: 1319px)").matches) {
      document.getElementById("order-review")?.focus();
    }
  }, [selectedId, selected?.id]);
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <h1>{t("navOrders")}</h1>
          <p>{t("ordersSubtitle")}</p>
        </div>
        <Button variant="primary" onClick={create}>
          <Plus size={16} />
          {t("createOrder")}
        </Button>
      </div>
      <div className="metrics-grid">
        <Metric
          icon={Package}
          label={t("totalOrders")}
          tone="rose"
          value={dash.orders.length}
          detail={t("acrossYourGroup")}
        />
        <Metric
          icon={Archive}
          label={t("draftReviewMetric")}
          tone="amber"
          value={dash.orders.filter((o) => stage(o.status) === "Draft").length}
          detail={t("awaitingConfirmation")}
        />
        <Metric
          icon={Factory}
          label={t("inProductionMetric")}
          tone="sage"
          value={dash.orders.filter((o) => stage(o.status) === "Production").length}
          detail={t("workAllocated")}
        />
        <Metric
          icon={ClipboardCheck}
          label={t("qualityReviewMetric")}
          tone="lavender"
          value={dash.orders.filter((o) => o.status === "QC_PENDING").length}
          detail={t("awaitingQcClearance")}
        />
      </div>
      <div className="orders-split">
        <Card className="table-card">
          <div className="panel-heading">
            <h2>
              <Package />
              {t("orderRegister")}
            </h2>
            <button className="text-button" onClick={simulate} disabled={busy}>
              <Sparkles />
              {t("simulateBuyerOrder")}
            </button>
          </div>
          <div className="table-tools">
            <div className="search-field">
              <Search />
              <input
                placeholder={t("searchOrdersPlaceholder")}
                aria-label={t("searchOrdersPlaceholder")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <label className="select-box">
              <ListFilter />
              <select aria-label={t("colDueDate")} value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="recent">{t("mostRecent")}</option>
                <option value="due">{t("dueDate")}</option>
              </select>
              <ChevronDown />
            </label>
          </div>
          <div className="filter-row" aria-label={t("filterAllOrders")}>
            {filters.map((item) => (
              <button key={item} aria-pressed={item === filter} onClick={() => setFilter(item)}>
                {t(filterLabelKeys[item])}
              </button>
            ))}
          </div>
          {visible.length ? (
            <OrdersTable orders={visible} selectOrder={selectOrder} selected={selected?.id} />
          ) : (
            <div className="empty">
              <Package />
              <h3>{t("noMatchingOrders")}</h3>
              <p>{t("tryDifferentFilter")}</p>
            </div>
          )}
        </Card>
        {selected && (
          <OrderReview
            key={selected.id}
            order={selected}
            leaderId={leaderId}
            materials={dash.materials}
            members={dash.members}
            onChange={onChange}
          />
        )}
      </div>
    </div>
  );
}
