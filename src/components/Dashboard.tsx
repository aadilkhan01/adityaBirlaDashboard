"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { Brand, PipeSwitch, ThemeToggle } from "./TopControls";
import TrendChart, { type View } from "./TrendChart";
import Details, { detailCounts, TAB_LABEL, type DetailTab } from "./Details";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

type Pipe = "power" | "prod";
type Status = "suggest" | "hold" | "stopped" | "no_data" | "restarting";
type Cycle = Record<string, any> & { t: string; status: Status };

/* ── formatting ───────────────────────────────────────────────────────── */
const fmt = (v: any, d = 1) =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? "—"
    : Number(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const when = (t: string) => {
  const d = new Date(t);
  return {
    time: d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
    date: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
    short: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
  };
};
const NOT_RUNNING: Status[] = ["stopped", "no_data", "restarting"];
const ST: Record<Status, { cls: string; txt: string; bg: string; fg: string }> = {
  suggest: { cls: "p-good", txt: "Suggestion", bg: "var(--good-bg)", fg: "var(--good)" },
  hold: { cls: "p-neutral", txt: "Hold", bg: "var(--neutral-bg)", fg: "var(--neutral)" },
  stopped: { cls: "p-crit", txt: "Kiln stopped", bg: "var(--crit-bg)", fg: "var(--crit)" },
  no_data: { cls: "p-warn", txt: "No data", bg: "var(--warn-bg)", fg: "var(--warn)" },
  restarting: { cls: "p-warn", txt: "Restarting", bg: "var(--warn-bg)", fg: "var(--warn)" },
};
const confCls = (c: string) => (c === "high" ? "p-good" : c === "medium" ? "p-info" : "p-warn");

/* ── icons ────────────────────────────────────────────────────────────── */
const Svg = ({ children, fill = "currentColor", stroke, sw }: { children: ReactNode; fill?: string; stroke?: string; sw?: number }) => (
  <svg viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth={sw} aria-hidden="true">{children}</svg>
);
const StatusIcon = ({ s }: { s: Status | "warn" | "info" }) => {
  switch (s) {
    case "suggest": return <Svg fill="none" stroke="currentColor" sw={2.8}><path d="M5 12l5 5 9-10" /></Svg>;
    case "hold": return <Svg><path d="M7 5h3v14H7zm7 0h3v14h-3z" /></Svg>;
    case "stopped": return <Svg><rect x="5" y="5" width="14" height="14" rx="2" /></Svg>;
    case "no_data": return <Svg fill="none" stroke="currentColor" sw={2.6}><path d="M4 4l16 16M5 11a10 10 0 0114 0M8.5 14.5a5 5 0 017 0" /></Svg>;
    case "restarting": return <Svg fill="none" stroke="currentColor" sw={2.6}><path d="M20 12a8 8 0 11-3-6.2M20 4v5h-5" /></Svg>;
    case "warn": return <Svg><path d="M12 2L1 21h22zm-1 7h2v6h-2zm0 8h2v2h-2z" /></Svg>;
    default: return <Svg><path d="M12 2a10 10 0 100 20 10 10 0 000-20zm-1 5h2v2h-2zm0 4h2v6h-2z" /></Svg>;
  }
};
const KpiIcon = ({ k }: { k: string }) => {
  switch (k) {
    case "fan": return <Svg><path d="M12 11a1 1 0 100 2 1 1 0 000-2zm.9-9c4.4 0 5 3.5 2.6 4.7-1 .5-1.4 1.4-1.6 2.3.5.2.9.6 1.2 1.1 3.8-2 7.9-1.2 7.9 2.1 0 4.4-3.5 5-4.7 2.6-.5-1-1.4-1.4-2.3-1.6-.2.5-.6.9-1.1 1.2 2 3.8 1.2 7.9-2.1 7.9-4.4 0-5-3.5-2.6-4.7 1-.5 1.4-1.4 1.6-2.3a3 3 0 01-1.2-1.1C5.6 15.2 1.5 14.4 1.5 11.1c0-4.4 3.5-5 4.7-2.6.5 1 1.4 1.4 2.3 1.6.2-.5.6-.9 1.1-1.2-2-3.8-1.2-7.9 2.1-7.9z" /></Svg>;
    case "feed": return <Svg><path d="M3 4h18l-7 8v6l-4 2v-8z" /></Svg>;
    case "temp": return <Svg><path d="M14 14.8V5a2 2 0 10-4 0v9.8a4 4 0 104 0z" /></Svg>;
    case "air": return <Svg fill="none" stroke="currentColor" sw={2.2}><path d="M3 8h11a3 3 0 10-3-3M3 12h16a3 3 0 11-3 3M3 16h7" /></Svg>;
    case "fire": return <Svg><path d="M12 2s5 5 5 10a5 5 0 01-10 0c0-2 1-3.5 1-3.5S9 11 11 11c0-3 1-9 1-9z" /></Svg>;
    case "rot": return <Svg fill="none" stroke="currentColor" sw={2.4}><path d="M20 12a8 8 0 11-3-6.2M20 4v5h-5" /></Svg>;
    default: return <Svg><path d="M9 2h6v2h-1v5l6 10a2 2 0 01-1.7 3H5.7A2 2 0 014 19l6-10V4H9z" /></Svg>;
  }
};
const Pill = ({ s }: { s: Status }) => <span className={`pill ${ST[s].cls}`}><StatusIcon s={s} />{ST[s].txt}</span>;

/* ── small pieces ─────────────────────────────────────────────────────── */
function Spark({ vals, color, sel }: { vals: (number | null)[]; color: string; sel: number }) {
  const f = vals.filter((x): x is number => x !== null && !Number.isNaN(x));
  if (f.length < 2) return null;
  const lo = Math.min(...f), hi = Math.max(...f), W = 96, H = 30, pad = 3;
  const X = (i: number) => pad + (i * (W - 2 * pad)) / (vals.length - 1);
  const Y = (y: number) => H - pad - (hi === lo ? 0.5 : (y - lo) / (hi - lo)) * (H - 2 * pad);
  let d = "";
  vals.forEach((y, i) => { if (y !== null) d += (d && vals[i - 1] !== null ? "L" : "M") + X(i).toFixed(1) + " " + Y(y).toFixed(1); });
  const sy = vals[sel];
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {sy !== null && sy !== undefined && <circle cx={X(sel)} cy={Y(sy)} r={3.5} fill={color} stroke="var(--k-FFFFFF)" strokeWidth={2} />}
    </svg>
  );
}

