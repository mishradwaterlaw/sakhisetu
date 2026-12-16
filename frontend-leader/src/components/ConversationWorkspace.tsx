import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Box,
  Check,
  ChevronRight,
  Copy,
  Info,
  Link2,
  ListChecks,
  LockKeyhole,
  MessageCircle,
  PencilLine,
  UsersRound,
  Zap,
} from "lucide-react";
import { useI18n } from "../i18n";
import { initials, type Order } from "../workspace";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { day, subtitle, time, type Conversation, type Inbox, type Timeline } from "./conversation-data";
import { useCallPreview } from "./CallPreview";
import { OnboardBuyer } from "./OnboardBuyer";

export function Avatar({
  title,
  tone = 0,
  small = false,
}: {
  title: string;
  tone?: number;
  small?: boolean;
}) {
  return (
    <span aria-hidden="true" className={`comm-avatar tone-${tone % 5}${small ? " small" : ""}`}>
      {initials(title)}
    </span>
  );
}

function Identity({ thread, data }: { thread: Conversation; data: Timeline | null }) {
  const { t, tData } = useI18n();
  return (
    <div className="comm-identity">
      <Avatar title={thread.title} />
      <div>
        <h2>{tData(thread.title)}</h2>
        <p>{subtitle(thread, data, t)}</p>
      </div>
    </div>
  );
}

