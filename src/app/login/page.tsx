"use client";
import { useState } from "react";
import { Brand, ThemeToggle } from "@/components/TopControls";

export default function Login() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      if (!r.ok) { setErr((await r.json().catch(() => ({}))).error ?? "Sign-in failed"); return; }
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/power";
    } catch { setErr("Could not reach the server"); } finally { setBusy(false); }
  };
  return (
    <div className="loginwrap">
      <div className="logintheme"><ThemeToggle /></div>
      <form className="logincard" onSubmit={submit}>
        <Brand size={64} />
        <h1>Birla White <small className="kisub">Kiln Intelligence</small></h1>
        <p className="sub">Power &amp; productivity recommendations — sign in to continue</p>
        <label>Email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required autoFocus /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        {err && <div className="loginerr" role="alert">{err}</div>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
