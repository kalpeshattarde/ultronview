// Cut a window of a slow-clock take straight from its raw frames, optionally in smooth slow motion.
// Usage: node segment.mjs <takeDir> <out.mp4> <fromS> <toS> <speed> [crf] [extraVf]
// fromS/toS are demo seconds from the take's first frame (the same clock as process.mjs output).
// speed < 1 stretches time; because the take was captured at ~48 fps, 0.62x still has ~30 unique fps.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const [takeDir, out, fromArg, toArg, speedArg, crfArg, extraVf] = process.argv.slice(2);
const from = Number(fromArg),
  to = Number(toArg),
  speed = Number(speedArg) || 1;
const meta = JSON.parse(readFileSync(path.join(takeDir, "frames.json"), "utf8"));
const K = meta.slowK || 1;
const t0 = meta.frames[0].t;
const all = meta.frames.map((f) => ({ ...f, v: (f.t - t0) / K }));
const frames = all.filter((f) => f.v >= from && f.v <= to);
if (frames.length < 2) throw new Error("no frames in window");
const lines = ["ffconcat version 1.0"];
for (let i = 0; i < frames.length; i++) {
  const dur = i + 1 < frames.length ? Math.max(frames[i + 1].v - frames[i].v, 0.001) / speed : 1 / 30;
  lines.push(`file '${path.join(takeDir, "frames", frames[i].file).replace(/\\/g, "/")}'`);
  lines.push(`duration ${dur.toFixed(6)}`);
}
lines.push(`file '${path.join(takeDir, "frames", frames.at(-1).file).replace(/\\/g, "/")}'`);
const list = path.join(takeDir, `concat-${from}-${to}.txt`);
writeFileSync(list, `${lines.join("\n")}\n`);
const vf = ["fps=30", extraVf, "format=yuv420p"].filter(Boolean).join(",");
const res = spawnSync(
  process.env.FFMPEG || "ffmpeg",
  ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-vf", vf,
   "-c:v", "libx264", "-preset", process.env.PRESET || "medium", "-threads", process.env.THREADS || "0",
   "-crf", crfArg ?? "18", "-g", "15", "-movflags", "+faststart", out],
  { stdio: "inherit" },
);
if (res.status !== 0) throw new Error("ffmpeg failed");
const span = (frames.at(-1).v - frames[0].v) / speed;
console.log(`${frames.length} frames, ${span.toFixed(2)}s at ${speed}x (${(frames.length / span).toFixed(1)} unique fps) -> ${out}`);
