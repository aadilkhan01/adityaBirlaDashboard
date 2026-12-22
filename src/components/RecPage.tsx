"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { Brand, PipeSwitch, ThemeToggle } from "./TopControls";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

type Pipe = "power" | "prod";
type Status = "suggest" | "hold" | "stopped" | "no_data" | "restarting";
type Cycle = Record<string, any> & { t: string; status: Status };

const fmt = (v: any, d = 1) =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? "—"
    : Number(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const when = (t: string) => {
  const d = new Date(t);
  return { time: d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    date: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) };
};
const ST: Record<Status, { txt: string; fg: string; bg: string; cls: string }> = {
  suggest: { txt: "Suggestion", fg: "var(--k-15803D)", bg: "var(--k-E7F6EC)", cls: "p-good" },
  hold: { txt: "Held", fg: "var(--k-64748B)", bg: "var(--k-EEF1F6)", cls: "p-neutral" },
  stopped: { txt: "Kiln stopped", fg: "var(--k-B91C1C)", bg: "var(--k-FDECEC)", cls: "p-crit" },
  no_data: { txt: "No data", fg: "var(--k-B45309)", bg: "var(--k-FFF4E2)", cls: "p-warn" },
  restarting: { txt: "Restarting", fg: "var(--k-B45309)", bg: "var(--k-FFF4E2)", cls: "p-warn" },
};
const CONF: Record<string, string> = { high: "p-good", medium: "p-info", low: "p-warn" };
const parseBand = (b: string) => {
  const m = /(-?[\d.]+)\s*–\s*(-?[\d.]+)\s*(.*)/.exec(b ?? "");
  return m ? { lo: +m[1], hi: +m[2], unit: m[3].trim() } : null;
};
const nice = (p: string) => String(p ?? "").replace(/_/g, " ");

function useCount(target: number | null, ms = 700) {
  const [v, setV] = useState(target ?? 0);
  const from = useRef(target ?? 0);
  useEffect(() => {
    if (target === null || !Number.isFinite(target)) return;
    const a = from.current, t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      setV(a + (target - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return target === null ? null : v;
}
function Metric({ v, d = 1, pre = "", suf = "", label, tone }: { v: number | null; d?: number; pre?: string; suf?: string; label: string; tone?: string }) {
  const x = useCount(v);
  return <div className="mt"><div className="mtv" style={{ color: tone }}>{x === null ? "—" : `${pre}${fmt(x, d)}`}<small>{suf}</small></div><div className="mtl">{label}</div></div>;
}

/** now → target on the range this setting covered in these cycles */
function RangeTrack({ lo, hi, cur, tgt, unit, d }: { lo: number; hi: number; cur: number; tgt: number; unit: string; d: number }) {
  const P = (v: number) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo || 1)) * 100));
  const a = P(Math.min(cur, tgt)), b = P(Math.max(cur, tgt));
  return (
    <div className="rt">
      <div className="rtbar">
        <span className="rtmove" style={{ left: `${a}%`, width: `${b - a}%` }} />
        <span className="rtm now" style={{ left: `${P(cur)}%` }}><i>now</i><b>{fmt(cur, d)}</b></span>
        <span className="rtm tgt" style={{ left: `${P(tgt)}%` }}><i>target</i><b>{fmt(tgt, d)}</b></span>
      </div>
      <div className="rtf"><span>{fmt(lo, d)} {unit}</span><span className="muted">range seen in these cycles</span><span>{fmt(hi, d)} {unit}</span></div>
    </div>
  );
}