type Bands = { excess_air?: { lo: number; hi: number; typ: number }; calciner: { lo: number; hi: number }; free_lime_max: number;
  normal?: Record<string, { all: number[]; by_feed: Record<string, number[]> }> };
/** this plant's usual range (P10–P90 of running minutes) for a reading, at similar feed when known */
const usual = (bands: Bands, field: string, feed: number | null) => {
  const r = bands.normal?.[field]; if (!r) return null;
  const v = (feed !== null && feed !== undefined && r.by_feed[String(Math.round(feed))]) || r.all;
  return { lo: v[0], hi: v[2], n: v[3], feedBased: v !== r.all };
};

/** The chart views for each page — every one is a single axis over the same cycles. */
function buildViews(C: Cycle[], pipe: Pipe, bands: Bands): View[] {
  const ORANGE = "var(--k-DB6A12)", BLUE = "var(--k-2563EB)", col = (k: string) => C.map(c => (c[k] ?? null) as number | null);
  const calc: View = { key: "calc", tab: "Calciner", title: "Calciner temperature vs plant normal", unit: "°C", dp: 1,
    series: [{ label: "Calciner temp", color: ORANGE, vals: col("calc") }],
    band: { lo: bands.calciner.lo, hi: bands.calciner.hi, label: `Plant normal ${bands.calciner.lo}–${bands.calciner.hi} °C` } };
  if (pipe === "power") {
    const ea = bands.excess_air;
    return [
      { key: "kw", tab: "PH fan power", title: "PH fan power — actual vs model", unit: "kW", dp: 1,
        series: [{ label: "Actual", color: ORANGE, vals: col("kw") }, { label: "Predicted", color: BLUE, vals: col("kw_pred") }] },
      { key: "rpm", tab: "Fan speed", title: "PH fan speed — actual vs suggested target", unit: "RPM", dp: 1,
        series: [{ label: "Actual", color: ORANGE, vals: col("rpm") },
                 { label: "Suggested move", color: BLUE, from: col("rpm"), vals: C.map(c => (c.recs?.[0]?.p === "ph_fan_rpm" ? c.recs[0].tgt : null)) }] },
      { key: "save", tab: "Savings", title: "Power saving suggested per cycle", unit: "kW", dp: 1, bars: true,
        series: [{ label: "Saving", color: BLUE, vals: C.map(c => (c.recs?.[0]?.kw ?? null)) }],
        note: "No bar = no change passed every check that cycle" },
      { key: "ea", tab: "Excess air", title: "Excess air vs this plant's normal", unit: "%", dp: 1,
        series: [{ label: "Excess air", color: ORANGE, vals: col("ea") }],
        band: ea ? { lo: ea.lo, hi: ea.hi, label: `Plant normal ${ea.lo.toFixed(0)}–${ea.hi.toFixed(0)} %` } : undefined },
      calc,
    ];
  }
  return [
    { key: "feed", tab: "Kiln feed", title: "Kiln feed — actual vs model", unit: "t/h", dp: 2,
      series: [{ label: "Actual", color: ORANGE, vals: col("feed") }, { label: "Predicted", color: BLUE, vals: col("feed_pred") }] },
    { key: "plan", tab: "Feed plan", title: "Kiln feed — actual vs plan target", unit: "t/h", dp: 2,
      series: [{ label: "Actual", color: ORANGE, vals: col("feed") },
               { label: "Plan target", color: BLUE, from: col("feed"), vals: C.map(c => (c.status === "suggest" ? c.target_feed : null)) }] },
    { key: "fl", tab: "Free lime", title: "Free lime vs quality limit", unit: "%", dp: 2,
      series: [{ label: "Free lime", color: ORANGE, vals: col("free_lime") }],
      limit: { v: bands.free_lime_max, label: `Limit ${bands.free_lime_max}%` } },
    { key: "pc", tab: "Petcoke", title: "Kiln petcoke", unit: "t/h", dp: 2,
      series: [{ label: "Kiln petcoke", color: ORANGE, vals: col("petcoke") }] },
    calc,
  ];
}

