import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { TARGETS, toCycle, type Pipe } from "@/lib/cycles";

const DB = process.env.MONGODB_DB ?? "kiln";
const COL = process.env.RECOMMENDATIONS_COLLECTION ?? "kiln_recommendations";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Bundled copies of the pipeline band files (npm run sync-data), so a hosted build has them.
import pnProd from "../../../../bands/plant_normal_prod.json";
import pnPower from "../../../../bands/plant_normal_power.json";
import clPower from "../../../../bands/client_limits_power.json";
import clProd from "../../../../bands/client_limits_prod.json";

/** JSON objects from the comma-separated files in `env` if it is set (local runs), else the bundled copies. */
async function load(env: string | undefined, bundled: any[]): Promise<any[]> {
  if (!env) return bundled;
  const out: any[] = [];
  for (const f of env.split(",")) { try { out.push(JSON.parse(await readFile(f.trim(), "utf8"))); } catch { /* skip */ } }
  return out;
}

/** Normal bands for the charts: calciner (pipeline config) and excess air (plant_normal.json, P10–P90). */
async function bands() {
  const [clo, chi] = (process.env.CALCINER_NORMAL_C ?? "758,796").split(",").map(Number);
  const out: Record<string, unknown> = { calciner: { lo: clo, hi: chi }, free_lime_max: Number(process.env.FREE_LIME_MAX_PCT ?? 5) };
  const pn: any = { columns: {} };
  for (const j of await load(process.env.PLANT_NORMAL_FILE, [pnProd, pnPower])) { pn.rows ??= j.rows; pn.columns = { ...j.columns, ...pn.columns }; }
  out.normal = pn.columns;
  const ea = pn.columns?.excess_air_pct?.all, ct = pn.columns?.calciner_temp?.all;
  if (ea) out.excess_air = { lo: ea[0], typ: ea[1], hi: ea[2] };
  if (ct) out.calciner = { lo: Math.round(ct[0]), hi: Math.round(ct[2]) };   // plant data P10–P90
  out.plant_minutes = pn.rows ?? null;
  // the client bands exactly as the pipeline checks them (which side is enforced) — written by pipeline_1
  for (const j of await load(process.env.CLIENT_LIMITS_FILE, [clPower, clProd])) out.limits = { ...j, ...(out.limits as object ?? {}) };
  return out;
}

/** GET /api/cycles?pipe=power|prod — the latest cycles, oldest first. Read-only. */
export async function GET(req: Request) {
  const pipe = new URL(req.url).searchParams.get("pipe") as Pipe | null;
  if (pipe !== "power" && pipe !== "prod")
    return NextResponse.json({ error: "?pipe= must be power or prod", cycles: [] }, { status: 400 });
  if (!process.env.MONGODB_URI)
    return NextResponse.json({ error: "MONGODB_URI is not configured", cycles: [] }, { status: 503 });
  const limit = Math.min(Math.max(parseInt(process.env.CYCLES_LIMIT ?? "29", 10) || 29, 1), 200);
  try {
    const client = await (await import("@/lib/mongodb")).default();
    const docs = await client.db(DB).collection(COL)
      .find({ target: { $in: TARGETS[pipe] } })
      .sort({ saved_at: -1 })
      .limit(limit)
      .toArray();
    const cycles = docs.map(d => toCycle(d, pipe)).sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
    return NextResponse.json({ pipe, cycles, bands: await bands(), source: "mongodb" });
  } catch (err) {
    console.error("[/api/cycles]", err);
    // the full error (with host names) goes to the server log only
    return NextResponse.json({ error: "database unreachable — retrying", cycles: [] }, { status: 500 });
  }
}