function summary(c: Cycle, pipe: Pipe) {
  if (c.status === "suggest") {
    if (pipe === "power") {
      const r = c.recs[0];
      return { title: `${r.tgt < r.cur ? "Reduce" : "Raise"} ${r.label}`, from: r.cur, to: r.tgt, unit: r.unit, val: `−${fmt(r.kw, 1)} kW` };
    }
    return { title: "Raise kiln feed", from: c.feed, to: c.target_feed, unit: "t/h", val: `+${fmt(c.gain, 2)} t/h` };
  }
  const cats = Array.from(new Set((c.withheld ?? []).map((w: any) => w.cat)));
  return { title: c.status === "hold" ? "No move" : ST[c.status].txt, from: null, to: null, unit: "",
    val: c.status === "hold" ? (cats[0] as string | undefined) ?? "held" : "" };
}
/* thin track: green = client band, orange tick = now, blue dot = expected after the move */
function Track({ lo, hi, now, exp }: { lo: number; hi: number; now: number; exp?: number | null }) {
  const vals = [lo, hi, now, ...(exp !== undefined && exp !== null ? [exp] : [])];
  const span = Math.max(...vals) - Math.min(...vals) || 1, a = Math.min(...vals) - span * 0.08, z = Math.max(...vals) + span * 0.08;
  const P = (v: number) => `${((v - a) / (z - a)) * 100}%`;
  const has = exp !== undefined && exp !== null && Math.abs(exp - now) > 1e-9;
  return (
    <div className="trk">
      <span className="band" style={{ left: P(lo), width: `calc(${P(hi)} - ${P(lo)})` }} />
      {has && <span className="arr" style={{ left: P(Math.min(now, exp!)), width: `calc(${P(Math.max(now, exp!))} - ${P(Math.min(now, exp!))})` }} />}
      <span className="now" style={{ left: P(now) }} />
      {exp !== undefined && exp !== null && <span className="exp" style={{ left: P(exp) }} />}
    </div>
  );
}
const NowExp = ({ now, exp, unit }: { now: number; exp?: number | null; unit: string }) => (
  <span className="nx"><b>{fmt(now, 2)}</b>{exp !== undefined && exp !== null && <> → <b className="e">{fmt(exp, 2)}</b></>} <i>{unit}</i></span>);

type Lim = { name: string; band: string; now: number | null; exp?: number | null; ok?: boolean; basis?: string;
  room?: number; side?: "high" | "low"; highOnly?: boolean };

/** Room to the nearer client limit, computed the way the pipeline does (edge_margins): worst end of the
 *  expected range after the move, and only the upper limit where the pipeline enforces only that side
 *  (client_limits.json, enforce="high" — e.g. CO, where reading low is good, not a breach).
 *  When the cycle carries the pipeline's own margins (limit_margins / nearest_limits) those are used as is. */
function withRoom(checks: any[], margins: any[], nearest: any[], limits: Record<string, any>): Lim[] {
  const known = new Map<string, any>([...nearest, ...margins].map(m => [m.parameter, m]));
  return checks.map((x: any) => {
    const base: Lim = { name: x.p, band: x.band, now: x.now, exp: x.exp, ok: x.ok, basis: x.basis };
    const b = parseBand(x.band); if (!b || x.now === null) return base;
    const highOnly = limits[x.p]?.enforce === "high";
    const w = b.hi - b.lo || 1, e = x.exp ?? x.now, r = x.range?.length === 2 ? x.range : [e, e];
    const hiRoom = (b.hi - Math.max(e, r[1])) / w * 100, loRoom = highOnly ? Infinity : (Math.min(e, r[0]) - b.lo) / w * 100;
    const m = known.get(x.p);
    return { ...base, room: m ? m.room_pct : Math.min(hiRoom, loRoom), side: hiRoom <= loRoom ? "high" : "low", highOnly };
  });
}

/* half-circle gauge: fill = room left before the nearer client limit (a full arc = dead centre of the band) */
const dp = (v: number) => (Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 100 ? 1 : 2);
const roomOf = (x: Lim) => { if (x.room !== undefined) return x.room; const b = parseBand(x.band); if (!b || x.now === null) return 1e9;
  return Math.min(...[x.now, x.exp ?? x.now].map(v => Math.min(v - b.lo, b.hi - v))) / (b.hi - b.lo) * 100; };
