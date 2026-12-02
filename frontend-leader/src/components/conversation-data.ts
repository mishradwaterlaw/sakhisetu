import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../api";
import { localeTag, type Language, type TranslationKey } from "../i18n";

export type Conversation = {
  id: string;
  title: string;
  channel: string;
  kind: string;
  is_demo: boolean;
  preview: string;
  updated_at: string | null;
  latest: number;
  unread: number;
  needs_review: boolean;
  topics: string[];
  order_codes: string[];
};
export type Entry = {
  position: number;
  sender: string;
  direction: string;
  text: string;
  created_at: string;
  inbound_id: string | null;
  quarantined: boolean;
  needs_review: boolean;
  sample_photo: boolean;
};
export type Timeline = {
  id: string;
  participants: string[];
  messages: Entry[];
  before: number | null;
  orders: { id: string; code: string; product: string; quantity: number; status: string }[];
};
export type Notice = { id: string; title: string; text: string; channel: string; created_at: string };
export const channelKeys: Record<string, TranslationKey> = {
  whatsapp_smartphone: "channelWhatsapp",
  basic_phone_voice: "channelVoice",
  janai_cafe: "channelCafe",
  leader_manual: "channelManual",
};

export function useInbox(shgId: string, leaderId: string, query: string) {
  const root = `/api/leader/shgs/${shgId}/communications`;
  const request = useCallback(
    <T>(path: string, init?: RequestInit) =>
      apiFetch<T>(root + path, { ...init, headers: { "X-Leader-Id": leaderId } }),
    [root, leaderId],
  );
  const [threads, setThreads] = useState<Conversation[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);
  useEffect(() => {
    const abort = new AbortController();
    const timer = window.setTimeout(
      async () => {
        try {
          const data = await request<{ conversations: Conversation[] }>(
            `/conversations?q=${encodeURIComponent(query.trim())}`,
            { signal: abort.signal },
          );
          if (!abort.signal.aborted) {
            setThreads(data.conversations);
            setError("");
          }
        } catch (e) {
          if (!abort.signal.aborted) setError((e as Error).message);
        } finally {
          if (!abort.signal.aborted) setLoading(false);
        }
      },
      query ? 150 : 0,
    );
    return () => {
      abort.abort();
      window.clearTimeout(timer);
    };
  }, [request, query, revision]);
  const read = useCallback(
    async (id: string, position: number, signal: AbortSignal) => {
      await request(`/conversations/${id}/read`, {
        method: "PUT",
        body: JSON.stringify({ position }),
        signal,
      });
      if (!signal.aborted)
        setThreads((rows) =>
          rows.map((t) => (t.id === id && t.latest === position ? { ...t, unread: 0 } : t)),
        );
    },
    [request],
  );
  return { request, threads, refresh, read, error, loading, revision };
}
export type Inbox = ReturnType<typeof useInbox>;

export const time = (stamp: string, lang: Language = "en") =>
  new Intl.DateTimeFormat(localeTag(lang), { hour: "numeric", minute: "2-digit" }).format(new Date(stamp));

export function day(
  stamp: string,
  lang: Language = "en",
  labels: { today: string; yesterday: string } = { today: "Today", yesterday: "Yesterday" },
) {
  const d = new Date(stamp),
    today = new Date();
  if (d.toDateString() === today.toDateString()) return labels.today;
  today.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return labels.yesterday;
  const dateFmt = new Intl.DateTimeFormat(localeTag(lang), { day: "numeric", month: "short" });
  return dateFmt.format(d) + (d.getFullYear() !== today.getFullYear() ? ` ${d.getFullYear()}` : "");
}

export function subtitle(
  thread: Conversation,
  timeline: Timeline | null | undefined,
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string,
) {
  if (thread.kind === "workspace") {
    const count = timeline?.participants.length;
    return [count === undefined ? t("groupConversation") : t("membersCount", { count }), thread.is_demo && t("demoTag")]
      .filter(Boolean)
      .join(" · ");
  }
  const who =
    thread.kind === "unknown"
      ? t("unverifiedContact")
      : thread.kind.charAt(0).toUpperCase() + thread.kind.slice(1);
  const channelLabel = channelKeys[thread.channel] ? t(channelKeys[thread.channel]) : t("conversationTag");
  return `${who} · ${channelLabel}`;
}
