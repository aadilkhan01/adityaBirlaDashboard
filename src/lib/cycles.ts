/**
 * Turns Pipeline-2 recommendation documents (kiln_recommendations) into the
 * per-cycle shape the dashboard renders. Server-only.
 */
export type Pipe = "power" | "prod";
export type Status = "suggest" | "hold" | "stopped" | "no_data" | "restarting";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Doc = Record<string, any>;

const LABELS: Record<string, [string, string]> = {
  ph_fan_rpm: ["PH fan speed", "RPM"], ah_fan_rpm: ["AH fan speed", "RPM"],
  primary_air_fan_rpm: ["Primary air fan", "RPM"], dryer_fan_rpm: ["Dryer fan speed", "RPM"],
  kiln_petcoke: ["Kiln petcoke", "t/h"], rsp_petcoke: ["Calciner petcoke", "t/h"],
  kiln_air_flow: ["Kiln air", ""], rsp_air_flow: ["Calciner air", ""],
  kiln_main_motor_rpm: ["Kiln speed", "RPM"], feed_rate: ["Kiln feed", "t/h"],
};
const label = (p: string) => LABELS[p]?.[0] ?? String(p ?? "").replace(/_/g, " ");
const unit = (p: string) => LABELS[p]?.[1] ?? "";
const num = (v: unknown, d = 2): number | null => {
  const n = Number(v);
  return v === null || v === undefined || !Number.isFinite(n) ? null : Math.round(n * 10 ** d) / 10 ** d;
};
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v ? String(v) : "");

