import { useEffect, useState } from "react";
import {
  Inbox as InboxIcon,
  Megaphone,
  MessageCircle,
  Phone,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useI18n, type TranslationKey } from "../i18n";
import { type Order } from "../workspace";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs-toast";
import { channelKeys, day, time, useInbox, type Notice, type Inbox } from "./conversation-data";
import { Avatar, ConversationWorkspace, Draft, NoThread } from "./ConversationWorkspace";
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
function Notices({ inbox }: { inbox: Inbox }) {
  const { lang, t, tData } = useI18n();
  const [records, setRecords] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    inbox
      .request<{ announcements: Notice[] }>("/announcements", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setRecords(data.announcements);
          setErr("");
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setErr(e.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [inbox.request, inbox.revision]);
  return (
    <Card className="comm-notices">
      <h2>
        <Megaphone size={20} />
        {t("groupAnnouncements")}
      </h2>
      {loading ? (
        <p role="status">{t("loadingNotices")}</p>
      ) : err ? (
        <p role="status">
          {err} <Button onClick={inbox.refresh}>{t("retry")}</Button>
        </p>
      ) : records.length ? (
        records.map((n) => (
          <article key={n.id}>
            <small>
              {day(n.created_at, lang, { today: t("today"), yesterday: t("yesterday") })} · {time(n.created_at, lang)} · {channelKeys[n.channel] ? t(channelKeys[n.channel]) : n.channel}
            </small>
            <h3>{tData(n.title)}</h3>
            <p>{tData(n.text)}</p>
          </article>
        ))
      ) : (
        <div className="comm-empty">
          <Megaphone />
          <h3>{t("noGroupNoticesYet")}</h3>
          <p>{t("noGroupNoticesDesc")}</p>
        </div>
      )}
    </Card>
  );
}

export function Communications({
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
}) {
  const { lang, t, tData } = useI18n();
  const [channel, setChannel] = useState(whatsapp);
  const [other, setOther] = useState("all");
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const small = useSmallScreen();
  const inbox = useInbox(shgId, leaderId, query);
  const source = channel === "other" ? other : channel;
  const visible = inbox.threads.filter(
    (t) =>
      (source === "all" || (source === "review" ? t.needs_review : t.channel === source)) &&
      (filter === "All" || t.topics.includes(filter.toLowerCase())),
  );
  const current = visible.find((t) => t.id === selected) || (!small ? visible[0] : undefined);
  const currentId = current?.id;
  useEffect(() => {
    if (!small && currentId) setSelected(currentId);
  }, [small, currentId]);
  const threadOpen = Boolean(small && current);
  function switchChannel(value: string) {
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
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="primary" className="comm-announcement">
                <Megaphone size={18} />
                <span>{t("draftAnnouncement")}</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogTitle>{t("draftAnnouncement")}</DialogTitle>
              <DialogDescription>
                {t("draftAnnouncementDesc")}
              </DialogDescription>
              <Draft storageKey={`sakhi.announcement.${shgId}.${leaderId}`} announcement />
            </DialogContent>
          </Dialog>
        </div>
        <TabsContent value={channel}>
          {channel === "announcements" ? (
            <Notices inbox={inbox} />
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
                      const dayStr = day(thread.updated_at, lang, { today: t("today"), yesterday: t("yesterday") });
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
                            <small>{tData(thread.preview)}</small>
                          </span>
                          <span className="comm-row-meta">
                            <time>
                              {dayStr === t("today") ? time(thread.updated_at, lang) : dayStr}
                            </time>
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
