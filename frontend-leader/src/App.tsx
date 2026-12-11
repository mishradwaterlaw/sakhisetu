import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bell,
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronRight,
  CircleDollarSign,
  Factory,
  House,
  Languages,
  LayoutGrid,
  Menu,
  MessageSquare,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Store,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { apiFetch } from "./api";
import { LANGUAGES, type Language, type TranslationKey, useI18n } from "./i18n";
import { type DashboardData, type Order, type Page, initials, money } from "./workspace";
import { Overview } from "./components/Overview";
import { Orders } from "./components/Orders";
import { Communications } from "./components/Communications";
import { CafeView } from "./components/CafeView";
import {
  AgentTracesPanel,
  BankSummaryPanel,
  ImpactMetricWidget,
  LiveMemberTrackingTable,
  ManualOrderForm,
} from "./components/LeaderPanels";
import { MemberView } from "./components/MemberView";
import { StatusBadge } from "./components/StatusBadge";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "./components/ui/dialog";
import { Toast, ToastProvider, ToastViewport } from "./components/ui/tabs-toast";

const sections: { id: Page; titleKey: TranslationKey; icon: LucideIcon }[] = [
  { id: "dashboard", titleKey: "navDashboard", icon: LayoutGrid },
  { id: "orders", titleKey: "navOrders", icon: Package },
  { id: "production", titleKey: "navProduction", icon: Factory },
  { id: "members", titleKey: "navMembers", icon: Users },
  { id: "communications", titleKey: "navCommunications", icon: MessageSquare },
  { id: "payouts", titleKey: "navPayouts", icon: Wallet },
  { id: "insights", titleKey: "navInsights", icon: ChartNoAxesColumnIncreasing },
  { id: "cafe", titleKey: "navCafe", icon: Store },
];
function routeFromHash() {
  const [page, id] = window.location.hash.slice(1).split("/");
  return { page: sections.find((item) => item.id === page)?.id || ("dashboard" as Page), id: id || null };
}