function checks(cl: Doc | undefined) {
  return ((cl?.checks ?? []) as Doc[]).map(c => ({
    p: c.parameter, band: c.band, now: num(c.live_value, 3), exp: num(c.expected_after_move, 3), ok: !!c.passes,
    range: ((c.expected_range ?? []) as number[]).map(v => num(v, 3)), basis: c.basis ?? "",
  }));
}
function steps(rec: Doc) {
  const plan = (rec.staged_action_plan ?? []) as Doc[];
  if (plan.length)
    return plan.map(s => ({ n: String(s.sub_step), target: num(s.target_value, 3), wait: s.wait_minutes ?? null,
      cont: (s.continue_only_if ?? []) as string[], confirm: (s.confirm ?? []) as string[] }));
  return [{ n: "1", target: num(rec.recommended_value, 3), wait: rec.wait_minutes_after_action ?? null,
    cont: (rec.continue_only_if ?? []) as string[],
    confirm: ((rec.monitor_signals ?? []) as string[]).filter(m => m.startsWith("Confirm:")).map(m => m.slice(9)) }];
}
/** short "why held" group for a withheld reason (keyword match on the pipeline's own text) */
function category(r: string): string {
  const t = r.toLowerCase();
  if (t.includes("not done before")) return "Not done before";
  if (t.includes("client limit") || t.includes("headroom") || t.includes("limit")) return "Client limits";
  if (t.includes("training range") || t.includes("clipped") || t.includes("trained range")) return "Outside trained range";
  if (t.includes("steady") || t.includes("transition")) return "Kiln not steady";
  if (t.includes("kiln stopped") || t.includes("no data") || t.includes("restart")) return "Kiln not running";
  if (t.includes("calciner")) return "Calciner";
  if (t.includes("o₂") || t.includes("o2") || t.includes("sensor")) return "Sensor check";
  if (t.includes("gain") || t.includes("saving") || t.includes("below")) return "Benefit too small";
  return "Other check";
}
function runStatus(doc: Doc): [string, string] {
  const st = doc.kiln_run_status ?? {};
  return [st.status ?? "running", st.reason ?? ""];
}
function withheld(doc: Doc) {
  const seen = new Set<string>(), out: { p: string; label: string; reason: string; revisit: string; cat: string }[] = [];
  for (const w of (doc.withheld_recommendations ?? []) as Doc[]) {
    const key = `${w.parameter}|${String(w.reason ?? "").slice(0, 60)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ p: w.parameter ?? "", label: label(w.parameter ?? ""), reason: w.reason ?? "", revisit: w.revisit_condition ?? "",
      cat: category(String(w.reason ?? "")) });
  }
  return out;
}
const advisories = (doc: Doc) =>
  ((doc.advisories ?? []) as Doc[]).map(a => ({ type: String(a.type ?? "").replace(/_/g, " "), pr: a.priority ?? "INFO", msg: a.message ?? "",
    benefit: a.expected_benefit ?? "", plant: a.basis === "plant_data" }));
/** recommendations held back by the steady-state gate this cycle */
const deferred = (doc: Doc) =>
  ((doc.deferred_recommendations ?? []) as Doc[]).map(x => ({ label: label(x.parameter), unit: unit(x.parameter),
    cur: num(x.current_value), tgt: num(x.recommended_value) }));
const breaches = (doc: Doc) =>
  ((doc.client_threshold_breaches ?? []) as Doc[]).map(b => ({ p: b.parameter, v: b.value, lo: b.lo, hi: b.hi, unit: b.unit ?? "", dir: b.direction }));


/** current process readings shown in the "Process parameters" table: [label, field, unit, decimals, scale] */
const PARAMS: Record<string, [string, string, string, number, number][]> = {
  power: [["Kiln inlet temp", "kiln_inlet_temp", "°C", 0, 1], ["Kiln petcoke", "kiln_petcoke", "t/h", 2, 1],
          ["Calciner petcoke", "rsp_petcoke", "t/h", 2, 1], ["Primary air fan", "primary_air_fan_rpm", "RPM", 0, 1],
          ["O₂ change kiln→PH", "false_air_infiltration", "%", 2, 1], ["Excess air", "excess_air_pct", "%", 1, 1]],
  prod:  [["Kiln inlet temp", "kiln_inlet_temp", "°C", 0, 1], ["Calciner petcoke", "rsp_petcoke", "t/h", 2, 1],
          ["Kiln inlet O₂", "kiln_inlet_o2", "%", 2, 1], ["Kiln inlet CO", "k1_co_inlet", "%", 3, 1],
          ["Clinker whiteness", "clinker_whiteness", "%", 1, 1], ["Kiln air flow", "kiln_air_flow", "", 1, 1]],
};
const params = (cs: Doc, pipe: "power" | "prod") =>
  PARAMS[pipe].map(([lab, f, u, d, k]) => ({ label: lab, field: f, unit: u, v: num(Number(cs[f]) * k, d) }));

function power(doc: Doc) {
  const cs = doc.current_state ?? {};
  const [run, why] = runStatus(doc);
  const recs = ((doc.recommendations ?? []) as Doc[]).map(x => ({
    p: x.parameter, label: label(x.parameter), unit: unit(x.parameter),
    cur: num(x.current_value), tgt: num(x.recommended_value),
    kw: num(x.power_reduction_kw, 1), pct: num(x.power_reduction_pct, 2),
    inr_h: num(x.cost_saving_per_hour_inr, 0), pred_kw: num(x.predicted_power_at_recommendation, 1),
    conf: x.confidence ?? "", capped: String(x.savings_basis ?? "").startsWith("fan law"),
    history: x.history_evidence ?? "", timing: x.timing_basis ?? "",
    steps: steps(x), checks: checks(x.client_limits_check), nearest: (x.nearest_limits ?? []) as Doc[], margins: (x.limit_margins ?? []) as Doc[],
    monitor: (x.monitor_signals ?? []) as string[], action: x.action ?? "", maxStep: num(x.max_step_per_move),
    inr_m: num(x.cost_saving_per_month_inr, 0), past: x.history_check?.similar_past_moves ?? null,
    confBasis: x.confidence_basis ?? "", shap: x.shap_driver ?? null,
  }));
  const status = (run === "running" ? (recs.length ? "suggest" : "hold") : run) as Status;
  return {
    status, why: why || doc.hold_reason || "",
    kw: num(cs.ph_fan_kw_actual, 1), kw_pred: num(cs.ph_fan_kw_predicted, 1), rpm: num(cs.ph_fan_rpm, 1),
    feed: num(cs.feed_rate_actual), calc: num(cs.calciner_temp, 1), ea: num(cs.excess_air_pct, 1),
    regime: cs.operating_regime ?? "", recs, withheld: withheld(doc), adv: advisories(doc), breaches: breaches(doc),
    deferred: deferred(doc), hold: doc.hold_reason ?? "", params: params(cs, "power"),
    steady: doc.kiln_state?.steady ?? cs.is_steady_state ?? null,
    moving: Object.keys(doc.kiln_state?.moving ?? {}),
    sensors: Object.entries((cs.sensor_warnings ?? {}) as Record<string, boolean>).filter(([, v]) => v).map(([k]) => k),
  };
}

function prod(doc: Doc) {
  const cs = doc.current_state ?? {}, gc = doc.golden_constraint ?? {};
  const [run, why] = runStatus(doc);
  const plan = ((doc.recommendations ?? []) as Doc[]).map(x => ({
    p: x.parameter, label: label(x.parameter), unit: unit(x.parameter),
    cur: num(x.current_value), tgt: num(x.recommended_value), wait: x.wait_minutes_after_action ?? null,
    cont: (x.continue_only_if ?? []) as string[], history: x.history_evidence ?? "",
    monitor: (x.monitor_signals ?? []) as string[], action: x.action ?? "", timing: x.timing_basis ?? "",
    rationale: x.rationale ?? "",
  }));
  const status = (run === "running" ? (plan.length ? "suggest" : "hold") : run) as Status;
  return {
    status, why: why || gc.status || doc.hold_reason || "",
    feed: num(cs.feed_rate_actual), feed_pred: num(cs.feed_rate_predicted), calc: num(cs.calciner_temp, 1),
    petcoke: num(cs.kiln_petcoke), kiln_rpm: num(cs.kiln_main_motor_rpm), free_lime: num(cs.free_lime),
    gain: num(gc.proven_gain_tph), target_feed: num(gc.target_feed_rate), conf: gc.confidence ?? "",
    evidence: gc.evidence ?? "", note: doc.non_additivity_note ?? "",
    checks: checks(gc.client_limits), nearest: (gc.nearest_limits ?? []) as Doc[], margins: (gc.limit_margins ?? []) as Doc[], plan,
    recs: [] as unknown[], withheld: withheld(doc), adv: advisories(doc), breaches: breaches(doc),
    deferred: deferred(doc), hold: doc.hold_reason ?? "", params: params(cs, "prod"),
    ea: num(cs.excess_air_pct, 1), motor_load: num(Number(cs.kiln_motor_load_ratio) * 100, 1),
    steady: gc.kiln_state?.steady ?? cs.is_steady_state ?? null, moving: Object.keys(gc.kiln_state?.moving ?? {}),
    sensors: Object.entries((cs.sensor_warnings ?? {}) as Record<string, boolean>).filter(([, v]) => v).map(([k]) => k),
    proven: Array.isArray(gc.similar_proven_points) ? gc.similar_proven_points.length : num(gc.similar_proven_points, 0), order: (gc.execution_order ?? []) as string[],
  };
}

export function toCycle(doc: Doc, pipe: Pipe) {
  return { t: iso(doc.data_timestamp ?? doc.saved_at ?? doc.timestamp), saved: iso(doc.saved_at),
    ...(pipe === "power" ? power(doc) : prod(doc)) };
}
export type Cycle = ReturnType<typeof toCycle>;

export const TARGETS: Record<Pipe, string[]> = { power: ["ph_fan_kw"], prod: ["Kiln1_feed", "kiln1_feed"] };
