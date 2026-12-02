import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { apiFetch } from "../api";
import { LANGUAGES, useI18n } from "../i18n";
import type { DashboardData } from "../workspace";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { channelKeys } from "./conversation-data";

export function RegisterMember({ shg, leaderId, onRegistered }: {
  shg: DashboardData["shg"];
  leaderId: string;
  onRegistered: (id: string) => void;
}) {
  const { t, tData } = useI18n();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const value = (key: string) => String(fields.get(key) || "").trim();
    const tags = (key: string) => value(key).split(",").map((tag) => tag.trim()).filter(Boolean);
    const phone = value("phone").replace(/[\s().-]/g, "");
    if (!/^(?:\d{10}|\+[1-9]\d{7,14})$/.test(phone)) {
      setError(t("invalidMemberPhone"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await apiFetch<{ member_id: string }>(`/api/leader/shgs/${shg.id}/members`, {
        method: "POST",
        headers: { "X-Leader-Id": leaderId },
        body: JSON.stringify({
          name: value("name"), phone, preferred_language: value("language"), default_channel: value("channel"),
          skills: tags("skills"), tools: tags("tools"), available_minutes_per_day: Number(value("minutes")),
        }),
      });
      setOpen(false);
      onRegistered(result.member_id);
    } catch (e) {
      setError(e instanceof Error && e.message === "Phone number already registered"
        ? t("memberPhoneConflict") : t("actionFailed"));
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) { setOpen(next); setError(""); } }}>
      <DialogTrigger asChild><Button variant="primary"><Plus size={17} />{t("registerMember")}</Button></DialogTrigger>
      <DialogContent>
        <DialogTitle>{t("registerMember")}</DialogTitle>
        <DialogDescription>{tData(shg.name)}</DialogDescription>
        <form className="form-stack" onSubmit={submit}>
          <label className="field">{t("memberFullName")}<input name="name" required pattern=".*\S.*" maxLength={200} autoComplete="name" /></label>
          <label className="field">{t("phoneNumber")}<input name="phone" type="tel" required autoComplete="tel" /></label>
          <div className="field-pair">
            <label className="field">{t("languageLabel")}
              <select name="language" defaultValue={shg.language}>{LANGUAGES.map(l => <option value={l.code} key={l.code}>{l.nativeLabel}</option>)}</select>
            </label>
            <label className="field">{t("contactChannel")}
              <select name="channel" defaultValue="basic_phone_voice">
                {["basic_phone_voice", "whatsapp_smartphone", "janai_cafe"].map(c => <option key={c} value={c}>{t(channelKeys[c])}</option>)}
              </select>
            </label>
          </div>
          <label className="field">{t("memberSkills")}<input name="skills" placeholder={t("capabilityHint")} /></label>
          <label className="field">{t("memberTools")}<input name="tools" placeholder={t("capabilityHint")} /></label>
          <label className="field">{t("availabilityMinutes")}<input name="minutes" type="number" required min={0} max={1440} defaultValue={240} /></label>
          {error && <p role="alert" className="error-box">{error}</p>}
          <Button variant="primary" type="submit" disabled={saving}>{t(saving ? "creating" : "registerMember")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