function Gauge(x: Lim) {
  const { name, band, now, exp, ok, basis } = x;
  const b = parseBand(band);
  if (!b || now === null) return null;
  const after = exp ?? now;
  const room = roomOf(x);
  const tone = ok === false || room < 0 ? "bad" : room < 10 ? "tight" : "good";
  const color = { good: "#16A34A", tight: "#D97706", bad: "var(--k-DC2626)" }[tone];
  const near = x.side ?? (Math.abs(after - b.lo) < Math.abs(b.hi - after) ? "low" : "high");
  const R = 40, L = Math.PI * R, f = Math.max(0, Math.min(1, room / 50));
  return (
    <div className={`lgauge ${tone}`} title={`${nice(name)}\nclient band ${fmt(b.lo, 2)} … ${fmt(b.hi, 2)} ${b.unit}${x.highOnly ? " — only the upper limit is enforced" : ""}${basis ? "\n" + basis : ""}`}>
      <svg viewBox="0 0 100 58" className="garc" aria-hidden="true">
        <path d="M10 52 A40 40 0 0 1 90 52" fill="none" stroke="var(--k-EEF2F7)" strokeWidth={11} strokeLinecap="round" />
        <path d="M10 52 A40 40 0 0 1 90 52" fill="none" stroke={color} strokeWidth={11} strokeLinecap="round"
          strokeDasharray={`${f * L} ${L}`} className="gfill" style={{ ["--len" as any]: L }} />
        <text x="50" y="52" textAnchor="middle" className="gv" fill="var(--k-0F172A)">{tone === "bad" ? "out" : `${fmt(room, 0)}%`}</text>
      </svg>
      <div className="gt">
        <b className="gn">{nice(name)}</b>
        <span className="gx"><b>{fmt(now, dp(now))}</b>{exp !== undefined && exp !== null && <> → <b className="e">{fmt(exp, dp(exp))}</b></>} <i>{b.unit}</i></span>
        <span className="gb">{tone === "good" ? (x.highOnly ? `upper limit ${fmt(b.hi, dp(b.hi))}` : `band ${fmt(b.lo, dp(b.lo))} … ${fmt(b.hi, dp(b.hi))}`) : `${near} limit ${fmt(near === "low" ? b.lo : b.hi, dp(near === "low" ? b.lo : b.hi))}`}</span>
      </div>
    </div>
  );
}
function Limits({ items }: { items: Lim[] }) {
  const sorted = [...items].sort((p, q) => roomOf(p) - roomOf(q));
  const tight = sorted.filter(x => roomOf(x) < 10).length;
  return (
    <div className="lim">
      <div className="legend"><span><i className="lg-g" />10%+ room</span><span><i className="lg-a" />under 10%</span><span><i className="lg-r" />outside band</span>
        <span className="grow" /><span>{tight ? <b className="tightn">{tight} close to a limit</b> : null} room = distance to nearer limit, % of band</span></div>
      <div className={`ggrid${sorted.length > 16 ? " c5" : ""}`}>{sorted.map((x, k) => <Gauge key={k} {...x} />)}</div>
    </div>
  );
}