export function Draft({
  storageKey,
  announcement = false,
}: {
  storageKey: string;
  announcement?: boolean;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(() => {
    try {
      return sessionStorage.getItem(storageKey) || "";
    } catch {
      return "";
    }
  });
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const hint = announcement ? t("announcementDraft") : t("replyDraft");
  function edit(text: string) {
    setValue(text);
    setCopied(false);
    try {
      if (text) sessionStorage.setItem(storageKey, text);
      else sessionStorage.removeItem(storageKey);
      setStatus("");
    } catch {
      setStatus(t("draftAvailableTab"));
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setStatus(t("draftCopied"));
    } catch {
      setStatus(t("selectDraftToCopy"));
    }
  }
  return (
    <div className={`comm-draft ${announcement ? "announcement-draft" : ""}`}>
      <div className="comm-compose">
        <span aria-hidden="true">
          <PencilLine size={18} />
        </span>
        <textarea
          rows={announcement ? 5 : 1}
          aria-label={hint}
          placeholder={announcement ? t("writeAnnouncementPlaceholder") : t("draftReplyPlaceholder")}
          value={value}
          onChange={(e) => edit(e.target.value)}
        />
        <button
          type="button"
          className="comm-copy"
          onClick={copy}
          disabled={!value.trim()}
          aria-label={t("copyDraft")}
          title={t("copyDraft")}
        >
          {copied ? <Check size={17} /> : <Copy size={17} />}
        </button>
      </div>
      <small role="status">
        <LockKeyhole size={11} />
        {status || t("privateDraftNotice")}
      </small>
    </div>
  );
}

type WorkspaceProps = {
  thread: Conversation;
  inbox: Inbox;
  leaderId: string;
  orders: Order[];
  openOrder: (id: string) => void;
  onChange: (message: string) => void;
  back: () => void;
};

function Details({
  thread,
  data,
  orders,
  openOrder,
  link,
  linking,
  linkError,
}: {
  thread: Conversation;
  data: Timeline | null;
  orders: Order[];
  openOrder: WorkspaceProps["openOrder"];
  link: (id: string) => Promise<boolean>;
  linking: boolean;
  linkError: string;
}) {
  const { t, tData } = useI18n();
  const [dialog, setDialog] = useState<"link" | "people" | "plan" | null>(null);
  const available = orders.filter((o) => !data?.orders.some((linked) => linked.id === o.id));
  const [chosen, setChosen] = useState("");
  const selectId = available.some((o) => o.id === chosen) ? chosen : available[0]?.id;
  const people = data?.participants || [];
  const linked = data?.orders || [];
  return (
    <>
      <div className="comm-context-heading">
        <Identity thread={thread} data={data} />
        <button
          className="comm-icon"
          aria-label={t("viewParticipants")}
          title={t("viewParticipants")}
          disabled={!people.length}
          onClick={() => setDialog("people")}
        >
          <Info size={18} />
        </button>
      </div>
      <section className="comm-context-section">
        <h3>
          <Box />
          {t("relatedOrders")}
        </h3>
        {linked.length ? (
          linked.map((o) => (
            <button key={o.id} onClick={() => openOrder(o.id)} className="comm-order">
              <span className="comm-order-icon">
                <Box size={20} />
              </span>
              <span>
                <strong>{o.code}</strong>
                <small>
                  {tData(o.product)} · {t("unitsCount", { count: o.quantity })}
                </small>
              </span>
              <ChevronRight size={17} />
            </button>
          ))
        ) : (
          <p>{data ? t("noOrdersYet") : t("loadingOrderDetails")}</p>
        )}
      </section>
      <section className="comm-context-section">
        <h3>
          <Zap />
          {t("quickActions")}
        </h3>
        <button
          className="comm-action"
          disabled={!linked.length}
          onClick={() => (linked.length === 1 ? openOrder(linked[0].id) : setDialog("plan"))}
        >
          <ListChecks />
          {t("reviewWorkPlan")}
        </button>
        <button
          className="comm-action"
          disabled={!available.length || !data}
          onClick={() => setDialog("link")}
        >
          <Link2 />
          {t("linkAnOrder")}
        </button>
        <button className="comm-action" disabled={!people.length} onClick={() => setDialog("people")}>
          <UsersRound />
          {t("viewParticipants")}
        </button>
      </section>
      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      >
        <DialogContent>
          <DialogTitle>
            {dialog === "people" ? t("participants") : dialog === "link" ? t("linkAnOrder") : t("chooseAnOrder")}
          </DialogTitle>
          <DialogDescription>{tData(thread.title)}</DialogDescription>
          {dialog === "people" ? (
            <ul className="comm-people">
              {people.map((name, i) => (
                <li key={i}>
                  <Avatar title={name} tone={i} small />
                  {tData(name)}
                </li>
              ))}
            </ul>
          ) : dialog === "link" ? (
            <form
              className="form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                if (selectId && (await link(selectId))) setDialog(null);
              }}
            >
              <label className="field">
                {t("groupOrder")}
                <select value={selectId || ""} onChange={(e) => setChosen(e.target.value)}>
                  {available.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.order_code} · {o.product_name ? tData(o.product_name) : t("orderFallback")}
                    </option>
                  ))}
                </select>
              </label>
              {linkError && (
                <p role="alert" className="error-box">
                  {linkError}
                </p>
              )}
              <Button variant="primary" disabled={linking || !selectId}>
                {linking ? t("linking") : t("linkOrder")}
              </Button>
            </form>
          ) : (
            <div className="comm-people">
              {linked.map((o) => (
                <Button key={o.id} onClick={() => openOrder(o.id)}>
                  {o.code}
                  <ChevronRight size={16} />
                </Button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ConversationWorkspace({
  thread,
  inbox,
  leaderId,
  orders,
  openOrder,
  onChange,
  back,
}: WorkspaceProps) {
  const { lang, t, tData } = useI18n();
  const { request, read, refresh } = inbox;
  const [data, setData] = useState<Timeline | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [older, setOlder] = useState(false);
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const pageRequest = useRef<AbortController | null>(null);
  const adjust = useRef<number | "bottom" | null>("bottom");
  const callPreview = useCallPreview();
  const deliveryLabels: Record<string, string> = {
    SANDBOX_SENT: t("sandboxWhatsapp"),
    SANDBOX_CALL_QUEUED: t("sandboxVoice"),
    READY_FOR_CAFE_PICKUP: t("cafePickupReady"),
  };
  const url = `/conversations/${thread.id}`;
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    async function load() {
      try {
        const res = await request<Timeline>(url, options);
        if (controller.signal.aborted) return;
        adjust.current = "bottom";
        setData(res);
        setError("");
        const latest = res.messages.at(-1);
        if (latest && document.visibilityState === "visible")
          await read(res.id, latest.position, controller.signal);
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      }
    }
    void load();
    function visible() {
      if (document.visibilityState === "visible") void load();
    }
    document.addEventListener("visibilitychange", visible);
    return () => {
      controller.abort();
      pageRequest.current?.abort();
      document.removeEventListener("visibilitychange", visible);
    };
  }, [request, read, url, thread.latest, revision]);
  // Dispatch can finish without adding a new message to the conversation.
  useEffect(() => {
    if (!data?.messages.some((m) => m.delivery_status === "QUEUED")) return;
    const controller = new AbortController();
    void request<Timeline>(url, { signal: controller.signal }).then((page) => {
      if (controller.signal.aborted) return;
      const statuses = new Map(page.messages.map((m) => [m.position, m.delivery_status]));
      setData((current) => current && {
        ...current,
        messages: current.messages.map((m) => ({
          ...m, delivery_status: statuses.get(m.position) ?? m.delivery_status,
        })),
      });
    }).catch(() => { /* Retry on the next inbox refresh. */ });
    return () => controller.abort();
  }, [inbox.revision, request, url]);
  useLayoutEffect(() => {
    if (!scroll.current || adjust.current === null) return;
    scroll.current.scrollTop =
      adjust.current === "bottom"
        ? scroll.current.scrollHeight
        : scroll.current.scrollHeight - adjust.current;
    adjust.current = null;
  }, [data]);
  async function earlier() {
    if (!data?.before || older) return;
    const controller = new AbortController();
    pageRequest.current = controller;
    setOlder(true);
    try {
      const page = await request<Timeline>(`${url}?before=${data.before}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const el = scroll.current;
      adjust.current = el ? el.scrollHeight - el.scrollTop : null;
      setData(
        (current) =>
          current && { ...current, before: page.before, messages: [...page.messages, ...current.messages] },
      );
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      setOlder(false);
    }
  }
  async function link(id: string) {
    setLinking(true);
    setLinkError("");
    try {
      await request(`${url}/orders/${id}`, { method: "PUT" });
      setRevision((n) => n + 1);
      refresh();
      return true;
    } catch (e) {
      setLinkError((e as Error).message);
      return false;
    } finally {
      setLinking(false);
    }
  }
  const details = { thread, data, orders, openOrder, link, linking, linkError };
  return (
    <>
      <Card className="comm-thread">
        <header className="comm-thread-heading">
          <button className="comm-back comm-icon" onClick={back} aria-label={t("backToConversations")}>
            <ArrowLeft size={19} />
          </button>
          <Identity thread={thread} data={data} />
          <Dialog>
            <DialogTrigger asChild>
              <button
                className="comm-icon comm-info"
                title={t("conversationDetails")}
                aria-label={t("conversationDetails")}
              >
                <Info size={19} />
              </button>
            </DialogTrigger>
            <DialogContent className="comm-details-dialog">
              <DialogTitle className="sr-only">{t("conversationDetails")}</DialogTitle>
              <DialogDescription className="sr-only">{t("participantsAndOrders")}</DialogDescription>
              <Details {...details} />
            </DialogContent>
          </Dialog>
        </header>
        <div className="comm-timeline" ref={scroll} aria-label={t("conversationHistory")}>
          {error && (
            <div className="error-box" role="alert">
              {error} <button onClick={() => setRevision((n) => n + 1)}>{t("retry")}</button>
            </div>
          )}
          {!data && !error && (
            <p className="comm-muted" role="status">
              {t("loadingConversation")}
            </p>
          )}
          {data?.before && (
            <button className="comm-earlier" onClick={earlier} disabled={older}>
              {older ? t("loadingEllipsis") : t("earlierMessages")}
            </button>
          )}
          {data?.messages.length === 0 && <p className="comm-muted">{t("emptyThread")}</p>}
          {data?.messages.map((m, i, all) => {
            const outgoing = m.direction === "outgoing";
            const dayLabels = { today: t("today"), yesterday: t("yesterday") };
            const curDay = day(m.created_at, lang, dayLabels);
            const prevDay = i ? day(all[i - 1].created_at, lang, dayLabels) : null;
            return (
              <Fragment key={m.position}>
                {(!i || curDay !== prevDay) && (
                  <div className="comm-day">
                    <span>{curDay}</span>
                  </div>
                )}
                <div className={`comm-message ${outgoing ? "outgoing" : "incoming"}`}>
                  {!outgoing && <Avatar small title={m.sender} />}
                  <div className="comm-bubble">
                    {!outgoing && <b>{tData(m.sender)}</b>}
                    {m.delivery_status && <b>{t("assignedWork")}</b>}
                    <p>{tData(m.text)}</p>
                    {m.delivery_status && (
                      <small className="comm-delivery" title={m.delivery_status}>
                        {deliveryLabels[m.delivery_status] ?? m.delivery_status.replaceAll("_", " ")}
                      </small>
                    )}
                    {outgoing && thread.channel === "basic_phone_voice" &&
                      m.delivery_status === "SANDBOX_CALL_QUEUED" && callPreview(m.position, m.text)}
                    {m.sample_photo && (
                      <Dialog>
                        <DialogTrigger asChild>
                          <button className="comm-photo" aria-label={t("enlargePhoto")}>
                            <img
                              src="/tote-seam-sample.webp"
                              alt={t("toteSeamSample")}
                              width="680"
                              height="453"
                            />
                          </button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogTitle>{t("toteSeamSample")}</DialogTitle>
                          <DialogDescription>{t("toteSeamDesc")}</DialogDescription>
                          <img
                            className="comm-full-photo"
                            src="/tote-seam-sample.webp"
                            alt={t("toteSeamSample")}
                          />
                        </DialogContent>
                      </Dialog>
                    )}
                    {m.quarantined && m.inbound_id && (
                      <OnboardBuyer
                        messageId={m.inbound_id}
                        onComplete={() => {
                          refresh();
                          setRevision((n) => n + 1);
                          onChange(t("buyerOnboarded"));
                        }}
                      />
                    )}
                    {m.needs_review && <small className="comm-review">{t("needsReview")}</small>}
                    <time dateTime={m.created_at} title={new Date(m.created_at).toLocaleString()}>
                      {time(m.created_at, lang)}
                    </time>
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>
        <Draft key={thread.id} storageKey={`sakhi.reply.${leaderId}.${thread.id}`} />
      </Card>
      <Card className="comm-context">
        <Details {...details} />
      </Card>
    </>
  );
}

export function NoThread() {
  const { t } = useI18n();
  return (
    <Card className="comm-no-thread">
      <MessageCircle />
      <h2>{t("conversationHistory")}</h2>
      <p>{t("selectConversationPrompt")}</p>
    </Card>
  );
}
