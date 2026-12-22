// Copies the pipeline-written band files into ./bands so a hosted build (Vercel) has them.
// Run after every pipeline_1 retrain:  npm run sync-data   (then commit ./bands and redeploy)
import { copyFileSync, existsSync } from "node:fs";
const files = [
  ["../kiln_pipeline_code/pipeline_1/artifacts/client_limits.json", "bands/client_limits_power.json"],
  ["../kiln_pipeline_productivity/pipeline_1/artifacts/client_limits.json", "bands/client_limits_prod.json"],
  ["../kiln_pipeline_code/pipeline_1/artifacts/plant_normal.json", "bands/plant_normal_power.json"],
  ["../kiln_pipeline_productivity/pipeline_1/artifacts/plant_normal.json", "bands/plant_normal_prod.json"],
];
for (const [src, dst] of files) {
  if (!existsSync(src)) { console.warn(`skip (missing): ${src}`); continue; }
  copyFileSync(src, dst); console.log(`${src} -> ${dst}`);
}
