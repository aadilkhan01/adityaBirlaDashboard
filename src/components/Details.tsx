"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, type ReactNode } from "react";

export type DetailTab = "steps" | "monitor" | "adv" | "withheld" | "limits";
const fmt = (v: any, d = 2) =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? "—"
    : Number(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const PR: Record<string, string> = { CRITICAL: "p-crit", HIGH: "p-warn", MEDIUM: "p-info" };

/** Everything the pipeline wrote for one cycle, grouped. */
export function detailCounts(c: any, pipe: "power" | "prod") {
  const items: any[] = pipe === "power" ? c.recs ?? [] : c.plan ?? [];
  const checks: any[] = pipe === "power" ? items.flatMap((r: any) => r.checks ?? []) : c.checks ?? [];
  return {
    steps: pipe === "power" ? items.reduce((s: number, r: any) => s + (r.steps?.length ?? 0), 0) : items.length,
    monitor: items.reduce((s: number, r: any) => s + (r.monitor?.length ?? 0), 0),
    adv: (c.adv?.length ?? 0) + (c.breaches?.length ?? 0),
    withheld: (c.withheld?.length ?? 0) + (c.deferred?.length ?? 0),
    limits: checks.length,
  };
}

export const TAB_LABEL: Record<DetailTab, string> = {
  steps: "Steps", monitor: "Monitoring", adv: "Advisories", withheld: "Withheld", limits: "Client limits",
};

export default function Details({ c, pipe, when, tab, setTab, onClose }: {
  c: any; pipe: "power" | "prod"; when: string; tab: DetailTab; setTab: (t: DetailTab) => void; onClose: () => void;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const items: any[] = pipe === "power" ? c.recs ?? [] : c.plan ?? [];
  const n = detailCounts(c, pipe);
  const empty = (t: string) => <div className="muted" style={{ padding: "18px 2px" }}>{t}</div>;

  let body: ReactNode;
  if (tab === "steps") {
    body = !items.length ? empty(c.status === "suggest" ? "No steps." : "No change suggested this cycle, so there are no steps. See Withheld for why.") :
      pipe === "power" ? items.map((r: any, k: number) => (
        <section key={k} className="dsec">
          <h3>{r.tgt < r.cur ? "Reduce" : "Increase"} {r.label}: {fmt(r.cur)} → {fmt(r.tgt)} {r.unit}</h3>
          {r.action && <p className="muted">{r.action}</p>}
          <table className="dt"><thead><tr><th>#</th><th>Set to</th><th>Wait</th><th>Confirm it worked</th><th>Continue only if</th></tr></thead>
            <tbody>{r.steps.map((s: any) => (
              <tr key={s.n}><td>{s.n}</td><td><b>{fmt(s.target)} {r.unit}</b></td><td>{s.wait ?? "—"} min</td>
                <td>{s.confirm?.length ? s.confirm.join("; ") : "—"}</td><td>{s.cont?.length ? s.cont.join(" and ") : "— (last step)"}</td></tr>
            ))}</tbody></table>
          <p className="muted">Wait times {r.timing || "—"}.{r.maxStep ? ` Largest single step ${fmt(r.maxStep)} ${r.unit} (90% of the plant's clean changes).` : ""}</p>
        </section>
      )) : (
        <section className="dsec">
          <h3>Raise kiln feed {fmt(c.feed)} → {fmt(c.target_feed)} t/h — apply in this order</h3>
          <table className="dt"><thead><tr><th>#</th><th>Change</th><th>Wait</th><th>Before the next step</th><th>Wait based on</th></tr></thead>
            <tbody>{items.map((x: any, k: number) => (
              <tr key={k}><td>{k + 1}</td><td><b>{x.label} {fmt(x.cur)} → {fmt(x.tgt)} {x.unit}</b></td><td>{x.wait ?? "—"} min</td>
                <td>{x.cont?.length ? x.cont.join(" and ") : "—"}</td><td>{x.timing || "—"}</td></tr>
            ))}</tbody></table>
          {c.note && <p className="muted">{c.note}</p>}
        </section>
      );
  } else if (tab === "monitor") {
    body = !n.monitor ? empty("No monitoring signals — nothing to change this cycle.") : items.map((r: any, k: number) => (
      <section key={k} className="dsec">
        <h3>While changing {r.label}</h3>
        <ul className="dl">{r.monitor.map((m: string, j: number) => {
          const [head, ...rest] = m.split(": ");
          const known = ["Confirm", "Before next move", "Next step only if", "Timing", "History"].includes(head);
          return <li key={j}>{known ? <><b>{head}:</b> {rest.join(": ")}</> : <><b>Watch:</b> {m}</>}</li>;
        })}</ul>
      </section>
    ));
  } else if (tab === "adv") {
    body = !n.adv ? empty("No advisories this cycle.") : (
      <div className="list">
        {(c.breaches ?? []).map((b: any, k: number) => (
          <div className="drow" key={`b${k}`}><span className="pill p-crit">Limit</span>
            <div><b>{String(b.p).replace(/_/g, " ")} outside client band</b>
              <div className="muted">Now {fmt(b.v)} {b.unit} · band {fmt(b.lo)}–{fmt(b.hi)} ({b.dir})</div></div></div>
        ))}
        {(c.adv ?? []).map((a: any, k: number) => (
          <div className="drow" key={k}><span className={`pill ${PR[a.pr] ?? "p-neutral"}`}>{a.pr}</span>
            <div><b style={{ textTransform: "capitalize" }}>{a.type}</b>{a.plant && <span className="pill p-good" style={{ marginLeft: 6 }}>plant data</span>}
              <div>{a.msg}</div>{a.benefit && <div className="muted">{a.benefit}</div>}</div></div>
        ))}
      </div>
    );
  } else if (tab === "withheld") {
    body = !n.withheld ? empty("Nothing withheld this cycle.") : (
      <div className="list">
        {(c.deferred ?? []).length > 0 && (
          <div className="drow"><span className="pill p-warn">Held</span>
            <div><b>Passed every check but held: {c.hold || "kiln not steady"}</b>
              <div>{c.deferred.map((d: any) => `${d.label} ${fmt(d.cur)} → ${fmt(d.tgt)} ${d.unit}`).join(" · ")}</div></div></div>
        )}
        {(c.withheld ?? []).map((w: any, k: number) => (
          <div className="drow" key={k}><span className="pill p-neutral">Withheld</span>
            <div><b>{w.label}</b><div>{w.reason}</div>{w.revisit && <div className="muted">Revisit when: {w.revisit}</div>}</div></div>
        ))}
      </div>
    );
  } else {
    const groups: { title: string; checks: any[] }[] = pipe === "power"
      ? items.map((r: any) => ({ title: `After ${r.label} ${fmt(r.cur)} → ${fmt(r.tgt)}`, checks: r.checks ?? [] }))
      : [{ title: "After the whole plan", checks: c.checks ?? [] }];
    body = !n.limits ? empty("No move this cycle, so no limit checks were run. Live readings outside a band are under Advisories.") :
      groups.map((g, k) => (
        <section key={k} className="dsec"><h3>{g.title} — {g.checks.filter(x => x.ok).length} / {g.checks.length} pass</h3>
          <table className="dt"><thead><tr><th>Client reading</th><th>Band</th><th>Now</th><th>Expected after</th><th>Result</th></tr></thead>
            <tbody>{g.checks.map((x: any, j: number) => (
              <tr key={j}><td>{String(x.p).replace(/_/g, " ")}</td><td>{x.band ?? "—"}</td><td>{fmt(x.now)}</td><td>{fmt(x.exp)}</td>
                <td><span className={`pill ${x.ok ? "p-good" : "p-crit"}`}>{x.ok ? "Pass" : "Fail"}</span></td></tr>
            ))}</tbody></table></section>
      ));
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal card" role="dialog" aria-modal="true" aria-label="Cycle details" onClick={e => e.stopPropagation()}>
        <div className="hd"><h2>Cycle details — {when}</h2><span className="grow" />
          <button className="btn" onClick={onClose} aria-label="Close">✕ Close</button></div>
        <div className="tabs" role="tablist" style={{ alignSelf: "flex-start", marginBottom: 10 }}>
          {(Object.keys(TAB_LABEL) as DetailTab[]).map(t => (
            <button key={t} role="tab" aria-selected={t === tab} className={t === tab ? "on" : ""} onClick={() => setTab(t)}>
              {TAB_LABEL[t]} ({n[t]})</button>
          ))}
        </div>
        <div className="mbody">{body}</div>
      </div>
    </div>
  );
}
