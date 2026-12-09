// Turn a slow-clock take into real-speed constant-30-fps footage, and report the demo's windows.
// Usage: node process.mjs <takeDir> <out.mp4> [crf]
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const [takeDir, out, crfArg] = process.argv.slice(2);
const crf = crfArg ?? "17";
const meta = JSON.parse(readFileSync(path.join(takeDir, "frames.json"), "utf8"));
const K = meta.slowK || 1;
const frames = meta.frames;
const t0 = frames[0].t;
const v = frames.map((f) => (f.t - t0) / K); // seconds of real demo time
const total = v.at(-1);

// Concat list with per-frame durations; ffmpeg's fps filter then makes it constant 30 fps.
const lines = ["ffconcat version 1.0"];
for (let i = 0; i < frames.length; i++) {
  const dur = i + 1 < frames.length ? Math.max(v[i + 1] - v[i], 0.001) : 1 / 30;
  lines.push(`file '${path.join(takeDir, "frames", frames[i].file).replace(/\\/g, "/")}'`);
  lines.push(`duration ${dur.toFixed(6)}`);
}
lines.push(`file '${path.join(takeDir, "frames", frames.at(-1).file).replace(/\\/g, "/")}'`);
const list = path.join(takeDir, "concat.txt");
writeFileSync(list, `${lines.join("\n")}\n`);

const ff = process.env.FFMPEG || "ffmpeg";
const res = spawnSync(
  ff,
  [
    "-v", "error", "-y",
    "-f", "concat", "-safe", "0", "-i", list,
    "-vf", "fps=30,format=yuv420p",
    "-c:v", "libx264", "-preset", "medium", "-crf", crf,
    "-g", "15", "-movflags", "+faststart",
    out,
  ],
  { stdio: "inherit" },
);
if (res.status !== 0) throw new Error("ffmpeg failed");

// Demo windows from the polled state (ms are recorder wall ms; divide by K for demo seconds).
let facts = [];
try {
  facts = JSON.parse(readFileSync(path.join(takeDir, "state.json"), "utf8"));
} catch {
  /* no state log */
}
facts.sort((a, b) => a.ms - b.ms);
for (const key of ["conflict", "loop", "hold"]) {
  const spans = [];
  let start = null;
  for (const f of facts) {
    const s = f.ms / 1000 / K;
    if (f[key] && start === null) start = s;
    if (!f[key] && start !== null) {
      spans.push([start, s]);
      start = null;
    }
  }
  if (start !== null) spans.push([start, facts.at(-1).ms / 1000 / K]);
  console.log(key.padEnd(8), spans.map(([a, b]) => `${a.toFixed(2)}-${b.toFixed(2)}s`).join("  ") || "none");
}
console.log(`footage ${total.toFixed(2)}s from ${frames.length} frames (${(frames.length / total).toFixed(1)} fps captured) -> ${out}`);