function Spark({ up, t90 }: { up: boolean; t90: number }) {
  const tau = t90 / 2.303, T = Math.max(t90 * 1.6, 10), W = 90, H = 22;
  const pts = Array.from({ length: 31 }, (_, i) => { const t = (i / 30) * T, y = 1 - Math.exp(-t / tau);
    return `${(t / T) * W},${up ? H - 2 - y * (H - 4) : 2 + y * (H - 4)}`; }).join(" ");
  const x90 = (t90 / T) * W;
  return (
    <svg width={W} height={H} className="spk" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={up ? "var(--k-15803D)" : "var(--k-2563EB)"} strokeWidth={2} className="drawline" />
      <line x1={x90} x2={x90} y1={0} y2={H} stroke="var(--k-94A3B8)" strokeDasharray="2 2" />
    </svg>);
}
function Monitoring({ items }: { items: string[] }) {
  const rows: ReactNode[] = [], notes: ReactNode[] = [];
  items.forEach((m, k) => {
    const conf = /^(?:Confirm:?\s*)?(\S+) moves (up|down) \(90% of its change by ~(\d+(?:\.\d+)?) min\)/.exec(m);
    if (conf) {
      const up = conf[2] === "up", t = +conf[3];
      rows.push(<div className="wrow" key={k}>
        <b>{nice(conf[1])}</b>
        <span className={`dir ${up ? "up" : "dn"}`}>{up ? "▲ should rise" : "▼ should fall"}</span>
        <span className="wv"><Spark up={up} t90={t} /><span>90% of the change by <b>~{fmt(t, 0)} min</b></span></span>
        <span className="muted">confirms the move worked</span>
      </div>);
      return;
    }
    const band = /^(\S+) \(now (-?[\d.]+) → exp\. (-?[\d.]+); band (.+)\)$/.exec(m);
    const bb = band && parseBand(band[4]);
    if (band && bb) {
      rows.push(<div className="wrow" key={k}>
        <b>{nice(band[1])}</b>
        <span className="dir hold">■ stay in band</span>
        <span className="wv"><Track lo={bb.lo} hi={bb.hi} now={+band[2]} exp={+band[3]} /><span className="muted">{fmt(bb.lo, 1)} … {fmt(bb.hi, 1)}</span></span>
        <NowExp now={+band[2]} exp={+band[3]} unit={bb.unit} />
      </div>);
      return;
    }
    const [head, ...rest] = m.split(": ");
    const icon = head.startsWith("Next") || head.startsWith("Before") ? "◆" : head === "History" ? "↺" : head === "Timing" ? "⏱" : "•";
    notes.push(<div key={k} className="wnote"><span className="mi">{icon}</span><b>{rest.length ? head : "Watch"}</b><span>{rest.length ? rest.join(": ") : m}</span></div>);
  });
  return (
    <div className="watch">
      {rows.length > 0 && <>
        <div className="whd"><span>Signal</span><span>What to expect</span><span>When / where</span><span>Detail</span></div>
        {rows}
      </>}
      {notes.length > 0 && <div className="wnotes">{notes}</div>}
    </div>
  );
}

