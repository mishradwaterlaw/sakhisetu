import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, Box, BriefcaseBusiness, ClipboardList, MessageCircle, Phone, Store } from "lucide-react";
import { apiFetch } from "../api";
import { LANGUAGES, localeTag, stepLabelKeys, useI18n, type TranslationKey } from "../i18n";
import { humanize, initials, type DashboardData } from "../workspace";
import { channelKeys } from "./conversation-data";
import { Card } from "./ui/card";

type Member = DashboardData["members"][number];
type WorkProfile = {
  conversations_by_channel: Record<string, string>;
  recent_assignments: {
    id: string; order_id: string; order_code: string; step_name: string;
    assigned_units: number; passed_units: number; status: string;
  }[];
};
const assignmentStatus: Record<string, TranslationKey> = {
  PROPOSED: "workProposed", APPROVED: "workApproved", IN_PROGRESS: "liveIN_PROGRESS",
  COMPLETED: "workCompleted", REASSIGNED: "workReassigned", OVERRIDDEN: "workOverridden",
};

export function MemberProfile({ member, shg, leaderId, back }: {
  member: Member; shg: DashboardData["shg"]; leaderId: string; back: () => void;
}) {
  const { t, tData, lang } = useI18n();
  const [profile, setProfile] = useState<WorkProfile>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    apiFetch<WorkProfile>(`/api/leader/shgs/${shg.id}/members/${member.id}`, {
      headers: { "X-Leader-Id": leaderId }, signal: controller.signal,
    }).then(result => { if (!controller.signal.aborted) setProfile(result); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [member.id, shg.id, leaderId, revision]);

  const [opening, setOpening] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  async function openThread() {
    setOpening(true);
    setOpenFailed(false);
    try {
      const result = await apiFetch<{ id: string }>(
        `/api/leader/shgs/${shg.id}/communications/members/${member.id}/conversation`,
        { method: "PUT", headers: { "X-Leader-Id": leaderId } },
      );
      window.location.hash = "communications/" + result.id;
    } catch {
      setOpenFailed(true);
    } finally {
      setOpening(false);
    }
  }
  const threads = profile?.conversations_by_channel ?? {};
  const channels = Object.keys(threads);
  if (["whatsapp_smartphone", "basic_phone_voice"].includes(member.default_channel) && !threads[member.default_channel]) {
    channels.unshift(member.default_channel);
  }

  const details = [
    [t("memberRole"), member.role === "leader" ? t("groupLeader") : t("colMember")],
    [t("registeredOn"), new Date(member.created_at).toLocaleDateString(localeTag(lang), { year: "numeric", month: "short", day: "numeric" })],
    [t("languageLabel"), LANGUAGES.find(l => l.code === member.preferred_language)?.nativeLabel ?? member.preferred_language],
    [t("contactChannel"), channelKeys[member.default_channel] ? t(channelKeys[member.default_channel]) : humanize(member.default_channel)],
    [t("memberAvailability"), t("minutesPerDay", { count: member.available_minutes_per_day ?? 0 })],
  ];
  return (
    <aside className="member-profile" aria-label={tData(member.name)}>
      <button type="button" className="member-back" onClick={back}><ArrowLeft size={17} />{t("backToMembers")}</button>
      <Card className="profile-card">
        <header className="member-identity">
          <span className="member-avatar large" aria-hidden="true">{initials(tData(member.name))}</span>
          <div><h2>{tData(member.name)}</h2><p>{tData(shg.name)}</p></div>
          {profile && <div className="member-contact-actions">
            {channels.map(channel => {
              const label = channelKeys[channel] ? t(channelKeys[channel]) : humanize(channel);
              const title = `${tData(member.name)} · ${label} · ${t("openMemberThread")}`;
              const Icon = channel === "basic_phone_voice" ? Phone : channel === "leader_manual" ? ClipboardList
                : channel === "janai_cafe" ? Store : MessageCircle;
              const icon = <>
                <Icon size={20} aria-hidden="true" />
                {channel === "whatsapp_smartphone" && <Phone className="chat-handset" size={10} aria-hidden="true" />}
              </>;
              return threads[channel]
                ? <a key={channel} href={`#communications/${threads[channel]}`} title={title} aria-label={title}>{icon}</a>
                : <button key={channel} onClick={openThread} disabled={opening} title={title} aria-label={title}>{icon}</button>;
            })}
          </div>}
        </header>
        {openFailed && <p role="alert" className="error-box">{t("actionFailed")}</p>}
        <dl className="member-facts">
          {details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          {([["memberSkills", member.skills], ["memberTools", member.tools]] as const).map(([key, values]) =>
            <div key={key}><dt>{t(key)}</dt><dd className="member-tags">
              {values?.length ? values.map(v => <span key={v}>{tData(v).replaceAll("_", " ")}</span>) : "—"}
            </dd></div>)}
        </dl>
        {profile && !Object.keys(profile.conversations_by_channel).length &&
          <p className="member-muted member-contact"><MessageCircle size={16} />{t("noMemberThread")}</p>}
      </Card>
      <Card className="profile-card">
        <h2 className="member-section-title"><BriefcaseBusiness size={18} />{t("recentAssignments")}</h2>
        {failed ? <div className="error-box" role="alert">{t("actionFailed")}<button onClick={() => setRevision(v => v + 1)}>{t("retry")}</button></div>
          : !profile ? <p className="member-muted" role="status">{t("loadingWorkspace")}</p>
          : profile.recent_assignments.length === 0 ? <p className="member-muted">{t("noAssignments")}</p>
          : profile.recent_assignments.map(work =>
            <a className="member-work" key={work.id} href={`#orders/${work.order_id}`}>
              <Box size={17} /><span><strong>{work.order_code}</strong>
                <small>{stepLabelKeys[work.step_name] ? t(stepLabelKeys[work.step_name]) : tData(work.step_name)} · {t("qcPassedProgress", { passed: work.passed_units, assigned: work.assigned_units })}</small>
                <small>{assignmentStatus[work.status] ? t(assignmentStatus[work.status]) : humanize(work.status)}</small>
              </span><ArrowUpRight size={15} />
            </a>)}
      </Card>
    </aside>
  );
}
