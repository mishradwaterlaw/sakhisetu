import { useCallback, useEffect, useRef, useState } from "react";
import {
  Inbox as InboxIcon,
  Megaphone,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Send,
  SlidersHorizontal,
} from "lucide-react";
import { apiFetch } from "../api";
import { useI18n, type TranslationKey } from "../i18n";
import { type Order } from "../workspace";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs-toast";
import { channelKeys, day, time, useInbox, type Notice, type Inbox } from "./conversation-data";
import { Avatar, ConversationWorkspace, NoThread } from "./ConversationWorkspace";
import "./communications.css";

const whatsapp = "whatsapp_smartphone";
const filters: { id: string; key: TranslationKey }[] = [
  { id: "All", key: "filterAll" },
  { id: "Orders", key: "filterOrders" },
  { id: "Tasks", key: "filterTasks" },
  { id: "General", key: "filterGeneral" },
];
function useSmallScreen() {
  const [small, setSmall] = useState(() => window.matchMedia("(max-width: 700px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 700px)");
    const change = () => setSmall(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return small;
}
type CommsRecord = {
  id: string;
  recipient_member_id: string | null;
  recipient_name: string;
  channel: string;
  language: string;
  message_category: string;
  fact_text: string;
  action_text: string;
  request_text: string;
  delivery_status: string;
  delivery_error?: string | null;
  created_at: string;
};

function BroadcastComposer({
  shgId,
  leaderId,
  onSent,
}: {
  shgId: string;
  leaderId: string;
  onSent: (msg: string) => void;
}) {
  const [factText, setFactText] = useState("");
  const [actionText, setActionText] = useState("Group notice from your SHG leader.");
  const [requestText, setRequestText] = useState("Reply or call our helpline if you have questions.");
  const [deferSeconds, setDeferSeconds] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendBroadcast() {
    if (!factText.trim()) return;
    setSending(true);
    setError(null);
    try {
      const res = await apiFetch<{ queued: number; dispatch_mode: string; defer_seconds: number }>(
        `/api/leader/shgs/${shgId}/broadcast`,
        {
          method: "POST",
          body: JSON.stringify({
            leader_id: leaderId,
            fact_text: factText.trim(),
            action_text: actionText.trim(),
            request_text: requestText.trim(),
            defer_seconds: deferSeconds,
          }),
        },
      );
      setFactText("");
      onSent(
        deferSeconds > 0
          ? `Scheduled broadcast for ${res.queued} members in ${deferSeconds}s (${res.dispatch_mode}).`
          : `Dispatched broadcast to ${res.queued} members (${res.dispatch_mode}).`,
      );
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to queue broadcast");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-3 mt-2">
      <label className="block text-xs font-bold text-slate-700">
        Announcement message (Fact)
        <textarea
          rows={3}
          value={factText}
          onChange={(e) => setFactText(e.target.value)}
          placeholder="e.g., Group meeting tomorrow at 10 AM at the SHG centre."
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-xs font-bold text-slate-700">
        Action / Next step
        <input
          value={actionText}
          onChange={(e) => setActionText(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-xs font-bold text-slate-700">
        Request / Reply prompt
        <input
          value={requestText}
          onChange={(e) => setRequestText(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </label>
      <label className="block text-xs font-bold text-slate-700">
        Schedule dispatch (via Redis job queue)
        <select
          value={deferSeconds}
          onChange={(e) => setDeferSeconds(Number(e.target.value))}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value={0}>Send immediately (concurrent fan-out)</option>
          <option value={60}>Schedule in 1 minute (60s)</option>
          <option value={300}>Schedule in 5 minutes (300s)</option>
          <option value={900}>Schedule in 15 minutes (900s)</option>
        </select>
      </label>
      {error && <p className="text-xs font-semibold text-rose-700">{error}</p>}
      <Button variant="primary" onClick={sendBroadcast} disabled={sending || !factText.trim()}>
        <Send size={15} />
        {sending ? "Queuing..." : deferSeconds > 0 ? "Schedule broadcast" : "Send to all members"}
      </Button>
    </div>
  );
}

function Notices({ inbox, shgId, commsTick }: { inbox: Inbox; shgId: string; commsTick: number }) {
  const { lang, t, tData } = useI18n();
  const [records, setRecords] = useState<Notice[]>([]);
  const [comms, setComms] = useState<CommsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [ivrPhone, setIvrPhone] = useState("+919800000002");
  const [ivrOutput, setIvrOutput] = useState<string>("");
  const [ivrBusy, setIvrBusy] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  async function retryComms(commsId: string, fallbackChannel?: string) {
    setRetryingId(commsId);
    try {
      await apiFetch(`/api/leader/comms/${commsId}/retry`, {
        method: "POST",
        body: JSON.stringify(fallbackChannel ? { fallback_channel: fallbackChannel } : {}),
      });
      loadAll();
    } catch {
      // ignore
    } finally {
      setRetryingId(null);
    }
  }

  const loadAll = useCallback(
    (signal?: AbortSignal) => {
      setLoading(true);
      Promise.all([
        inbox.request<{ announcements: Notice[] }>("/announcements", { signal }),
        apiFetch<{ comms: CommsRecord[] }>(`/api/leader/shgs/${shgId}/comms?limit=40`),
      ])
        .then(([annData, commsData]) => {
          if (!signal?.aborted) {
            setRecords(annData.announcements);
            setComms(commsData.comms || []);
            setErr("");
            setLoading(false);
          }
        })
        .catch((e) => {
          if (!signal?.aborted) {
            setErr(e.message);
            setLoading(false);
          }
        });
    },
    [inbox.request, shgId],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll, inbox.revision, commsTick]);

  async function testIvr(digits: string) {
    setIvrBusy(true);
    try {
      const res = await fetch("/api/webhooks/exotel/self-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ From: ivrPhone, digits: digits || undefined, shg_id: shgId }),
      });
      const xml = await res.text();
      setIvrOutput(xml);
    } catch (e: unknown) {
      setIvrOutput(e instanceof Error ? e.message : "IVR request failed");
    } finally {
      setIvrBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="comm-notices">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="m-0">
            <Megaphone size={20} />
            Outbound Queue &amp; Delivery Log ({comms.length})
          </h2>
          <Button onClick={() => loadAll()}>
            <RefreshCw size={14} />
            Refresh
          </Button>
        </div>
        {loading ? (
          <p role="status">{t("loadingNotices")}</p>
        ) : err ? (
          <p role="status">
            {err} <Button onClick={() => loadAll()}>{t("retry")}</Button>
          </p>
        ) : comms.length ? (
          <div className="space-y-2">
            {comms.map((c) => (
              <article key={c.id}>
                <small>
                  {day(c.created_at, lang, { today: t("today"), yesterday: t("yesterday") })} ·{" "}
                  {time(c.created_at, lang)} · <strong>{c.recipient_name}</strong> ·{" "}
                  {channelKeys[c.channel] ? t(channelKeys[c.channel]) : c.channel} ·{" "}
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold">
                    {c.message_category}
                  </span>{" "}
                  ·{" "}
                  <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 font-semibold">
                    {c.delivery_status}
                  </span>
                </small>
                <h3>{c.fact_text}</h3>
                <p>{c.action_text}</p>
                {c.delivery_error && (
                  <p className="text-xs text-rose-700 font-medium mt-1">
                    Error: {c.delivery_error}
                  </p>
                )}
                {c.delivery_status === "FAILED_RETRYABLE" && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    <Button
                      onClick={() => retryComms(c.id)}
                      disabled={retryingId === c.id}
                    >
                      {retryingId === c.id ? "Retrying..." : "Retry"}
                    </Button>
                    {c.channel !== "basic_phone_voice" && (
                      <Button
                        variant="primary"
                        onClick={() => retryComms(c.id, "basic_phone_voice")}
                        disabled={retryingId === c.id}
                      >
                        Fallback to Voice Call
                      </Button>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="comm-empty">
            <Megaphone />
            <h3>{t("noGroupNoticesYet")}</h3>
            <p>{t("noGroupNoticesDesc")}</p>
          </div>
        )}
      </Card>

      <Card className="comm-notices">
        <h2>
          <Phone size={20} />
          Member Self-Service IVR Simulator (Exotel Automated Call)
        </h2>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <input
            aria-label="Member phone for IVR"
            value={ivrPhone}
            onChange={(e) => setIvrPhone(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            placeholder="+919800000002"
          />
          <Button onClick={() => testIvr("")} disabled={ivrBusy}>
            Dial Menu
          </Button>
          <Button onClick={() => testIvr("1")} disabled={ivrBusy}>
            Press 1 (Allocations)
          </Button>
          <Button onClick={() => testIvr("2")} disabled={ivrBusy}>
            Press 2 (Earnings)
          </Button>
          <Button onClick={() => testIvr("3")} disabled={ivrBusy}>
            Press 3 (Replay Last)
          </Button>
          <Button onClick={() => testIvr("4")} disabled={ivrBusy}>
            Press 4 (Report)
          </Button>
        </div>
        {ivrOutput && (
          <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-xs overflow-x-auto whitespace-pre-wrap">
            {ivrOutput}
          </pre>
        )}
      </Card>

      {records.length > 0 && (
        <Card className="comm-notices">
          <h2>
            <Megaphone size={20} />
            {t("groupAnnouncements")}
          </h2>
          {records.map((n) => (
            <article key={n.id}>
              <small>
                {day(n.created_at, lang, { today: t("today"), yesterday: t("yesterday") })} ·{" "}
                {time(n.created_at, lang)} · {channelKeys[n.channel] ? t(channelKeys[n.channel]) : n.channel}
              </small>
              <h3>{tData(n.title)}</h3>
              <p>{tData(n.text)}</p>
            </article>
          ))}
        </Card>
      )}
    </div>
  );
}

export function Communications({
  initialId,
  shgId,
  leaderId,
  orders,
  openOrder,
  onChange,
}: {
  shgId: string;
  leaderId: string;
  orders: Order[];
  openOrder: (id: string) => void;
  onChange: (message: string) => void;
  initialId: string | null;
}) {
  const { lang, t, tData } = useI18n();
  const [channel, setChannel] = useState(initialId ? "other" : whatsapp);
  const [other, setOther] = useState("all");
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(initialId || "");
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [commsTick, setCommsTick] = useState(0);
  const small = useSmallScreen();
  const inbox = useInbox(shgId, leaderId, query);
  const pendingThread = useRef(initialId);
  useEffect(() => {
    if (!pendingThread.current) return;
    const thread = inbox.threads.find(item => item.id === pendingThread.current);
    if (!thread) return;
    pendingThread.current = null;
    if (thread.channel === whatsapp || thread.channel === "basic_phone_voice") {
      setChannel(thread.channel);
    } else {
      setChannel("other");
      setOther(["janai_cafe", "leader_manual"].includes(thread.channel) ? thread.channel : "all");
    }
  }, [inbox.threads]);
  const source = channel === "other" ? other : channel;
  const visible = inbox.threads.filter(
    (t) =>
      (source === "all" || (source === "review" ? t.needs_review : t.channel === source)) &&
      (filter === "All" || t.topics.includes(filter.toLowerCase())),
  );
  const current = visible.find((t) => t.id === selected) || (!small && !(initialId && selected === initialId) ? visible[0] : undefined);
  const currentId = current?.id;
  useEffect(() => {
    if (!small && currentId) setSelected(currentId);
  }, [small, currentId]);
  const threadOpen = Boolean(small && current);
  function switchChannel(value: string) {
    pendingThread.current = null;
    setChannel(value);
    setFilter("All");
    setQuery("");
    setSelected("");
  }
  function back() {
    const id = selected;
    setSelected("");
    requestAnimationFrame(() => document.getElementById(`thread-${id}`)?.focus());
  }
  return (
    <div className="comm-page">
      <div className="page-heading">
        <div>
          <h1>{t("navCommunications")}</h1>
          <p>{t("commsSubtitle")}</p>
        </div>
      </div>
      <Tabs value={channel} onValueChange={switchChannel}>
        <div className="comm-toolbar">
          <TabsList className="comm-tabs" aria-label={t("navCommunications")}>
            <TabsTrigger value={whatsapp}>
              <MessageCircle />
              {t("tabWhatsapp")}
            </TabsTrigger>
            <TabsTrigger value="basic_phone_voice">
              <Phone />
              {t("tabVoiceCalls")}
            </TabsTrigger>
            <TabsTrigger value="announcements">
              <Megaphone />
              {t("tabAnnouncements")}
            </TabsTrigger>
            <TabsTrigger value="other">
              <SlidersHorizontal />
              {t("tabMore")}
            </TabsTrigger>
          </TabsList>
          <Dialog open={broadcastOpen} onOpenChange={setBroadcastOpen}>
            <DialogTrigger asChild>
              <Button variant="primary" className="comm-announcement">
                <Megaphone size={18} />
                <span>{t("draftAnnouncement")}</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogTitle>{t("draftAnnouncement")}</DialogTitle>
              <DialogDescription>
                Send or schedule a group broadcast across WhatsApp, Voice calls, and JanAI Café via the Redis job queue.
              </DialogDescription>
              <BroadcastComposer
                shgId={shgId}
                leaderId={leaderId}
                onSent={(msg) => {
                  setBroadcastOpen(false);
                  setCommsTick((n) => n + 1);
                  setChannel("announcements");
                  onChange(msg);
                }}
              />
            </DialogContent>
          </Dialog>
        </div>
        <TabsContent value={channel}>
          {channel === "announcements" ? (
            <Notices inbox={inbox} shgId={shgId} commsTick={commsTick} />
          ) : (
            <div className={`comm-grid ${threadOpen ? "show-thread" : ""}`}>
              <Card className="comm-list">
                <div className="comm-list-tools">
                  {channel === "other" && (
                    <label className="field">
                      {t("openInbox")}
                      <select
                        value={other}
                        onChange={(e) => {
                          setOther(e.target.value);
                          setSelected("");
                        }}
                      >
                        <option value="all">{t("filterAll")}</option>
                        <option value="janai_cafe">{t("navCafe")}</option>
                        <option value="leader_manual">{t("manualEntries")}</option>
                        <option value="review">{t("needsReview")}</option>
                      </select>
                    </label>
                  )}
                  <label className="comm-search">
                    <Search size={17} />
                    <input
                      type="search"
                      aria-label={t("searchConversations")}
                      maxLength={500}
                      placeholder={t("searchConversations")}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  <div className="comm-filters" aria-label={t("conversationTopics")}>
                    {filters.map((f) => (
                      <button key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                        {t(f.key)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="comm-rows">
                  {inbox.error && (
                    <div className="error-box" role="alert">
                      {inbox.error} <button onClick={inbox.refresh}>{t("retry")}</button>
                    </div>
                  )}
                  {inbox.loading ? (
                    <p className="comm-muted" role="status">
                      {t("loadingWorkspace")}
                    </p>
                  ) : visible.length ? (
                    visible.map((thread, i) => {
                      const dayStr = thread.updated_at && day(thread.updated_at, lang, { today: t("today"), yesterday: t("yesterday") });
                      return (
                        <button
                          id={`thread-${thread.id}`}
                          className="comm-row"
                          aria-pressed={current?.id === thread.id}
                          key={thread.id}
                          onClick={() => setSelected(thread.id)}
                        >
                          <Avatar title={thread.title} tone={i} />
                          <span className="comm-row-content">
                            <strong>{tData(thread.title)}</strong>
                            <small>{thread.latest ? tData(thread.preview) : t("emptyThread")}</small>
                          </span>
                          <span className="comm-row-meta">
                            {thread.updated_at && <time>
                              {dayStr === t("today") ? time(thread.updated_at, lang) : dayStr}
                            </time>}
                            {thread.unread > 0 && (
                              <span className="comm-unread" aria-label={t("unreadLabel", { count: thread.unread })}>
                                {thread.unread}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    !inbox.error && (
                      <div className="comm-empty">
                        <InboxIcon />
                        <h3>{t("noConversations")}</h3>
                        <p>
                          {query || filter !== "All"
                            ? t("tryDifferentFilter")
                            : t("selectConversationPrompt")}
                        </p>
                      </div>
                    )
                  )}
                </div>
              </Card>
              {current ? (
                <ConversationWorkspace
                  key={current.id}
                  thread={current}
                  inbox={inbox}
                  leaderId={leaderId}
                  openOrder={openOrder}
                  orders={orders}
                  onChange={onChange}
                  back={back}
                />
              ) : (
                <NoThread />
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