export default function App() {
  const { lang, setLang, t, tData } = useI18n();
  const [route, setRoute] = useState(routeFromHash);
  const [dash, setDash] = useState<DashboardData | null>(null);
  const [leaderId, setLeaderId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("sakhi.sidebar.collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmBatch, setConfirmBatch] = useState<string | null>(null);
  const [orderSearchVersion, setOrderSearchVersion] = useState(0);
  const generation = useRef(0);
  const page = route.page;
  const currentSection = sections.find((item) => item.id === page)!;
  const shgId = dash?.shg.id;
  const load = useCallback(async (knownId?: string) => {
    const request = ++generation.current;
    setLoading(true);
    setError("");
    try {
      let id = knownId;
      if (!id) {
        const boot = await apiFetch<{ shg_id: string; leader_id: string }>("/api/bootstrap", {
          method: "POST",
        });
        if (request !== generation.current) return;
        id = boot.shg_id;
        setLeaderId(boot.leader_id);
      }
      const result = await apiFetch<DashboardData>(`/api/leader/shgs/${id}/dashboard`);
      if (request === generation.current) setDash(result);
    } catch (err) {
      if (request === generation.current)
        setError(err instanceof Error ? err.message : t("couldNotLoadWorkspace"));
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load]);
  useEffect(() => {
    function hashChanged() {
      setRoute(routeFromHash());
    }
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuery("");
        setSearchOpen((open) => !open);
      }
    }
    window.addEventListener("hashchange", hashChanged);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("hashchange", hashChanged);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  useEffect(() => {
    document.title = t(currentSection.titleKey) + " · SakhiSetu";
  }, [currentSection.titleKey, lang, t]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  function navigate(target: Page, id?: string) {
    window.location.hash = target + (id ? "/" + id : "");
    setMenuOpen(false);
    setSearchOpen(false);
  }
  function afterChange(message?: string) {
    if (message) setToast(message);
    void load(shgId);
  }
  async function mutate(action: () => Promise<unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      afterChange(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("actionFailed"));
    } finally {
      setBusy(false);
    }
  }
  const selectOrder = (order: Order) => navigate("orders", order.id);
  const leader = dash?.members.find((member) => member.id === leaderId);
  const attention = new Set(
    [...(dash?.unrouted_messages || []), ...(dash?.quarantined_messages || [])].map((m) => m.id),
  ).size;
  const term = query.trim().toLowerCase();
  const navMatches = sections.filter((section) => t(section.titleKey).toLowerCase().includes(term));
  const orderMatches =
    dash?.orders
      .filter((o) =>
        [o.order_code, o.product_name, o.buyer_name].some((x) => x?.toLowerCase().includes(term)),
      )
      .slice(0, 8) || [];
  const memberMatches = dash?.members.filter((m) => m.name.toLowerCase().includes(term)).slice(0, 8) || [];
  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("sakhi.sidebar.collapsed", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }
  const renderNav = (collapsible: boolean) => (
    <>
      <div className="sidebar-head">
        <a className="brand" href="#dashboard" title="SakhiSetu" onClick={() => setMenuOpen(false)}>
          <img src="/lotus.svg" alt="" width="43" height="39" />
          <span>
            <strong>SakhiSetu</strong>
            <small>{t("tagline")}</small>
          </span>
        </a>
        {collapsible && (
          <button
            type="button"
            className="icon-button sidebar-toggle"
            aria-label={sidebarCollapsed ? t("expandSidebar") : t("collapseSidebar")}
            title={sidebarCollapsed ? t("expandSidebar") : t("collapseSidebar")}
            onClick={toggleSidebar}
          >
            {sidebarCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
        )}
      </div>
      <nav aria-label="Main navigation">
        {sections.map(({ id, titleKey, icon: Icon }, index) => (
          <div key={id}>
            {index === 0 && <span className="nav-label">{t("workspace")}</span>}
            {id === "cafe" && <span className="nav-label secondary">{t("assistedServices")}</span>}
            <a
              href={"#" + id}
              aria-current={id === page ? "page" : undefined}
              aria-label={t(titleKey)}
              title={collapsible && sidebarCollapsed ? t(titleKey) : undefined}
              onClick={() => setMenuOpen(false)}
            >
              <Icon />
              <span className="nav-text">{t(titleKey)}</span>
              {id === "communications" && attention > 0 && <span className="nav-count">{attention}</span>}
            </a>
          </div>
        ))}
      </nav>
      <div className="group-card" title={collapsible && sidebarCollapsed ? (dash?.shg.name ? tData(dash.shg.name) : t("groupWorkspace")) : undefined}>
        <span className="group-icon">
          <House />
        </span>
        <div>
          <strong>{dash?.shg.name ? tData(dash.shg.name) : t("groupWorkspace")}</strong>
          <small>{dash?.shg.village ? tData(dash.shg.village) : t("leaderDesk")}</small>
        </div>
      </div>
    </>
  );
  return (
    <ToastProvider>
      <div className="workspace-shell" data-collapsed={sidebarCollapsed ? "true" : "false"}>
        <a
          className="skip-link"
          href="#main-content"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById("main-content")?.focus();
          }}
        >
          {t("skipToContent")}
        </a>
        <aside className="sidebar">{renderNav(true)}</aside>
        <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
          <DialogContent className="mobile-sheet">
            <DialogTitle className="sr-only">{t("workspace")}</DialogTitle>
            <DialogDescription className="sr-only">{t("workspace")}</DialogDescription>
            {renderNav(false)}
          </DialogContent>
        </Dialog>
        <div className="workspace-main">
          <header className="topbar">
            <button
              className="icon-button mobile-menu"
              aria-label={t("openNavigation")}
              onClick={() => setMenuOpen(true)}
            >
              <Menu />
            </button>
            <div className="breadcrumb">
              <span>{t("workspace")}</span>
              <ChevronRight />
              {t(currentSection.titleKey)}
            </div>
            <button
              aria-label={t("searchWorkspace")}
              className="global-search"
              onClick={() => {
                setQuery("");
                setSearchOpen(true);
              }}
            >
              <Search />
              <span>{t("searchWorkspace")}</span>
              <kbd>⌘ K</kbd>
            </button>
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
            <button
              className="icon-button bell"
              aria-label={`${t("navCommunications")} (${attention})`}
              onClick={() => navigate("communications")}
            >
              <Bell />
              {attention > 0 && <i />}
            </button>
            <div className="profile">
              <span className="avatar profile-avatar">{initials(leader?.name || t("groupLeader"))}</span>
              <div>
                <strong>{leader?.name ? tData(leader.name) : t("groupLeader")}</strong>
                <small>{t("groupLeader")}</small>
              </div>
            </div>
          </header>
          <main id="main-content" tabIndex={-1} className="content">
            {error && (
              <div className="error-box" role="alert">
                <AlertCircle size={18} />
                <span>{error}</span>
                <Button disabled={loading} onClick={() => load(shgId)}>
                  {t("retryConnection")}
                </Button>
              </div>
            )}
            {!dash ? (
              <div className="page-stack">
                <section className="welcome">
                  <div className="welcome-copy">
                    <div className="welcome-date">{t("leaderDesk")}</div>
                    <h1>{t(currentSection.titleKey)}</h1>
                    <p>
                      {loading
                        ? t("loadingWorkspace")
                        : t("connectLedger")}
                    </p>
                  </div>
                  <img className="workshop-art" src="/textile-workshop.webp" alt="" />
                </section>
                {loading && (
                  <div className="metrics-grid" aria-busy="true">
                    {[1, 2, 3, 4].map((i) => (
                      <Card key={i} className="skeleton-card" />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                {page === "dashboard" && (
                  <Overview
                    dash={dash}
                    leaderName={leader?.name || ""}
                    navigate={navigate}
                    create={() => setCreateOpen(true)}
                    selectOrder={selectOrder}
                  />
                )}
                {page === "orders" && (
                  <Orders
                    key={orderSearchVersion}
                    dash={dash}
                    leaderId={leaderId}
                    selectedId={route.id}
                    selectOrder={selectOrder}
                    create={() => setCreateOpen(true)}
                    busy={busy}
                    onChange={afterChange}
                    simulate={() =>
                      mutate(
                        () =>
                          apiFetch("/api/webhooks/whatsapp", {
                            method: "POST",
                            body: JSON.stringify({
                              shg_id: shgId,
                              sender_phone: "+919900000099",
                              text: "New order: 40 Cotton Tote Bag pieces at Rs 185 per piece, due in 12 days",
                            }),
                          }),
                        t("simulatedOrderToast"),
                      )
                    }
                  />
                )}
                {page === "communications" && (
                  <Communications
                    key={route.id}
                    initialId={route.id}
                    orders={dash.orders}
                    shgId={dash.shg.id}
                    leaderId={leaderId}
                    openOrder={(id) => navigate("orders", id)}
                    onChange={afterChange}
                  />
                )}
                {page === "production" && (
                  <div className="page-stack">
                    <div className="page-heading">
                      <div>
                        <h1>{t("navProduction")}</h1>
                        <p>{t("productionSubtitle")}</p>
                      </div>
                    </div>
                    <LiveMemberTrackingTable rows={dash.member_live_status} />
                    <Card>
                      <div className="panel-heading">
                        <h2>
                          <AlertCircle />
                          {t("openBlockers")}
                        </h2>
                      </div>
                      {dash.open_blockers.length ? (
                        dash.open_blockers.map((b) => (
                          <button
                            key={b.id}
                            onClick={() => navigate("orders", b.order_id)}
                            className="data-row"
                          >
                            <span>{tData(b.reason)}</span>
                            <small>{t("unitsRemaining", { count: b.remaining_units })}</small>
                            <ChevronRight />
                          </button>
                        ))
                      ) : (
                        <p className="quiet">{t("noOpenBlockers")}</p>
                      )}
                    </Card>
                  </div>
                )}
                {page === "members" && (
                  <MemberView
                    dash={dash}
                    leaderId={leaderId}
                    selectedId={route.id}
                    onRegistered={(id) => {
                      navigate("members", id);
                      afterChange(t("memberRegistered"));
                    }}
                  />
                )}
                {page === "cafe" && (
                  <div className="page-stack">
                    <div className="page-heading">
                      <div>
                        <h1>{t("navCafe")}</h1>
                        <p>{t("cafeSubtitle")}</p>
                      </div>
                    </div>
                    <CafeView shgId={dash.shg.id} onSubmitted={() => afterChange()} />
                  </div>
                )}
                {page === "payouts" && (
                  <div className="page-stack">
                    <div className="page-heading">
                      <div>
                        <h1>{t("navPayouts")}</h1>
                        <p>{t("payoutsSubtitle")}</p>
                      </div>
                    </div>
                    {dash.orders.filter((o) => o.status === "QC_CLEARED" || o.status === "QC_PASSED" || o.status === "ALLOCATION_APPROVED").length > 0 && (
                      <Card>
                        <div className="panel-heading">
                          <h2>
                            <Package />
                            Ready to Initiate Payout
                          </h2>
                        </div>
                        {dash.orders
                          .filter((o) => o.status === "QC_CLEARED" || o.status === "QC_PASSED" || o.status === "ALLOCATION_APPROVED")
                          .map((o) => (
                            <div key={o.id} className="payout-row">
                              <div>
                                <b>{o.order_code}</b> <StatusBadge status={o.status} />
                                <p>
                                  {o.product_name ? tData(o.product_name) : ""} · {o.quantity} units
                                </p>
                              </div>
                              <Button
                                variant="approvalGate"
                                disabled={busy}
                                onClick={() =>
                                  mutate(
                                    () =>
                                      apiFetch(`/api/leader/orders/${o.id}/payouts/initiate`, {
                                        method: "POST",
                                      }),
                                    `Payout batch initiated for ${o.order_code}.`,
                                  )
                                }
                              >
                                Initiate Payout Batch
                              </Button>
                            </div>
                          ))}
                      </Card>
                    )}
                    <Card>
                      <div className="panel-heading">
                        <h2>
                          <Wallet />
                          {t("payoutBatches")}
                        </h2>
                      </div>
                      {dash.payout_batches.length === 0 ? (
                        <div className="empty">
                          <Wallet />
                          <h3>{t("noPayoutBatchesYet")}</h3>
                          <p>{t("noPayoutBatchesDesc")}</p>
                        </div>
                      ) : (
                        dash.payout_batches.map((b) => (
                          <div key={b.id} className="payout-row">
                            <div>
                              <b>{money(b.total_amount_inr)}</b> <StatusBadge status={b.status} />
                              <p>
                                {b.breakdown_snapshot
                                  .map((x) => tData(x.member_name) + " · " + money(x.amount_inr))
                                  .join(" / ")}
                              </p>
                            </div>
                            {b.status === "PAYOUT_APPROVED" && (
                              <Button variant="approvalGate" onClick={() => setConfirmBatch(b.id)}>
                                {t("evaluateContestWindow")}
                              </Button>
                            )}
                          </div>
                        ))
                      )}
                    </Card>
                  </div>
                )}
                {page === "insights" && (
                  <div className="page-stack">
                    <div className="page-heading">
                      <div>
                        <h1>{t("navInsights")}</h1>
                        <p>{t("insightsSubtitle")}</p>
                      </div>
                    </div>
                    <ImpactMetricWidget
                      underpricingCaughtInr={dash.impact_metrics.underpricing_caught_inr}
                      recoveryActionsResolved={dash.impact_metrics.recovery_actions_resolved}
                    />
                    <Card>
                      <div className="panel-heading">
                        <h2>
                          <CircleDollarSign />
                          {t("operatingCost")}
                        </h2>
                      </div>
                      <p className="quiet">{dash.usage_summary.period_ym}</p>
                      <strong className="large-value">{money(dash.usage_summary.total_cost_inr)}</strong>
                    </Card>
                    <BankSummaryPanel shgId={dash.shg.id} leaderId={leaderId} />
                    <AgentTracesPanel shgId={dash.shg.id} />
                  </div>
                )}
              </>
            )}
          </main>
        </div>
        <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
          <DialogContent className="search-dialog">
            <DialogTitle>{t("searchWorkspace")}</DialogTitle>
            <DialogDescription className="sr-only">{t("searchPagesPlaceholder")}</DialogDescription>
            <div className="search-field">
              <Search />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("searchPagesPlaceholder")}
                aria-label={t("searchWorkspace")}
              />
            </div>
            <div className="search-results">
              {navMatches.map(({ id, titleKey, icon: Icon }) => (
                <button key={id} onClick={() => navigate(id)}>
                  <Icon />
                  <span>{t(titleKey)}</span>
                  <ChevronRight />
                </button>
              ))}
              {orderMatches.map((o) => (
                <button
                  key={o.id}
                  onClick={() => {
                    setOrderSearchVersion((v) => v + 1);
                    selectOrder(o);
                  }}
                >
                  <Package />
                  <span>
                    {o.order_code}
                    <small>{tData(o.product_name)}</small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
              {memberMatches.map((m) => (
                <button key={m.id} onClick={() => navigate("members", m.id)}>
                  <Users />
                  <span>
                    {tData(m.name)}
                    <small>{t("memberRecord")}</small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
              {!navMatches.length && !orderMatches.length && !memberMatches.length && (
                <p className="quiet">{t("noResultsFor", { query })}</p>
              )}
            </div>
          </DialogContent>
        </Dialog>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent>
            <DialogTitle>{t("createOrder")}</DialogTitle>
            <DialogDescription>{t("createOrderDesc")}</DialogDescription>
            {dash && (
              <ManualOrderForm
                shgId={dash.shg.id}
                leaderId={leaderId}
                buyers={dash.buyers}
                products={dash.products}
                onCreated={(id) => {
                  setCreateOpen(false);
                  setOrderSearchVersion((v) => v + 1);
                  navigate("orders", id);
                  afterChange(t("createDraftOrder"));
                }}
              />
            )}
          </DialogContent>
        </Dialog>
        <Dialog open={!!confirmBatch} onOpenChange={(open) => !open && setConfirmBatch(null)}>
          <DialogContent>
            <DialogTitle>{t("evaluateWindowTitle")}</DialogTitle>
            <DialogDescription>{t("evaluateWindowDesc")}</DialogDescription>
            <div className="dialog-actions">
              <DialogClose asChild>
                <Button>{t("cancel")}</Button>
              </DialogClose>
              <Button
                variant="approvalGate"
                onClick={() => {
                  const id = confirmBatch;
                  setConfirmBatch(null);
                  mutate(
                    () => apiFetch(`/api/leader/payouts/${id}/evaluate-window`, { method: "POST" }),
                    t("evaluateWindowBtn"),
                  );
                }}
              >
                {t("evaluateWindowBtn")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        <Toast open={!!toast} onOpenChange={(open) => !open && setToast("")}>
          <span className="toast-inner">
            <Check size={16} />
            {toast}
          </span>
        </Toast>
        <ToastViewport />
      </div>
    </ToastProvider>
  );
}