/* ── panels ───────────────────────────────────────────────────────────── */
/* KPI cards: value from the cycle, subtitle = change vs the previous cycle or the recommendation, status = pipeline output */
const advHas = (c: Cycle, word: string) => (c.adv ?? []).some((a: any) => a.type.toLowerCase().includes(word));
const breach = (c: Cycle, p: string) => (c.breaches ?? []).find((b: any) => b.p === p);
const planItem = (c: Cycle, p: string) => (c.plan ?? []).find((x: any) => x.p === p);
function Kpis({ C, pipe, sel }: { C: Cycle[]; pipe: Pipe; sel: number }) {
  const c = C[sel], prev = sel > 0 ? C[sel - 1] : null, r0 = (c.recs ?? [])[0];
  const blue = ["var(--k-2563EB)", "var(--k-EAF1FF)"], green = ["var(--k-15803D)", "var(--k-E7F6EC)"], orange = ["var(--k-DB6A12)", "var(--k-FFF3E8)"];
  const delta = (k: string, d = 1, u = "") => {
    const a = c[k], b = prev?.[k];
    if (a === null || a === undefined || b === null || b === undefined) return "first cycle shown";
    const x = a - b; return `${x > 0 ? "▲" : x < 0 ? "▼" : "■"} ${fmt(Math.abs(x), d)}${u} vs prev`;
  };
  const run = NOT_RUNNING.includes(c.status) ? [ST[c.status].cls, ST[c.status].txt] : null;
  const st = (ok: [string, string]) => (run ?? ok) as [string, string];
  const setting = (p: string, k: string, d: number, u: string) => {
    const it = planItem(c, p);
    return it ? { s: `Plan → ${fmt(it.tgt, d)} ${u}`, st: st(["p-good", "In plan"]) } : { s: delta(k, d), st: st(["p-neutral", "No change"]) };
  };
  const calcSt: [string, string] = advHas(c, "calciner") ? ["p-warn", "Calciner alert"] : breach(c, "calciner_temp") ? ["p-crit", "Outside band"] : ["p-good", "No alert"];
  // a move the pipeline found but held back (client limits, small gain, …): say why instead of "no saving"
  const held: string | null = (c.withheld ?? [])[0]?.cat ?? null;
  const phRec = (c.recs ?? []).find((x: any) => x.p === "ph_fan_rpm");
  const cards = pipe === "power" ? [
    { t: "PH Fan Motor Drive", ic: "fan", c: blue, v: fmt(c.kw, 1), u: "kW", s: `Model ${fmt(c.kw_pred, 1)} kW`,
      st: st(r0 ? ["p-good", `Save ${fmt(r0.kw, 1)} kW`] : held ? ["p-warn", `Held: ${held}`] : ["p-neutral", "No move"]), k: "kw" },
    { t: "PH Fan Speed", ic: "fan", c: blue, v: fmt(c.rpm, 1), u: "RPM", s: phRec ? `Target ${fmt(phRec.tgt, 1)} RPM` : delta("rpm", 1),
      st: st(phRec ? ["p-good", "Suggestion"] : r0 ? ["p-neutral", `Move on ${r0.label ?? r0.p}`] : ["p-neutral", "No change"]), k: "rpm" },
    { t: "Kiln Feed", ic: "feed", c: green, tint: "tint-green", v: fmt(c.feed, 1), u: "t/h", s: delta("feed", 2),
      st: st(c.steady === false ? ["p-warn", "Kiln moving"] : ["p-good", "Steady"]), k: "feed" },
    { t: "Calciner Temp", ic: "temp", c: orange, tint: "tint-orange", v: fmt(c.calc, 1), u: "°C", s: delta("calc", 1, " °C"), st: st(calcSt), k: "calc" },
    { t: "Excess Air", ic: "air", c: orange, v: fmt(c.ea, 1), u: "%", s: delta("ea", 1, "%"),
      st: st(advHas(c, "excess air") ? ["p-warn", "Advisory"] : ["p-good", "No advisory"]), k: "ea" },
  ] : [
    { t: "Kiln Feed", ic: "feed", c: green, tint: "tint-green", v: fmt(c.feed, 2), u: "t/h",
      s: c.status === "suggest" ? `Plan target ${fmt(c.target_feed, 2)} t/h` : delta("feed", 2),
      st: st(c.status === "suggest" ? ["p-good", `+${fmt(c.gain, 2)} t/h`] : ["p-neutral", "Hold"]), k: "feed" },
    { t: "Kiln Petcoke", ic: "fire", c: orange, tint: "tint-orange", v: fmt(c.petcoke, 2), u: "t/h", ...setting("kiln_petcoke", "petcoke", 2, "t/h"), k: "petcoke" },
    { t: "Kiln Speed", ic: "rot", c: blue, v: fmt(c.kiln_rpm, 2), u: "RPM", ...setting("kiln_main_motor_rpm", "kiln_rpm", 2, "RPM"), k: "kiln_rpm" },
    { t: "Calciner Temp", ic: "temp", c: orange, v: fmt(c.calc, 1), u: "°C", s: delta("calc", 1, " °C"), st: st(calcSt), k: "calc" },
    { t: "Free Lime", ic: "lab", c: blue, v: fmt(c.free_lime, 2), u: "%", s: delta("free_lime", 2, "%"),
      st: st(breach(c, "free_lime") ? ["p-crit", "Outside client band"] : advHas(c, "free lime") ? ["p-warn", "Quality gate"] : ["p-good", "In client band"]), k: "free_lime" },
  ];
  return (
    <section className="kpis">
      {cards.map(k => (
        <div key={k.t} className={`card kpi ${(k as any).tint ?? ""}`}>
          <div className="t"><span className="ic" style={{ background: k.c[1], color: k.c[0] }}><KpiIcon k={k.ic} /></span>{k.t}</div>
          <div className="v">{k.v}<small>{k.u}</small></div>
          <div className="row">
            <div style={{ minWidth: 0 }}><div className="s">{k.s}</div><div style={{ marginTop: 5 }}><span className={`pill ${k.st[0]}`}>{k.st[1]}</span></div></div>
            <Spark vals={C.map(x => x[k.k] ?? null)} color={k.c[0]} sel={sel} />
          </div>
        </div>
      ))}
    </section>
  );
}


