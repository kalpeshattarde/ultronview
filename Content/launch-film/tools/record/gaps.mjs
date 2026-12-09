// How smooth would a window of a slow-clock take play? A capture gap longer than ~50 ms (at 30 fps
// output) holds a frame and reads as a hitch. Usage:
//   node tools/record/gaps.mjs <takeDir> <from>-<to>[@speed] [<from>-<to>[@speed] ...]
// Times are demo seconds from the take's first frame (the clock process.mjs and segment.mjs use).
import { readFileSync } from "node:fs";
import path from "node:path";

const [takeDir, ...windows] = process.argv.slice(2);
const meta = JSON.parse(readFileSync(path.join(takeDir, "frames.json"), "utf8"));
const K = meta.slowK || 1;
const t0 = meta.frames[0].t;
const v = meta.frames.map((f) => (f.t - t0) / K);

for (const w of windows) {
  const [range, sp] = w.split("@");
  const [a, b] = range.split("-").map(Number);
  const speed = Number(sp) || 1;
  const s = v.filter((x) => x >= a && x <= b);
  const gaps = [];
  let max = 0;
  for (let i = 1; i < s.length; i++) {
    const g = (s[i] - s[i - 1]) / speed;
    max = Math.max(max, g);
    if (g > 0.05) gaps.push(`${((s[i - 1] - a) / speed).toFixed(2)}s:${Math.round(g * 1000)}ms`);
  }
  const len = (b - a) / speed;
  const verdict = max <= 0.05 ? "smooth" : max <= 0.07 ? "ok" : "HITCH";
  console.log(
    `${path.basename(takeDir)} ${a}-${b} @${speed}: ${len.toFixed(2)} s, ${(s.length / len).toFixed(1)} fps, worst ${Math.round(max * 1000)} ms ${verdict}` +
      (gaps.length ? `  [${gaps.join(" ")}]` : ""),
  );
}
