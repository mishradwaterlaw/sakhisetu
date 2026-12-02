import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { apiFetch } from "../api";
import { LANGUAGES, localeTag, useI18n, type Language } from "../i18n";
import { initials } from "../workspace";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

type Profile = {
  name: string; phone: string; email: string; language: Language;
  username: string; village: string; group: string; registered: string;
};

function Info({ rows }: { rows: [string, string][] }) {
  return <dl className="account-info">{rows.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>
  )}</dl>;
}

function ProfileContent({ onSaved }: { onSaved: () => void }) {
  const { t, tData, lang, setLang } = useI18n();
  const [profile, setProfile] = useState<Profile>();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<"" | "actionFailed" | "authDuplicate" | "invalidMemberPhone">("");
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    apiFetch<Profile>("/api/auth/profile", { signal: controller.signal })
      .then(setProfile).catch(() => { if (!controller.signal.aborted) setError("actionFailed"); });
    return () => controller.abort();
  }, [attempt]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const body = Object.fromEntries(new FormData(event.currentTarget));
    const phone = String(body.phone).replace(/[\s().-]/g, "");
    if (!/^(?:\d{10}|\+[1-9]\d{7,14})$/.test(phone)) {
      setError("invalidMemberPhone");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const updated = await apiFetch<Profile>("/api/auth/profile", {method: "PUT", body: JSON.stringify(body)});
      if (profile?.language !== updated.language) setLang(updated.language);
      setProfile(updated);
      setEditing(false);
      setSaved(true);
      onSaved();
    } catch (e) {
      setError(e instanceof Error && e.message === "Account details already registered" ? "authDuplicate" : "actionFailed");
    } finally { setSaving(false); }
  }
  return <>
    <DialogTitle>{t("accountProfile")}</DialogTitle>
    <DialogDescription>{profile ? tData(profile.name) : t("groupLeader")}</DialogDescription>
    {profile && <>
      <h3>{t("basicInformation")}</h3>
      <Info rows={[[t("authUsername"), profile.username], [t("memberRole"), t("groupLeader")],
        [t("authGroup"), tData(profile.group)], [t("authVillage"), tData(profile.village)],
        [t("registeredOn"), new Date(profile.registered).toLocaleDateString(localeTag(lang))]]}/>
      <div className="account-section"><h3>{t("personalDetails")}</h3>
        {!editing && <Button onClick={() => { setSaved(false); setEditing(true); }}>{t("editDetails")}</Button>}
      </div>
      {editing ? <form className="form-stack" onSubmit={save}>
        <label className="field">{t("memberFullName")}<input autoFocus required name="name" maxLength={200} pattern={".*\\S.*"} defaultValue={profile.name}/></label>
        <label className="field">{t("authEmail")}<input required type="email" name="email" maxLength={254} defaultValue={profile.email}/></label>
        <label className="field">{t("phoneNumber")}<input required type="tel" name="phone" defaultValue={profile.phone}/></label>
        <label className="field">{t("languageLabel")}<select name="language" defaultValue={profile.language}>
          {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.nativeLabel}</option>)}
        </select></label>
        <div className="account-actions"><Button type="button" disabled={saving} onClick={() => { setEditing(false); setError(""); }}>{t("cancel")}</Button>
          <Button variant="primary" type="submit" disabled={saving}>{t("saveDetails")}</Button></div>
      </form> : <Info rows={[[t("memberFullName"), tData(profile.name)], [t("authEmail"), profile.email],
        [t("phoneNumber"), profile.phone], [t("languageLabel"), LANGUAGES.find(l => l.code === profile.language)?.nativeLabel || profile.language]]}/>}
    </>}
    {!profile && !error && <p role="status">{t("authWait")}</p>}
    {saved && <p role="status">{t("detailsSaved")}</p>}
    {error && <p role="alert" className="error-box">{t(error)}
      {!profile && <Button onClick={() => setAttempt(n => n + 1)}>{t("authRetry")}</Button>}</p>}
  </>;
}

export function LeaderAccountMenu({ name, onLogout, onSaved }: { name: string; onLogout: () => void; onSaved: () => void }) {
  const { t, tData } = useI18n();
  const [open, setOpen] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return <div className="account-menu" ref={root} onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  }} onKeyDown={e => {
    if (open && e.key === "Escape") { setOpen(false); trigger.current?.focus(); }
  }}>
    <button className="profile" ref={trigger} aria-label={tData(name)} aria-expanded={open}
      aria-controls={open ? "account-options" : undefined} onClick={() => setOpen(v => !v)}>
      <span className="avatar profile-avatar">{initials(name)}</span>
      <span className="profile-label"><strong>{tData(name)}</strong><small>{t("groupLeader")}</small></span><ChevronDown size={15}/>
    </button>
    {open && <div className="account-options" id="account-options">
      <button onClick={() => { setOpen(false); setShowProfile(true); }}><UserRound size={16}/>{t("accountProfile")}</button>
      <button onClick={() => { setOpen(false); onLogout(); }}><LogOut size={16}/>{t("authLogout")}</button>
    </div>}
    <Dialog open={showProfile} onOpenChange={setShowProfile}>
      <DialogContent className="account-dialog" onCloseAutoFocus={e => { e.preventDefault(); trigger.current?.focus(); }}>
        <ProfileContent onSaved={onSaved}/>
      </DialogContent>
    </Dialog>
  </div>;
}