/* ── middle widgets: built only from the recommendation output of these cycles ── */
function RecWidgets({ C, pipe, sel, onSelect }: { C: Cycle[]; pipe: Pipe; sel: number; onSelect: (i: number) => void }) {
  const isP = pipe === "power";
  const acc = (() => {
    const err = C.map(c => { const a = isP ? c.kw : c.feed, p = isP ? c.kw_pred : c.feed_pred;
      return a && p ? Math.abs(p - a) / a * 100 : null; });
    const sg = C.map(c => { const a = isP ? c.kw : c.feed, p = isP ? c.kw_pred : c.feed_pred; return a && p ? (p - a) / a * 100 : null; })
      .filter((x): x is number => x !== null);
    const ok = err.filter((x): x is number => x !== null);
    return { err, n: ok.length, mape: ok.length ? ok.reduce((s, x) => s + x, 0) / ok.length : null,
      worst: ok.length ? Math.max(...ok) : null, bias: sg.length ? sg.reduce((s, x) => s + x, 0) / sg.length : null };
  })();
  const val = (c: Cycle): number | null => (c.status !== "suggest" ? null : isP ? c.recs?.[0]?.kw ?? null : c.gain ?? null);
  const vals = C.map(val), got = vals.filter((v): v is number => v !== null).sort((a, b) => a - b);
  const med = got.length ? (got.length % 2 ? got[(got.length - 1) / 2] : (got[got.length / 2 - 1] + got[got.length / 2]) / 2) : null;
  const mx = Math.max(1e-9, ...got);
  // outcomes
  const order: Status[] = ["suggest", "hold", "restarting", "no_data", "stopped"];
  const counts = order.map(s => [s, C.filter(c => c.status === s).length] as const).filter(([, n]) => n > 0);
  let off = 0; const R = 34, L = 2 * Math.PI * R;
  return (
    <section className="perf">
      <div className="card pcard">
        <div className="t"><span className="ic" style={{ background: "var(--k-EAF1FF)", color: "var(--k-2563EB)" }}><KpiIcon k={isP ? "fan" : "feed"} /></span>
          {isP ? "Saving found per cycle" : "Feed gain per cycle"}<span className="grow" /><span className="pill p-good">{got.length} / {C.length}</span></div>
        <div className="row" style={{ alignItems: "center" }}>
          <div><div className="v">{fmt(med, isP ? 1 : 2)}<small>{isP ? "kW typical" : "t/h typical"}</small></div>
            <div className="s">{got.length ? `up to ${fmt(got[got.length - 1], isP ? 1 : 2)} ${isP ? "kW" : "t/h"} · click a bar` : "no move passed every check"}</div></div>
          <svg className="mbars" viewBox={`0 0 ${C.length * 6} 40`} preserveAspectRatio="none" aria-label="saving per cycle">
            {vals.map((v, i) => (
              <rect key={i} x={i * 6 + 1} width={4} y={v === null ? 37 : 40 - Math.max(3, (v / mx) * 38)} height={v === null ? 3 : Math.max(3, (v / mx) * 38)}
                rx={1.5} fill={v === null ? "var(--k-E2E8F0)" : i === sel ? "var(--k-1D4ED8)" : "#60A5FA"} style={{ cursor: "pointer" }} onClick={() => onSelect(i)}>
                <title>{when(C[i].t).time} — {v === null ? ST[C[i].status as Status].txt : `${fmt(v, isP ? 1 : 2)} ${isP ? "kW" : "t/h"}`}</title></rect>
            ))}
          </svg>
        </div>
      </div>
      <div className="card pcard">
        <div className="t"><span className="ic" style={{ background: "var(--k-E7F6EC)", color: "var(--k-15803D)" }}><StatusIcon s="suggest" /></span>Cycle outcomes
          <span className="grow" /><span className="muted" style={{ fontSize: 11.5 }}>{C.length} cycles</span></div>
        <div className="donutrow">
          <svg width="62" height="62" viewBox="0 0 84 84" aria-label="cycle outcomes">
            <circle cx="42" cy="42" r={R} fill="none" stroke="var(--k-EEF2F7)" strokeWidth="11" />
            {counts.map(([s, n]) => { const len = (n / C.length) * L, el = (
              <circle key={s} cx="42" cy="42" r={R} fill="none" stroke={ST[s].fg} strokeOpacity={s === "hold" ? 0.35 : 0.9} strokeWidth="11"
                strokeDasharray={`${Math.max(0, len - 2)} ${L}`} strokeDashoffset={-off} transform="rotate(-90 42 42)"><title>{ST[s].txt}: {n}</title></circle>);
              off += len; return el; })}
            <text x="42" y="40" textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--k-0F172A)">{Math.round((got.length / C.length) * 100)}%</text>
            <text x="42" y="54" textAnchor="middle" fontSize="8.5" fill="var(--k-64748B)">with a move</text>
          </svg>
          <ul className="olist">{counts.map(([s, n]) => (
            <li key={s}><i style={{ background: ST[s].fg, opacity: s === "hold" ? 0.45 : 1 }} />{ST[s].txt}<b>{n}</b></li>))}</ul>
        </div>
      </div>
      <div className="card pcard">
        <div className="t"><span className="ic" style={{ background: "var(--k-EAF1FF)", color: "var(--k-2563EB)" }}><KpiIcon k="lab" /></span>Prediction accuracy
          <span className="grow" /><span className={`pill ${acc.mape !== null && acc.mape <= 2 ? "p-good" : "p-warn"}`}>{acc.n} cycles</span></div>
        <div className="row" style={{ alignItems: "center" }}>
          <div><div className="v">{fmt(acc.mape, 2)}<small>% avg error</small></div>
            <div className="s">worst {fmt(acc.worst, 1)}% · bias {acc.bias !== null && acc.bias > 0 ? "+" : "−"}{fmt(Math.abs(acc.bias ?? 0), 1)}%</div></div>
          <svg className="mbars" viewBox={`0 0 ${C.length * 6} 40`} preserveAspectRatio="none" aria-label="error per cycle">
            {acc.err.map((e, i) => (
              <rect key={i} x={i * 6 + 1} width={4} y={e === null ? 37 : 40 - Math.max(3, (e / Math.max(1e-9, acc.worst ?? 1)) * 38)} height={e === null ? 3 : Math.max(3, (e / Math.max(1e-9, acc.worst ?? 1)) * 38)}
                rx={1.5} fill={e === null ? "var(--k-E2E8F0)" : i === sel ? "var(--k-1D4ED8)" : "var(--k-A5B4FC)"} style={{ cursor: "pointer" }} onClick={() => onSelect(i)}>
                <title>{when(C[i].t).time} — error {fmt(e, 2)}%</title></rect>))}
          </svg>
        </div>
      </div>
    </section>
  );
}