function Advisories({ adv, breaches }: { adv: any[]; breaches: any[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const col: Record<string, string> = { CRITICAL: "var(--k-B91C1C)", HIGH: "var(--k-B45309)", MEDIUM: "var(--k-2563EB)", INFO: "var(--k-64748B)", LOW: "var(--k-64748B)" };
  return (
    <div className="alist">
      {breaches.length > 0 && <Limits items={breaches.map(b => ({ name: b.p, band: `${b.lo} – ${b.hi} ${b.unit}`, now: b.v, ok: false }))} />}
      {adv.map((a, k) => (
        <button key={k} className={`adv ${open === k ? "open" : ""}`} style={{ borderLeftColor: col[a.pr] ?? "var(--k-64748B)" }} onClick={() => setOpen(open === k ? null : k)}>
          <div className="ah"><b>{a.type}</b>{a.plant && <span className="pill p-good">plant data</span>}<span className="grow" />
            <span className="pr" style={{ color: col[a.pr] }}>{a.pr}</span><span className="chev">{open === k ? "▴" : "▾"}</span></div>
          <div className="am">{a.msg}</div>
          {open === k && a.benefit && <div className="ab">{a.benefit}</div>}
        </button>
      ))}
      {!adv.length && !breaches.length && <div className="empty">No advisories this cycle.</div>}
    </div>
  );
}

function Withheld({ c }: { c: Cycle }) {
  const groups = new Map<string, any[]>();
  (c.withheld ?? []).forEach((w: any) => groups.set(w.cat, [...(groups.get(w.cat) ?? []), w]));
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="alist">
      {(c.deferred ?? []).length > 0 && (
        <div className="defer"><b>Passed every check, held until the kiln is steady</b>
          <div>{c.deferred.map((d: any) => `${d.label} ${fmt(d.cur, 2)} → ${fmt(d.tgt, 2)} ${d.unit}`).join(" · ")}</div>
          {c.hold && <div className="muted">{c.hold}</div>}</div>)}
      {Array.from(groups.entries()).map(([g, ws]) => (
        <div key={g} className={`wg ${open === g ? "open" : ""}`}>
          <button className="wgh" onClick={() => setOpen(open === g ? null : g)}><b>{g}</b><span className="grow" />
            <span className="chips">{ws.map((w: any, i: number) => <span key={i} className="chipx">{w.label}</span>)}</span><span className="chev">{open === g ? "▴" : "▾"}</span></button>
          {open === g && ws.map((w: any, i: number) => (
            <div key={i} className="wr"><b>{w.label}</b><div>{w.reason}</div>{w.revisit && <div className="muted">Revisit when: {w.revisit}</div>}</div>))}
        </div>
      ))}
      {!groups.size && !(c.deferred ?? []).length && <div className="empty">Nothing withheld this cycle.</div>}
    </div>
  );
}


/* ── page ─────────────────────────────────────────────────────────────── */
export default function RecPage({ pipe }: { pipe: Pipe }) {
  const [C, setC] = useState<Cycle[] | null>(null);
  const [limits, setLimits] = useState<Record<string, any>>({});
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [tab, setTab] = useState<"limits" | "monitor" | "adv" | "withheld">("limits");
  const stageRef = useRef<HTMLDivElement>(null);
  const isP = pipe === "power", slug = isP ? "power" : "productivity";

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/cycles?pipe=${pipe}`, { cache: "no-store" });
      const j = await res.json(); if (!res.ok) throw new Error(j.error ?? res.statusText);
      setC(j.cycles); setLimits(j.bands?.limits ?? {}); setErr(null);
    } catch (e) { setErr(String(e)); }
  }, [pipe]);
  useEffect(() => { load(); const id = setInterval(load, 60000); return () => clearInterval(id); }, [load]);
  useEffect(() => {        // open the cycle named in the URL (?at=<time>), else the newest suggestion
    if (!C || !C.length || sel !== null) return;
    const at = new URLSearchParams(window.location.search).get("at");
    let i = at ? C.findIndex(x => x.t === at) : -1;
    if (i < 0) i = [...C.keys()].reverse().find(k => C[k].status === "suggest") ?? C.length - 1;
    if (C[i].status !== "suggest") setShowAll(true);
    const t = new URLSearchParams(window.location.search).get("tab");     // ?tab=monitor etc. opens that tab
    if (t === "limits" || t === "monitor" || t === "adv" || t === "withheld") setTab(t);
    setSel(i);
  }, [C, sel]);
  const pick = (i: number) => {
    setSel(i);
    if (C) window.history.replaceState(null, "", `/recommendations/${slug}?at=${encodeURIComponent(C[i].t)}`);
    setTab(C && C[i].status === "suggest" ? "limits" : "withheld");
  };
  useLayoutEffect(() => {
    const fit = () => { const s = Math.min(window.innerWidth / 1600, window.innerHeight / 900), st = stageRef.current; if (!st) return;
      st.style.transform = `scale(${s})`; st.style.left = "0px"; st.style.top = "0px"; st.style.width = `${window.innerWidth / s}px`; st.style.height = `${window.innerHeight / s}px`; };
    fit(); window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit);
  }, []);

  const list = useMemo(() => (C ?? []).map((c, i) => i).filter(i => showAll || C![i].status === "suggest").reverse(), [C, showAll]);
  const nMoves = (C ?? []).filter(c => c.status === "suggest").length;
  const range = useMemo(() => {
    if (!C) return null;
    const v: number[] = [];
    C.forEach(x => { if (isP) { if (x.rpm !== null) v.push(x.rpm); x.recs?.forEach((r: any) => v.push(r.tgt)); }
      else { if (x.feed !== null) v.push(x.feed); if (x.target_feed) v.push(x.target_feed); } });
    if (!v.length) return null;
    const lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * 0.1 || 1;
    return { lo: lo - pad, hi: hi + pad };
  }, [C, isP]);

  const c = C && sel !== null && sel < C.length ? C[sel] : null;
  let detail: ReactNode = null, limitItems: any[] = [], monItems: string[] = [];
  if (c) {
    const w = when(c.t);
    limitItems = c.status === "suggest" ? (isP ? c.recs[0].checks : c.checks) ?? [] : [];
    monItems = isP ? c.recs?.[0]?.monitor ?? [] : (c.plan ?? []).flatMap((x: any) => x.monitor ?? []);
    const passN = limitItems.filter((x: any) => x.ok).length;
    let body: ReactNode;
    if (c.status === "suggest") {
      const r = isP ? c.recs[0] : null;
      const steps = isP
        ? r.steps.map((s: any) => ({ what: `Set ${r.label} to ${fmt(s.target, 2)} ${r.unit}`, wait: s.wait, cond: s.cont ?? [], confirm: s.confirm?.[0] }))
        : c.plan.map((x: any) => ({ what: `${x.label} ${fmt(x.cur, 2)} → ${fmt(x.tgt, 2)} ${x.unit}`, wait: x.wait, cond: x.cont ?? [], confirm: null }));
      body = (<>
        {range && <RangeTrack lo={range.lo} hi={range.hi} cur={isP ? r.cur : c.feed} tgt={isP ? r.tgt : c.target_feed} unit={isP ? r.unit : "t/h"} d={isP ? 1 : 2} />}
        <div className="mts">
          {isP ? <>
            <Metric v={r.kw} d={1} suf=" kW" label="PH fan power saved" tone="var(--k-15803D)" />
            <Metric v={r.inr_h} d={0} pre="₹" suf=" /h" label="estimated saving" />
            <Metric v={r.past} d={0} suf="×" label="done before at this feed" />
            <Metric v={passN} d={0} suf={` / ${limitItems.length}`} label="client limits pass" tone="var(--k-2563EB)" />
          </> : <>
            <Metric v={c.gain} d={2} pre="+" suf=" t/h" label="feed gain, whole plan" tone="var(--k-15803D)" />
            <Metric v={c.plan.length} d={0} label="settings to change" />
            <Metric v={c.plan.reduce((s: number, x: any) => s + (x.wait || 0), 0)} d={0} suf=" min" label="total time" />
            <Metric v={passN} d={0} suf={` / ${limitItems.length}`} label="client limits pass" tone="var(--k-2563EB)" />
          </>}
        </div>
        <div className="stl">Steps</div>
        <div className="stp" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0,1fr))` }}>
          {steps.map((s: any, k: number) => (
            <div className="stc" key={k} style={{ animationDelay: `${k * 0.07}s` }}>
              <div className="stn">{k + 1}</div>
              <div className="stw">{s.what}</div>
              <div className="stt">wait {s.wait ?? "—"} min</div>
              {s.confirm && <div className="stx">✓ {s.confirm}</div>}
              {s.cond.length > 0 && <div className="stx cond" title={`Continue only if ${s.cond.join(" and ")}`}>Only if {s.cond.join(" · ")}</div>}
            </div>))}
        </div>
      </>);
    } else {
      const cats = new Map<string, number>(); (c.withheld ?? []).forEach((x: any) => cats.set(x.cat, (cats.get(x.cat) ?? 0) + 1));
      body = (
        <div className="heldbox">
          <div className="muted">{c.why || c.hold || "Every possible move failed at least one check:"}</div>
          <div className="catrow">{Array.from(cats.entries()).map(([k, n]) => <span key={k} className="catp"><b>{n}</b>{k}</span>)}</div>
        </div>);
    }
    const s = summary(c, pipe);
    detail = (
      <div className="dv" key={`${sel}`}>
        <div className="dvh">
          <span className={`pill ${ST[c.status].cls}`}>{ST[c.status].txt}</span>
          <span className="muted">{w.date} · {w.time}</span><span className="grow" />
          {c.status === "suggest" && <span className={`pill ${CONF[isP ? c.recs[0].conf : c.conf] ?? "p-neutral"}`}>confidence {isP ? c.recs[0].conf : c.conf}</span>}
        </div>
        <h2 className="dvt">{c.status === "suggest" ? <>{s.title} <span>{fmt(s.from, 2)} → <em>{fmt(s.to, 2)}</em> {s.unit}</span></> : c.status === "hold" ? "No move passed every check" : `${ST[c.status].txt} — advice paused`}</h2>
        {body}
      </div>);
  }

  const tabs = [["limits", "Client limits", limitItems.length || (c?.breaches?.length ?? 0)], ["monitor", "Monitoring", monItems.length],
    ["adv", "Advisories", c?.adv?.length ?? 0], ["withheld", "Withheld", (c?.withheld?.length ?? 0) + (c?.deferred?.length ?? 0)]] as const;

  return (
    <div id="stage" ref={stageRef}>
      <main className="recp">
        <div className="top">
          <Brand /><div><h1>Birla White <small className="kisub">Kiln Intelligence</small></h1>
            <div className="sub">{isP ? "Power" : "Productivity"} recommendations • {nMoves} suggestion{nMoves === 1 ? "" : "s"} in the last {C?.length ?? 0} cycles</div></div>
          <span className="grow" />
          <PipeSwitch pipe={pipe} rec />
          <span className="grow" />
          <Link href={`/${slug}`} className="back">← {isP ? "Power" : "Productivity"} dashboard</Link>
          <ThemeToggle />
        </div>
        {!C ? <div className="loading" style={{ gridColumn: "1/3", gridRow: 2, position: "relative" }}>{err ? `Could not load: ${err}` : "Loading…"}</div> : (<>
          <div className="card rl">
            <div className="rlh">
              <div className="sw">
                <button className={!showAll ? "on" : ""} onClick={() => setShowAll(false)}>Suggestions <b>{nMoves}</b></button>
                <button className={showAll ? "on" : ""} onClick={() => setShowAll(true)}>All cycles <b>{C.length}</b></button>
              </div>
            </div>
            <div className="rls">
              {list.length === 0 && <div className="empty">No suggestions in these cycles — switch to “All cycles” to see why each one held.</div>}
              {list.map((i, k) => {
                const x = C[i], s = summary(x, pipe), w = when(x.t), mv = x.status === "suggest";
                return (
                  <button key={i} className={`ri2 ${i === sel ? "on" : ""} ${mv ? "" : "dim"}`} style={{ animationDelay: `${Math.min(k, 10) * 0.025}s` }} onClick={() => pick(i)}>
                    <span className="rib" style={{ background: ST[x.status].fg }} />
                    <span className="rim"><b>{s.title}</b>
                      <small>{w.time}{mv ? ` · ${fmt(s.from, isP ? 1 : 2)} → ${fmt(s.to, isP ? 1 : 2)} ${s.unit}` : ` · ${s.val}`}</small></span>
                    {mv && <span className="riv">{s.val}</span>}
                  </button>);
              })}
            </div>
          </div>
          <div className="card dpane">
            {detail}
            {c && (
              <div className="dtabs">
                <div className="tabs ul">
                  {tabs.map(([k, l, n]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l} <b>{n}</b></button>)}
                </div>
                <div className="dtb" key={`${tab}-${sel}`}>
                  {tab === "limits" && (limitItems.length
                    ? <Limits items={withRoom(limitItems, (isP ? c.recs[0].margins : c.margins) ?? [], (isP ? c.recs[0].nearest : c.nearest) ?? [], limits)} />
                    : c.breaches?.length ? <Limits items={c.breaches.map((b: any) => ({ name: b.p, band: `${b.lo} – ${b.hi} ${b.unit}`, now: b.v, ok: false }))} />
                    : <div className="empty">No move this cycle, and every live reading is inside its client band.</div>)}
                  {tab === "monitor" && (monItems.length ? <Monitoring items={monItems} /> : <div className="empty">Nothing to watch — no move this cycle.</div>)}
                  {tab === "adv" && <Advisories adv={c.adv ?? []} breaches={[]} />}
                  {tab === "withheld" && <Withheld c={c} />}
                </div>
              </div>)}
          </div>
        </>)}
      </main>
    </div>
  );
}
