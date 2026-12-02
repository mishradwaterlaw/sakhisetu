import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import App from "./App";
import { apiFetch } from "./api";
import { LANGUAGES, useI18n, type Language, type TranslationKey } from "./i18n";

type Identity = { leader_id: string; shg_id: string; language: Language; expires: number };
const changeKey = "sakhi.account-change";

function clearPrivateState() {
  window.location.hash = "";
  try {
    Object.keys(sessionStorage).filter(key => key.startsWith("sakhi.reply."))
      .forEach(key => sessionStorage.removeItem(key));
  } catch { /* Storage can be disabled. */ }
}

export default function Auth() {
  const { lang, setLang, t } = useI18n();
  const [user, setUser] = useState<Identity | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const restore = useCallback(async () => {
    const request = ++generation.current;
    setRestoring(true);
    setUser(null);
    setError("");
    try {
      const identity = await apiFetch<Identity>("/api/auth/me");
      if (generation.current === request) setUser(identity);
    } catch (e) {
      if (generation.current !== request) return;
      if (e instanceof Error && e.message !== "Sign in to your group") setError(e.message);
      else clearPrivateState();
    } finally {
      if (generation.current === request) setRestoring(false);
    }
  }, []);
  useEffect(() => {
    void restore();
    function storage(event: StorageEvent) { if (event.key === changeKey) { clearPrivateState(); void restore(); } }
    function expire() { setUser(null); clearPrivateState(); }
    function back(event: PageTransitionEvent) { if (event.persisted) void restore(); }
    window.addEventListener("storage", storage);
    window.addEventListener("sakhi:expired", expire);
    window.addEventListener("pageshow", back);
    return () => {
      generation.current++;
      window.removeEventListener("storage", storage);
      window.removeEventListener("sakhi:expired", expire);
      window.removeEventListener("pageshow", back);
    };
  }, [restore]);
  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => { setUser(null); clearPrivateState(); },
      Math.max(0, user.expires * 1000 - Date.now()));
    return () => window.clearTimeout(timer);
  }, [user]);
  function changed() {
    clearPrivateState();
    try { localStorage.setItem(changeKey, String(Date.now())); } catch { /* Storage can be disabled. */ }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const body = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const identity = await apiFetch<Identity>("/api/auth/" + (register ? "register" : "login"), {
        method: "POST", body: JSON.stringify(register ? { ...body, language: lang } : body),
      });
      changed();
      setUser(identity);
      setLang(identity.language);
    } catch (e) {
      const message = e instanceof Error ? e.message : t("authRetry");
      setError(message === "Invalid sign-in details" ? t("authCredentials")
        : message === "Account details already registered" ? t("authDuplicate") : message);
    } finally { setBusy(false); }
  }
  async function logout() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      changed();
      setUser(null);
      setRegister(false);
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : t("authRetry")); }
  }
  if (restoring) return <main className="auth-page"><p role="status">{t("authWait")}</p></main>;
  if (user) return <>{error && <p role="alert">{error}</p>}<App key={user.leader_id}
    leaderId={user.leader_id} groupId={user.shg_id} onLogout={logout} /></>;
  function field(name: string, label: TranslationKey, type = "text", autoComplete = "off") {
    return <label>{t(label)}<input name={name} type={type} autoComplete={autoComplete} required
      minLength={name === "password" && register ? 10 : undefined}
      pattern={name === "username" ? "[a-zA-Z0-9_.\\-]{3,80}" : undefined} /></label>;
  }
  return <main className="auth-page"><section className="auth-card">
    <header><strong><img src="/lotus.svg" alt="" /> SakhiSetu</strong>
      <select aria-label={t("languageLabel")} value={lang} onChange={e => setLang(e.target.value as Language)}>
        {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.nativeLabel}</option>)}
      </select></header>
    <h1>{t(register ? "authSignup" : "authLogin")}</h1>
    <form key={String(register)} onSubmit={submit}>
      {register ? <>{field("group_name", "authGroup")}{field("village", "authVillage")}
        {field("name", "authName", "text", "name")}{field("phone", "authPhone", "tel", "tel")}
        {field("username", "authUsername", "text", "username")}{field("email", "authEmail", "email", "email")}</>
        : field("identifier", "authIdentifier", "text", "username")}
      {field("password", "authPassword", "password", register ? "new-password" : "current-password")}
      {error && <p role="alert">{error}</p>}
      <button className="auth-primary" disabled={busy}>{t(register ? "authSignup" : "authLogin")}</button>
    </form>
    <button className="auth-alternate" disabled={busy} onClick={() => { setError(""); setRegister(!register); }}>
      {t(register ? "authLogin" : "authSignup")}
    </button>
  </section></main>;
}
