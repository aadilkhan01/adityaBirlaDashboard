"use client";
import { useEffect, useRef, useState } from "react";

export type Series = { label: string; color: string; vals: (number | null)[]; dots?: boolean;
  from?: (number | null)[] };   // set → drawn as an arrow from `from` (actual) to `vals` (suggested), never joined
export type View = {
  key: string; tab: string; title: string; unit: string; dp: number;
  series: Series[];
  band?: { lo: number; hi: number; label: string };     // shaded "normal" range
  limit?: { v: number; label: string };                 // dashed limit line
  bars?: boolean;                                       // first series drawn as bars from 0
  note?: string;
};

const fmt = (v: number | null | undefined, d: number) =>
  v === null || v === undefined || Number.isNaN(v) ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });

/** One-axis trend over the cycles: lines (gaps where null), optional normal band / limit line, or bars. */
export default function TrendChart({ view, times, status, sel, onSelect, height = 176 }: {
  view: View; times: { date: string; time: string; short: string }[]; status: string[];
  sel: number; onSelect: (i: number) => void; height?: number;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(900);           // drawn at the card's real width so text never shrinks
  useEffect(() => {
    const el = boxRef.current; if (!el) return;
    const ro = new ResizeObserver(() => el.offsetWidth && setW(el.offsetWidth));
    ro.observe(el); setW(el.offsetWidth || 900); return () => ro.disconnect();
  }, []);
  const H = height, L = 48, R = 10, T = 8, B = 26, n = times.length;
  const svgRef = useRef<SVGSVGElement>(null);
  const [hov, setHov] = useState<{ i: number; left: number } | null>(null);
  const all = view.series.flatMap(s => s.vals).filter((v): v is number => v !== null && !Number.isNaN(v));
  if (view.band) all.push(view.band.lo, view.band.hi);
  if (view.limit) all.push(view.limit.v);
  if (view.bars) all.push(0);
  if (!all.length || n < 2) return <div ref={boxRef} className="muted" style={{ height: H }}>Not enough data for this view yet.</div>;

  const mn = Math.min(...all), mx = Math.max(...all), span = mx - mn || Math.abs(mx) || 1;
  const raw = span / 5, mag = 10 ** Math.floor(Math.log10(raw));
  const st = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= 5) ?? 10 * mag;
  const lo = Math.floor(mn / st) * st, hi = Math.max(Math.ceil(mx / st) * st, lo + st);
  const slot = (W - L - R) / (view.bars ? n : n - 1);
  const X = (i: number) => (view.bars ? L + slot * (i + 0.5) : L + i * slot);
  const Y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const ticks: number[] = [];
  for (let v = lo; v <= hi + st / 1e6; v += st) ticks.push(+v.toFixed(6));
  const tdp = st >= 1 ? 0 : st >= 0.1 ? 1 : 2;
  const path = (vals: (number | null)[]) =>
    vals.map((v, i) => (v === null ? "" : (i && vals[i - 1] !== null ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1))).join("");
  const idx = (clientX: number) => {
    const r = svgRef.current!.getBoundingClientRect(), x = ((clientX - r.left) * W) / r.width;
    return Math.max(0, Math.min(n - 1, view.bars ? Math.floor((x - L) / slot) : Math.round((x - L) / slot)));
  };
  const hw = hov ? times[hov.i] : null;

  return (
    <div ref={boxRef} style={{ position: "relative" }}>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={view.title}>
        {view.band && (
          <g>
            <rect x={L} width={W - L - R} y={Y(view.band.hi)} height={Math.max(1, Y(view.band.lo) - Y(view.band.hi))} fill="var(--k-15803D)" fillOpacity={0.08} />
            <text x={W - R - 6} y={Y(view.band.hi) + 13} textAnchor="end" fontSize={10.5} fontWeight={600} fill="var(--k-15803D)">{view.band.label}</text>
          </g>
        )}
        {ticks.map(v => (
          <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--grid)" />
            <text x={L - 7} y={Y(v) + 4} textAnchor="end" fontSize={11} fill="var(--k-64748B)">{v.toFixed(tdp)}</text></g>
        ))}
        {times.map((t, i) => (i % Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - L) / 120)))) === 0) && (
          <text key={i} x={X(i)} y={H - 8} textAnchor="middle" fontSize={10.5} fill="var(--k-64748B)">{t.short} {t.time}</text>
        ))}
        {view.limit && (
          <g>
            <line x1={L} x2={W - R} y1={Y(view.limit.v)} y2={Y(view.limit.v)} stroke="var(--k-B91C1C)" strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={W - R - 6} y={Y(view.limit.v) - 5} textAnchor="end" fontSize={10.5} fontWeight={600} fill="var(--k-B91C1C)">{view.limit.label}</text>
          </g>
        )}
        <line x1={X(sel)} x2={X(sel)} y1={T} y2={H - B} stroke="var(--k-2563EB)" strokeOpacity={0.35} strokeWidth={2} strokeDasharray="4 4" />
        {view.bars ? view.series[0].vals.map((v, i) => v !== null && v > 0 && (
          <path key={i} fill={view.series[0].color} opacity={i === sel || hov?.i === i ? 1 : 0.8}
            d={(() => { const w = Math.min(18, slot - 4), x0 = X(i) - w / 2, y0 = Y(v), yb = Y(0), r = Math.min(4, (yb - y0) / 2);
              return `M${x0} ${yb}V${y0 + r}Q${x0} ${y0} ${x0 + r} ${y0}H${x0 + w - r}Q${x0 + w} ${y0} ${x0 + w} ${y0 + r}V${yb}Z`; })()} />
        )) : view.series.map(s => (
          <g key={s.label}>
            {s.from ? s.vals.map((v, i) => {
              const f = s.from![i];
              if (v === null || f === null || f === undefined) return null;
              const y0 = Y(f), y1 = Y(v), dir = y1 > y0 ? 1 : -1, tip = Math.abs(y1 - y0) > 9 ? y1 - dir * 7 : y1;
              return (
                <g key={i}>
                  <line x1={X(i)} x2={X(i)} y1={y0} y2={tip} stroke={s.color} strokeWidth={2.5} strokeLinecap="round" />
                  {Math.abs(y1 - y0) > 9 && <path d={`M${X(i) - 5} ${y1 - dir * 8} L${X(i)} ${y1} L${X(i) + 5} ${y1 - dir * 8}Z`} fill={s.color} />}
                  <circle cx={X(i)} cy={y1} r={3} fill="var(--k-FFFFFF)" stroke={s.color} strokeWidth={2} />
                </g>);
            }) : <path d={path(s.vals)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
            {s.dots && !s.from && s.vals.map((v, i) => v !== null && <circle key={i} cx={X(i)} cy={Y(v)} r={4} fill={s.color} stroke="var(--k-FFFFFF)" strokeWidth={2} />)}
          </g>
        ))}
        {!view.bars && view.series.filter(s => !s.from).map(s => { const v = s.vals[hov ? hov.i : sel]; const i = hov ? hov.i : sel;
          return v !== null && v !== undefined && <circle key={s.label} cx={X(i)} cy={Y(v)} r={4.5} fill={s.color} stroke="var(--k-FFFFFF)" strokeWidth={2} />; })}
        {hov && <line x1={X(hov.i)} x2={X(hov.i)} y1={T} y2={H - B} stroke="var(--k-94A3B8)" />}
        <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="transparent" style={{ cursor: "pointer" }}
          onMouseMove={e => {
            const card = svgRef.current!.parentElement!, cr = card.getBoundingClientRect(), sc = cr.width / card.offsetWidth;
            const px = (e.clientX - cr.left) / sc;
            setHov({ i: idx(e.clientX), left: px > card.offsetWidth - 200 ? px - 190 : px + 14 });
          }}
          onMouseLeave={() => setHov(null)} onClick={e => onSelect(idx(e.clientX))} />
      </svg>
      {hov && hw && (
        <div className="tip" style={{ display: "block", left: hov.left, top: 10 }}>
          <b>{hw.date} · {hw.time}</b>
          {view.series.map(s => (
            <div className="ln" key={s.label}><span><i style={{ background: s.color }} />{s.label}</span><span>{fmt(s.vals[hov.i], view.dp)} {view.unit}</span></div>
          ))}
          {view.band && <div className="ln" style={{ color: "var(--k-64748B)" }}><span>{view.band.label}</span><span>{fmt(view.band.lo, view.dp)}–{fmt(view.band.hi, view.dp)}</span></div>}
          {view.limit && <div className="ln" style={{ color: "var(--k-64748B)" }}><span>{view.limit.label}</span><span>{fmt(view.limit.v, view.dp)}</span></div>}
          <div className="ln" style={{ marginTop: 3, color: "var(--k-64748B)" }}><span>Result</span><span>{status[hov.i]}</span></div>
        </div>
      )}
    </div>
  );
}