/* ── kiln health: only what the pipeline itself reported for this cycle ── */
function Health({ C, sel }: { C: Cycle[]; pipe: Pipe; sel: number; bands: Bands }) {
  const c = C[sel];
  const hi = (c.adv ?? []).filter((a: any) => ["CRITICAL", "HIGH"].includes(a.pr)).length;
  const checks: { k: string; ok: boolean | null; d: string }[] = [
    { k: "Kiln running", ok: !NOT_RUNNING.includes(c.status), d: NOT_RUNNING.includes(c.status) ? `${ST[c.status].txt}` : "Run gate: running" },
    { k: "Steady state", ok: c.steady ?? null, d: c.steady === false ? `Moving: ${(c.moving ?? []).join(", ") || "yes"}` : c.steady ? "Nothing moved in 30 min" : "not reported" },
    { k: "Client limits", ok: (c.breaches?.length ?? 0) === 0, d: c.breaches?.length ? `${c.breaches.length} live reading(s) outside band` : "All live readings in band" },
    { k: "Sensors", ok: c.sensors ? c.sensors.length === 0 : null, d: c.sensors?.length ? c.sensors.map((x: string) => x.replace(/_/g, " ")).join(", ") : "No sensor flags" },
    { k: "Alerts", ok: hi === 0, d: hi ? `${hi} high/critical advisory(ies)` : "No high or critical advisory" },
  ];
  const known = checks.filter(x => x.ok !== null), okN = known.filter(x => x.ok).length;
  const frac = known.length ? okN / known.length : 0, R = 44, L = Math.PI * R;
  const col = frac >= 0.8 ? "var(--k-15803D)" : frac >= 0.6 ? "var(--k-B45309)" : "var(--k-B91C1C)";
  return (
    <div className="card health">
      <div className="hd"><h2><Svg fill="none" stroke="var(--k-2563EB)" sw={2}><path d="M3 12h4l3-8 4 16 3-8h4" /></Svg>Kiln Health</h2>
        <span className="grow" /><span className="muted" style={{ fontSize: 11.5 }}>selected cycle</span></div>
      <div className="hbody">
        <div className="gauge">
          <svg viewBox="0 0 110 64" width="120" height="70" aria-hidden="true">
            <path d={`M11 58 A${R} ${R} 0 0 1 99 58`} fill="none" stroke="var(--k-E2E8F0)" strokeWidth={10} strokeLinecap="round" />
            <path d={`M11 58 A${R} ${R} 0 0 1 99 58`} fill="none" stroke={col} strokeWidth={10} strokeLinecap="round"
              strokeDasharray={`${frac * L} ${L}`} />
          </svg>
          <div className="gv"><b>{okN}</b>/{known.length}</div>
          <div className="gl" style={{ color: col }}>checks OK</div>
        </div>
        <ul className="hl">
          {checks.map(x => (
            <li key={x.k} title={x.d}>
              <span style={{ color: x.ok === null ? "var(--k-94A3B8)" : x.ok ? "var(--k-15803D)" : "var(--k-B45309)" }}>
                <StatusIcon s={x.ok === null ? "info" : x.ok ? "suggest" : "warn"} /></span>
              <div><b>{x.k}</b><small>{x.d}</small></div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ── recommendation list (newest first) ─────────────────────────────────── */
function recTitle(c: Cycle, pipe: Pipe) {
  if (pipe === "power") {
    const r = c.recs[0];
    return { title: `${r.tgt < r.cur ? "Reduce" : "Increase"} ${r.label} ${fmt(r.cur, 1)} → ${fmt(r.tgt, 1)} ${r.unit}`,
      sub: `Saves ${fmt(r.kw, 1)} kW · ₹${fmt(r.inr_h, 0)}/h · wait ${r.steps?.[0]?.wait ?? "—"} min`, conf: r.conf as string };
  }
  return { title: `Raise kiln feed ${fmt(c.feed, 2)} → ${fmt(c.target_feed, 2)} t/h (${c.plan.length} steps)`,
    sub: `+${fmt(c.gain, 2)} t/h · ${c.plan.reduce((s: number, x: any) => s + (x.wait || 0), 0)} min in total`, conf: c.conf as string };
}

function RecList({ C, pipe, sugg, sel, onOpen, onAll }: { C: Cycle[]; pipe: Pipe; sugg: number[]; sel: number;
  onOpen: (i: number) => void; onAll: () => void }) {
  const list = [...sugg].reverse();
  return (
    <div className="card reclist">
      <div className="hd rhd"><h2><Svg fill="#fff"><path d="M12 2l2.2 6.3L20 10l-5.8 1.8L12 18l-2.2-6.2L4 10l5.8-1.7z" /></Svg>AI Recommendations</h2>
        <span className="grow" /><span className="cnt">{sugg.length}</span></div>
      <div className="ritems">
        {list.length === 0 && <div className="muted" style={{ padding: 10 }}>No change passed every check in these cycles. Open “View all” to see why each cycle held.</div>}
        {list.slice(0, 4).map(i => {
          const x = recTitle(C[i], pipe), w = when(C[i].t);
          return (
            <Link key={i} className={`ritem ${i === sel ? "on" : ""}`} style={{ textDecoration: "none" }}
              href={`/recommendations/${pipe === "power" ? "power" : "productivity"}?at=${encodeURIComponent(C[i].t)}`}>
              <span className="ri"><StatusIcon s="suggest" /></span>
              <span className="rt"><b>{x.title}</b><small>{w.short} {w.time} · {x.sub}</small></span>
              <span className={`pill ${confCls(x.conf)}`}>{x.conf || "—"}</span>
            </Link>
          );
        })}
      </div>
      <Link className="btn primary wide" style={{ textAlign: "center", textDecoration: "none" }} href={`/recommendations/${pipe === "power" ? "power" : "productivity"}`}>View All Recommendations ({sugg.length}) →</Link>
    </div>
  );
}

/* ── process parameters table ───────────────────────────────────────────── */
function Params({ c, bands }: { c: Cycle; bands: Bands }) {
  type Row = { label: string; v: number | null; unit: string; d: number; field?: string; client?: any };
  const rows: Row[] = [
    ...(c.breaches ?? []).map((b: any) => ({ label: String(b.p).replace(/_/g, " "), v: b.v, unit: b.unit, d: 2, client: b })),
    { label: "Calciner temp", v: c.calc, unit: "°C", d: 1, field: "calciner_temp" },
    ...(c.params ?? []).map((p: any) => ({ label: p.label, v: p.v, unit: p.unit, d: Math.abs(p.v ?? 0) >= 100 ? 0 : p.unit === "%" ? 1 : 2, field: p.field })),
  ];
  return (
    <div className="card">
      <div className="hd"><h2><Svg fill="none" stroke="var(--k-2563EB)" sw={2}><path d="M4 6h16M4 12h16M4 18h16" /></Svg>Process Parameters</h2>
        <span className="grow" /><span className="muted" style={{ fontSize: 11.5 }}>usual = this plant, similar feed</span></div>
      <table className="pt">
        <thead><tr><th>Parameter</th><th>Value</th><th>Usual range</th><th>Status</th></tr></thead>
        <tbody>{rows.slice(0, 7).map((r, k) => {
          const u = r.field ? usual(bands, r.field, c.feed) : null;
          let st: [string, string] | null = null, rng = "—";
          if (r.client) { st = ["p-crit", "Outside client band"]; rng = `client ${fmt(r.client.lo, 2)}–${fmt(r.client.hi, 2)}`; }
          else if (u && r.v !== null) {
            rng = `${fmt(u.lo, r.d)} – ${fmt(u.hi, r.d)}`;
            st = r.v < u.lo ? ["p-warn", "Below usual"] : r.v > u.hi ? ["p-warn", "Above usual"] : ["p-good", "Usual"];
          }
          return (
            <tr key={k}><td>{r.label}</td><td className="num">{fmt(r.v, r.d)} <span className="muted">{r.unit}</span></td>
              <td className="muted" title={u ? `P10–P90 of ${u.n?.toLocaleString("en-IN")} running minutes${u.feedBased ? " at similar feed" : ""}` : ""}>{rng}</td>
              <td>{st ? <span className={`pill ${st[0]}`}>{st[1]}</span> : <span className="muted">no range</span>}</td></tr>);
        })}</tbody>
      </table>
    </div>
  );
}

/* ── alerts & events across cycles (new ones only, newest first) ────────── */
type Ev = { i: number; t: string; text: string; kind: [string, string] };
function buildEvents(C: Cycle[], pipe: Pipe): Ev[] {
  const out: Ev[] = [];
  let prevTypes = new Set<string>(), prevStatus = "";
  C.forEach((c, i) => {
    if (c.status !== prevStatus && NOT_RUNNING.includes(c.status))
      out.push({ i, t: c.t, text: `${ST[c.status as Status].txt}: ${c.why || "no advice"}`, kind: ["p-crit", ST[c.status as Status].txt] });
    if (c.status === "suggest") out.push({ i, t: c.t, text: recTitle(c, pipe).title, kind: ["p-good", "Suggestion"] });
    const types = new Set<string>();
    for (const b of c.breaches ?? []) {
      const key = "b:" + b.p; types.add(key);
      if (!prevTypes.has(key)) out.push({ i, t: c.t, text: `${String(b.p).replace(/_/g, " ")} outside client band (${fmt(b.v, 2)} ${b.unit})`, kind: ["p-crit", "Limit"] });
    }
    for (const a of c.adv ?? []) {
      if (!["CRITICAL", "HIGH"].includes(a.pr) && !a.plant) continue;
      const key = "a:" + a.type; types.add(key);
      const recent = out.slice(-6).some(e => e.text.toLowerCase() === a.type.toLowerCase());   // flapping on/off
      if (!prevTypes.has(key) && !recent) out.push({ i, t: c.t, text: a.type.charAt(0).toUpperCase() + a.type.slice(1),
        kind: a.pr === "CRITICAL" ? ["p-crit", "Critical"] : a.pr === "HIGH" ? ["p-warn", "Warning"] : ["p-info", "Advisory"] });
    }
    prevTypes = types; prevStatus = c.status;
  });
  return out.reverse();
}

function Events({ ev, onPick, onAll }: { ev: Ev[]; onPick: (i: number) => void; onAll: () => void }) {
  return (
    <div className="card">
      <div className="hd"><h2><Svg fill="var(--k-B91C1C)"><path d="M12 2a7 7 0 00-7 7v4l-2 3h18l-2-3V9a7 7 0 00-7-7zm0 20a3 3 0 003-3H9a3 3 0 003 3z" /></Svg>Recent Alerts &amp; Events</h2>
        <span className="grow" /><button className="link" onClick={onAll}>View all →</button></div>
      <div className="evl">
        {ev.length === 0 && <div className="muted">No alerts in these cycles.</div>}
        {ev.slice(0, 7).map((e, k) => (
          <button key={k} className="evi" onClick={() => onPick(e.i)} title={e.text}>
            <span className="dot" style={{ background: e.kind[0] === "p-good" ? "var(--k-15803D)" : e.kind[0] === "p-crit" ? "var(--k-B91C1C)" : e.kind[0] === "p-warn" ? "var(--k-DB6A12)" : "var(--k-2563EB)" }} />
            <span className="et">{when(e.t).time}</span><span className="ex">{e.text}</span><span className={`pill ${e.kind[0]}`}>{e.kind[1]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ── "view all" window: every recommendation / every cycle / every event ── */
function AllModal({ C, pipe, sugg, ev, tab, setTab, onPick, onClose }: { C: Cycle[]; pipe: Pipe; sugg: number[]; ev: Ev[];
  tab: "recs" | "cycles" | "events"; setTab: (t: "recs" | "cycles" | "events") => void; onPick: (i: number) => void; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const idx = tab === "recs" ? [...sugg].reverse() : C.map((_, i) => C.length - 1 - i);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal card" role="dialog" aria-modal="true" aria-label="All recommendations" onClick={e => e.stopPropagation()}>
        <div className="hd"><h2>{pipe === "power" ? "Power" : "Productivity"} — all recommendations</h2><span className="grow" />
          <button className="btn" onClick={onClose}>✕ Close</button></div>
        <div className="tabs" style={{ alignSelf: "flex-start", marginBottom: 10 }}>
          {([["recs", `Recommendations (${sugg.length})`], ["cycles", `All cycles (${C.length})`], ["events", `Alerts & events (${ev.length})`]] as const).map(([k, l]) => (
            <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>))}
        </div>
        <div className="mbody">
          {tab === "events" ? (
            <table className="dt"><thead><tr><th>Time</th><th>Event</th><th>Type</th><th /></tr></thead>
              <tbody>{ev.map((e, k) => (
                <tr key={k}><td>{when(e.t).date} {when(e.t).time}</td><td>{e.text}</td><td><span className={`pill ${e.kind[0]}`}>{e.kind[1]}</span></td>
                  <td><button className="btn" onClick={() => onPick(e.i)}>Open cycle</button></td></tr>))}</tbody></table>
          ) : idx.length === 0 ? <div className="muted">No change passed every check in these cycles. See “All cycles”.</div> : (
            <table className="dt"><thead><tr><th>Time</th><th>Result</th><th>Recommendation / reason</th><th>Benefit</th><th>Confidence</th><th /></tr></thead>
              <tbody>{idx.map(i => {
                const c = C[i], w = when(c.t), s = c.status === "suggest" ? recTitle(c, pipe) : null;
                return (
                  <tr key={i}><td style={{ whiteSpace: "nowrap" }}>{w.date} {w.time}</td><td><Pill s={c.status as Status} /></td>
                    <td>{s ? <b>{s.title}</b> : <span className="muted">{c.why || c.hold || (c.withheld?.[0] ? `${c.withheld[0].label}: ${c.withheld[0].reason}` : "No change passed every check")}</span>}</td>
                    <td>{s ? s.sub : "—"}</td><td>{s ? <span className={`pill ${confCls(s.conf)}`}>{s.conf}</span> : "—"}</td>
                    <td><button className="btn" onClick={() => onPick(i)}>Details</button></td></tr>
                );
              })}</tbody></table>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── page ─────────────────────────────────────────────────────────────── */
export default function Dashboard({ pipe }: { pipe: Pipe }) {
  const [C, setC] = useState<Cycle[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [bands, setBands] = useState<Bands>({ calciner: { lo: 758, hi: 796 }, free_lime_max: 5 });
  const [tab, setTab] = useState<string>("");
  const [detail, setDetail] = useState<DetailTab | null>(null);
  const [all, setAll] = useState<"recs" | "cycles" | "events" | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const poll = parseInt(process.env.NEXT_PUBLIC_POLL_INTERVAL ?? "60000", 10) || 60000;

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setTab(q.get("view") ?? "");
    const d = q.get("detail"), a = q.get("all");
    if (d && d in TAB_LABEL) setDetail(d as DetailTab);
    if (a === "recs" || a === "cycles" || a === "events") setAll(a);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/cycles?pipe=${pipe}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? res.statusText);
      setC(json.cycles); if (json.bands) setBands(json.bands); setErr(null);
    } catch (e) { setErr(String(e)); }
  }, [pipe]);
  useEffect(() => { load(); const id = setInterval(load, poll); return () => clearInterval(id); }, [load, poll]);

  const sugg = useMemo(() => (C ?? []).map((c, i) => (c.status === "suggest" ? i : -1)).filter(i => i >= 0), [C]);
  useEffect(() => { if (C && C.length && (sel === null || sel >= C.length)) setSel(C.length - 1); }, [C, sel]);
  const ev = useMemo(() => (C ? buildEvents(C, pipe) : []), [C, pipe]);

  useLayoutEffect(() => {
    const fit = () => {
      const s = Math.min(window.innerWidth / 1600, window.innerHeight / 900), st = stageRef.current;
      if (!st) return;
      // scale to the smaller side, then stretch the canvas to the window's shape so no empty bands are left
      st.style.transform = `scale(${s})`; st.style.left = "0px"; st.style.top = "0px"; st.style.width = `${window.innerWidth / s}px`; st.style.height = `${window.innerHeight / s}px`;
    };
    fit(); window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit);
  }, []);

  const views = useMemo(() => (C ? buildViews(C, pipe, bands) : []), [C, pipe, bands]);
  const mainView = views[0];
  const trendViews = views.slice(1);
  const view = trendViews.find(v => v.key === tab) ?? trendViews[0];
  const ready = C && C.length > 0 && sel !== null && sel < C.length;
  const c = ready ? C![sel!] : null, w = c ? when(c.t) : null;
  const times = useMemo(() => (C ?? []).map(x => when(x.t)), [C]);
  const stat = useMemo(() => (C ?? []).map(x => ST[x.status as Status].txt), [C]);
  const open = (i: number) => { setSel(i); setAll(null); setDetail("steps"); };

  return (
    <div id="stage" ref={stageRef}>
      <main className="v2">
        <div className="top">
          <Brand /><div><h1>Birla White <small className="kisub">Kiln Intelligence</small></h1></div>
          <span className="grow" />
          <PipeSwitch pipe={pipe} />
          <span className="grow" />
          <span className="chip live"><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: err ? "#EF4444" : "#22C55E", marginRight: 2 }} />
          {err ? "Mongo unreachable" : "Live"} · refreshes every {Math.round(poll / 1000)} s</span>
          {w && <span className="chip">{w.date}  {w.time}</span>}
          <ThemeToggle />
        </div>
        {!ready ? (
          <div className="loading" style={{ gridColumn: "1/3", gridRow: "2/6", position: "relative" }}>
            {err ? `Could not load recommendations: ${err}` : C && C.length === 0 ? "No recommendation documents yet." : "Loading recommendations…"}
          </div>
        ) : (
          <>
            <div className="kwrap"><Kpis C={C!} pipe={pipe} sel={sel!} /></div>
            <div className="card perfchart">
              <div className="hd">
                <h2><Svg fill="none" stroke="var(--k-2563EB)" sw={2}><path d="M3 17l5-6 4 3 5-7 4 4" /><path d="M3 21h18" /></Svg>Kiln Performance — {mainView.title.split(" — ")[0]}</h2>
                <span className="grow" />
                <div className="legend">{mainView.series.map(s => <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>)}</div>
              </div>
              <TrendChart view={mainView} times={times} status={stat} sel={sel!} onSelect={setSel} height={144} />
              <div className="strip">
                {C!.map((x, i) => (
                  <button key={i} className={`tile ${i === sel ? "on" : ""}`} style={{ background: ST[x.status as Status].bg, color: ST[x.status as Status].fg }}
                    title={`${times[i].date} ${times[i].time} — ${stat[i]}`} aria-label={`${times[i].date} ${times[i].time}: ${stat[i]}`} onClick={() => setSel(i)}>
                    <StatusIcon s={x.status as Status} /></button>
                ))}
              </div>
              <div className="tkey"><span>Cycles — click to open:</span>
                {(["suggest", "hold", "no_data", "stopped"] as Status[]).map(s => (
                  <span key={s}><b style={{ background: ST[s].bg, color: ST[s].fg }}><StatusIcon s={s} /></b>{s === "no_data" ? "No data / restarting" : ST[s].txt}</span>))}
              </div>
            </div>
            <RecWidgets C={C!} pipe={pipe} sel={sel!} onSelect={setSel} />
            <div className="rcol">
              <Health C={C!} pipe={pipe} sel={sel!} bands={bands} />
              <RecList C={C!} pipe={pipe} sugg={sugg} sel={sel!} onOpen={open} onAll={() => setAll("recs")} />
            </div>
            <section className="bottom2">
              <div className="card">
                <div className="hd"><h2><Svg fill="none" stroke="var(--k-2563EB)" sw={2}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Svg>Key Trends</h2>
                  <span className="grow" />
                  <div className="tabs">{trendViews.map(v => (
                    <button key={v.key} className={v.key === view.key ? "on" : ""} onClick={() => setTab(v.key)}>{v.tab}</button>))}</div>
                </div>
                <div className="legend" style={{ marginTop: -4 }}>
                  {view.series.map(s => <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>)}
                  {view.band && <span><i style={{ background: "var(--k-15803D)", opacity: 0.25, height: 8 }} />{view.band.label}</span>}
                  {view.limit && <span><i style={{ background: "var(--k-B91C1C)" }} />{view.limit.label}</span>}
                  {view.note && <span className="muted" style={{ fontWeight: 500 }}>{view.note}</span>}
                </div>
                <TrendChart view={view} times={times} status={stat} sel={sel!} onSelect={setSel} height={190} />
              </div>
              <Params c={c!} bands={bands} />
            </section>
            <div className="evcol"><Events ev={ev} onPick={i => { setSel(i); }} onAll={() => setAll("events")} /></div>
          </>
        )}
      </main>
      {all && C && (
        <AllModal C={C} pipe={pipe} sugg={sugg} ev={ev} tab={all} setTab={setAll} onPick={open} onClose={() => setAll(null)} />
      )}
      {detail && c && w && (
        <Details c={c} pipe={pipe} when={`${w.date} · ${w.time}`} tab={detail} setTab={setDetail} onClose={() => setDetail(null)} />
      )}
    </div>
  );
}
