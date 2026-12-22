"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Pipe = "power" | "prod";
const KEY = "kiln-theme";

/** Light/dark toggle. The choice is kept in localStorage; layout.tsx applies it before first paint. */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.dataset.theme === "dark"); }, []);
  const flip = () => {
    const next = !dark;
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try { localStorage.setItem(KEY, next ? "dark" : "light"); } catch { /* private mode */ }
    setDark(next);
  };
  return (
    <button type="button" className="themebtn" onClick={flip}
      title={dark ? "Switch to light mode" : "Switch to dark mode"} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
      {dark ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><circle cx="12" cy="12" r="4.5" />
          <path d="M12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
      )}
    </button>
  );
}

/** Power | Productivity pill switch. `rec` keeps you on the recommendations page when switching. */
export function PipeSwitch({ pipe, rec = false }: { pipe: Pipe; rec?: boolean }) {
  const href = (p: Pipe) => rec ? `/recommendations/${p === "power" ? "power" : "productivity"}` : `/${p === "power" ? "power" : "productivity"}`;
  return (
    <div className="pswitch" role="tablist" aria-label="Pipeline">
      <Link href={href("power")} role="tab" aria-selected={pipe === "power"} className={pipe === "power" ? "on" : ""}>
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>Power</Link>
      <Link href={href("prod")} role="tab" aria-selected={pipe === "prod"} className={pipe === "prod" ? "on" : ""}>
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18l-7 8v6l-4 2v-8z" /></svg>Productivity</Link>
    </div>
  );
}

export function Brand() {
  return (
    <span className="tbrand">
      <svg width="26" height="22" viewBox="0 0 36 30" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true"><path d="M2 28h32M4 28V14l7 4v-4l7 4v-4l7 4V4h5v24" /><path d="M27 4V1M30 4V2" /></svg>
    </span>
  );
}

/** Ends the session and returns to the sign-in page. */
export function LogoutButton() {
  const out = async () => { try { await fetch("/api/auth/logout", { method: "POST" }); } finally { window.location.href = "/login"; } };
  return (
    <button type="button" className="themebtn logoutbtn" onClick={out} title="Sign out" aria-label="Sign out">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>
    </button>
  );
}
