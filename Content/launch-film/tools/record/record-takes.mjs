// Record several takes from a slow-clock demo server, one at a time, each starting at a chosen phase
// of the demo's 20 s loop (src/demo.mjs: conflict at 3.3 s, loop flagged at 12.8 s, held call at
// 14.6 s, reset at 19.4 s). Run nothing else meanwhile: a busy CPU drops captured frames, and every
// dropped frame is a visible hitch in the film. Check a take afterwards with gaps.mjs.
//
//   node tools/record/record-takes.mjs <plan.json> [--dry]
//
// plan.json: { "origin": "http://127.0.0.1:4395", "K": 40, "T0": <the server's SLOW_T0>,
//   "out": "<folder for takes>", "takes": [ { "name", "path": "/?quality=high", "w", "h", "dpr",
//   "secs", "starts": [[min, max], ...] (phases the capture may start at; omit for any),
//   "until": <phase the take must end by, optional>, "actions": [...] (see record-shots.mjs) } ] }
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const [planFile, flag] = process.argv.slice(2);
const plan = JSON.parse(readFileSync(planFile, "utf8"));
const { origin, K, T0, out } = plan;
const CYCLE = 20;
const WARMUP_MS = 25_000;
const STARTUP_MS = 2_500; // Chrome start and page navigation before the warm-up begins
const LEAD = (WARMUP_MS + STARTUP_MS) / 1000 / K; // demo seconds from launch to the first frame
const SETTLE = 1.5 / K; // demo seconds between one take ending and the next launch

const demoNow = () => (Date.now() - T0) / 1000 / K; // demo seconds since the server started
const phaseOf = (d) => ((d % CYCLE) + CYCLE) % CYCLE;

// The earliest demo time >= d at which this take's capture may start.
function earliest(take, d) {
  if (!take.starts) return d;
  let best = Infinity;
  for (const [a, b] of take.starts) {
    const base = d - phaseOf(d);
    for (const c of [base, base + CYCLE, base + 2 * CYCLE]) {
      const s = Math.max(c + a, d);
      if (s <= c + b && s < best) best = s;
    }
  }
  return best;
}

function simulate(order, d0) {
  let d = d0;
  const slots = [];
  for (const take of order) {
    const start = earliest(take, d + LEAD);
    slots.push({ take, start });
    d = start + take.secs + SETTLE;
  }
  return { end: d, slots };
}

function permutations(xs) {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

const d0 = demoNow();
let best = null;
for (const order of permutations(plan.takes)) {
  const sim = simulate(order, d0);
  if (!best || sim.end < best.end) best = sim;
}
const clock = (d) => new Date(T0 + d * 1000 * K).toLocaleTimeString();
console.log(`now: demo phase ${phaseOf(d0).toFixed(2)} s; finishes about ${clock(best.end)}`);
for (const { take, start } of best.slots) {
  console.log(`  ${take.name.padEnd(14)} phase ${phaseOf(start).toFixed(2)}-${phaseOf(start + take.secs).toFixed(2)}  capture ${clock(start)}`);
}
if (flag === "--dry") process.exit(0);

for (const { take } of best.slots) {
  const start = earliest(take, demoNow() + LEAD);
  const launchAt = T0 + (start - LEAD) * 1000 * K;
  const wait = launchAt - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const dir = path.join(out, take.name);
  console.log(`[${new Date().toLocaleTimeString()}] ${take.name}: capture at phase ${phaseOf(start).toFixed(2)} for ${take.secs} s`);
  const res = spawnSync(
    process.execPath,
    [
      path.join(here, "record-shots.mjs"),
      origin + take.path,
      dir,
      String(take.w),
      String(take.h),
      String(take.dpr),
      String(WARMUP_MS),
      String(Math.round(take.secs * 1000 * K)),
      JSON.stringify(take.actions ?? []),
    ],
    { env: { ...process.env, SLOW_K: String(K), SLOW_T0: String(T0) }, encoding: "utf8" },
  );
  const facts = (() => {
    try {
      return JSON.parse(readFileSync(path.join(dir, "state.json"), "utf8"));
    } catch {
      return [];
    }
  })();
  const first = facts[0];
  const actual = first ? phaseOf((first.wall * 1000 - first.ms - T0) / 1000 / K) : NaN;
  console.log(`  ${(res.stdout || res.stderr || "").trim().split("\n").at(-1)}; first frame at phase ${actual.toFixed(2)}`);
}
console.log(`[${new Date().toLocaleTimeString()}] all takes recorded`);
