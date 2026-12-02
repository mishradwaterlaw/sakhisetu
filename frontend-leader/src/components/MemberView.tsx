import { useEffect, useRef, useState } from "react";
import { Activity, ChevronRight, CircleAlert, Search, UsersRound, Wrench } from "lucide-react";
import { liveStatusKeys, localeTag, useI18n } from "../i18n";
import { humanize, initials, type DashboardData } from "../workspace";
import { Card } from "./ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs-toast";
import { MemberProfile } from "./MemberProfile";
import { RegisterMember } from "./RegisterMember";
import "./members.css";

const mobileQuery = "(max-width: 760px)";
export function MemberView({ dash, leaderId, selectedId, onRegistered }: {
  dash: DashboardData; leaderId: string; selectedId: string | null; onRegistered: (id: string) => void;
}) {
  const { t, tData, lang } = useI18n();
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState("");
  const [status, setStatus] = useState("");
  const [small, setSmall] = useState(() => matchMedia(mobileQuery).matches);
  const previousRow = useRef<string | null>(null);
  useEffect(() => {
    const media = matchMedia(mobileQuery);
    const update = () => setSmall(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const live = new Map(dash.member_live_status.map(row => [row.member_id, row]));
  const skillCounts = new Map<string, number>();
  for (const member of dash.members) {
    for (const s of new Set(member.skills?.filter(Boolean))) skillCounts.set(s, (skillCounts.get(s) || 0) + 1);
  }
  const skills = [...skillCounts.keys()].sort((a, b) => tData(a).localeCompare(tData(b), localeTag(lang)));
  const term = query.trim().toLowerCase();
  const now = Date.now();
  const visible = dash.members.filter(m => {
    const joined = Date.parse(m.created_at);
    return (tab !== "recent" || (joined >= now - 30 * 86400000 && joined <= now)) &&
      (!skill || m.skills?.includes(skill)) && (!status || live.get(m.id)?.live_status === status) &&
      [m.name, ...(m.skills ?? [])].some(v => [v, tData(v)].some(s => s.replaceAll("_", " ").toLowerCase().includes(term)));
  }).sort((a, b) => tab === "recent" ? Date.parse(b.created_at) - Date.parse(a.created_at)
    : tData(a.name).localeCompare(tData(b.name), localeTag(lang)));
  const selected = visible.find(m => m.id === selectedId) ?? (small ? undefined : visible[0]);
  const showProfile = small && Boolean(selected);
  const lastRoute = useRef(selectedId);
  useEffect(() => {
    if (lastRoute.current === selectedId) return;
    lastRoute.current = selectedId;
    if (selectedId && (tab === "skills" || !visible.some(m => m.id === selectedId))) {
      setTab("all");
      resetFilters();
    }
  }, [selectedId, visible, tab]);
  useEffect(() => {
    if (!small) return;
    if (showProfile) {
      document.querySelector<HTMLButtonElement>(".member-back")?.focus();
      previousRow.current = selectedId;
    } else if (!selectedId && previousRow.current) {
      document.getElementById("member-" + previousRow.current)?.focus();
      previousRow.current = null;
    }
  }, [small, selectedId, showProfile]);
  function listRoute() {
    if (selectedId) window.location.hash = "members";
  }
  function resetFilters() {
    setQuery(""); setStatus(""); setSkill("");
  }
  function switchTab(value: string) {
    listRoute(); resetFilters(); setTab(value);
  }
  const metrics = [
    { label: t("totalMembers"), count: dash.members.length, icon: UsersRound },
    { label: t("liveIN_PROGRESS"), count: dash.member_live_status.filter(m => m.live_status === "IN_PROGRESS").length, icon: Activity },
    { label: t("skilledMembers"), count: dash.members.filter(m => m.skills?.some(Boolean)).length, icon: Wrench },
    { label: t("liveBLOCKED"), count: dash.member_live_status.filter(m => m.live_status === "BLOCKED").length, icon: CircleAlert },
  ];
  return (
    <div className={`page-stack members-page ${showProfile ? "show-profile" : ""}`}>
      <header className="page-heading">
        <div><h1>{t("navMembers")}</h1><p>{tData(dash.shg.name)}</p></div>
        <RegisterMember shg={dash.shg} leaderId={leaderId} onRegistered={id => {
          setTab("all"); resetFilters(); onRegistered(id);
        }} />
      </header>
      <div className="member-metrics">
        {metrics.map(({ label, count, icon: Icon }) => <Card className="member-metric" key={label}>
          <span><Icon size={20} /></span><div><h2>{label}</h2><strong>{count}</strong></div>
        </Card>)}
      </div>
      <div className="members-layout">
        <Tabs className="member-directory" value={tab} onValueChange={switchTab}>
          <TabsList className="directory-tabs" aria-label={t("navMembers")}>
            <TabsTrigger value="all">{t("allMembers")} <span>{dash.members.length}</span></TabsTrigger>
            <TabsTrigger value="skills">{t("memberSkills")}</TabsTrigger>
            <TabsTrigger value="recent">{t("recentJoins")}</TabsTrigger>
          </TabsList>
          <TabsContent value={tab} className="directory-card">
            {tab === "skills" ? <div className="skill-directory">
              {skills.length ? skills.map(s => <button key={s} onClick={() => { setTab("all"); setSkill(s); }}>
                <Wrench size={17} /><strong>{tData(s).replaceAll("_", " ")}</strong>
                <small>{t("membersCount", { count: skillCounts.get(s)! })}</small><ChevronRight size={15} />
              </button>) : <p className="directory-empty">{t("noMemberSkills")}</p>}
            </div> : <>
              {tab === "recent" && <p className="member-period">{t("pastMonth")}</p>}
              <div className="directory-filters">
                <label className="member-search"><Search size={16} /><input type="search" aria-label={t("searchMembers")} placeholder={t("searchMembers")}
                  value={query} onChange={e => { listRoute(); setQuery(e.target.value); }} /></label>
                <select aria-label={t("allSkills")} value={skill} onChange={e => { listRoute(); setSkill(e.target.value); }}>
                  <option value="">{t("allSkills")}</option>{skills.map(s => <option value={s} key={s}>{tData(s).replaceAll("_", " ")}</option>)}
                </select>
                <select aria-label={t("allWorkStatuses")} value={status} onChange={e => { listRoute(); setStatus(e.target.value); }}>
                  <option value="">{t("allWorkStatuses")}</option>{Object.entries(liveStatusKeys).map(([v, key]) => <option key={v} value={v}>{t(key)}</option>)}
                </select>
              </div>
              {visible.length ? <table className="member-table">
                <thead><tr>{(["colMember", "memberSkills", "colStatus", "colPassedAssigned"] as const).map(key => <th key={key}>{t(key)}</th>)}</tr></thead>
                <tbody>{visible.map(member => {
                  const row = live.get(member.id);
                  const state = row?.live_status ?? "NOT_STARTED";
                  const passed = row?.passed_units ?? 0, assigned = row?.assigned_units ?? 0;
                  const name = tData(member.name);
                  return <tr key={member.id} data-selected={selected?.id === member.id}
                    onClick={() => { window.location.hash = "members/" + member.id; }}>
                    <td><a href={`#members/${member.id}`} id={`member-${member.id}`} aria-current={selected?.id === member.id || undefined} className="member-link">
                      <span className="member-avatar" aria-hidden="true">{initials(name)}</span><span><strong>{name}</strong>{tab === "recent" && <small className="member-join-date">
                        {new Date(member.created_at).toLocaleDateString(localeTag(lang), { month: "short", day: "numeric" })}
                      </small>}</span>
                    </a></td>
                    <td><div className="member-tags">{member.skills?.length
                      ? member.skills.map(s => <span key={s}>{tData(s).replaceAll("_", " ")}</span>) : "—"}</div></td>
                    <td><span className="member-status" data-status={state}>{liveStatusKeys[state] ? t(liveStatusKeys[state]) : humanize(state)}</span></td>
                    <td><div className="member-units"><span>{passed} / {assigned}</span>
                      {assigned > 0 && <progress aria-label={t("qcPassed")} max={assigned} value={passed} />}</div></td>
                  </tr>;
                })}</tbody>
              </table> : <div className="directory-empty" role="status"><UsersRound size={24} /><p>{t(dash.members.length ? "noMemberMatches" : "noActiveMembers")}</p>
                {(term || skill || status) && <button onClick={resetFilters}>{t("clearFilters")}</button>}
              </div>}
            </>}
          </TabsContent>
        </Tabs>
        {selected && <MemberProfile key={selected.id} member={selected} shg={dash.shg} leaderId={leaderId} back={listRoute} />}
      </div>
    </div>
  );
}
