import { useState, type FormEvent } from "react";
import { UserPlus } from "lucide-react";
import { apiFetch } from "../api";
import { useI18n } from "../i18n";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";

export function OnboardBuyer({
  messageId,
  leaderId,
  onComplete,
}: {
  messageId: string;
  leaderId: string;
  onComplete: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/leader/quarantine/${messageId}/onboard-buyer`, {
        method: "POST",
        headers: { "X-Leader-Id": leaderId },
        body: JSON.stringify({ leader_id: leaderId, name: name.trim(), phone: phone.trim() }),
      });
      setOpen(false);
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("couldNotOnboardBuyer"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">
          <UserPlus size={16} />
          {t("onboardBuyer")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t("onboardBuyer")}</DialogTitle>
        <DialogDescription>
          {t("onboardBuyerDesc")}
        </DialogDescription>
        <form className="form-stack" onSubmit={submit}>
          <label className="field">
            {t("buyerName")}
            <input required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            {t("phoneNumber")}
            <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          {error && (
            <p className="error-box" role="alert">
              {error}
            </p>
          )}
          <Button variant="primary" type="submit" disabled={busy || !name.trim() || !phone.trim()}>
            {t("confirmBuyer")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
