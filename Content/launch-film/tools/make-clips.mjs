// Cut the film's clips from the raw slow-clock takes, as tools/clips.json lists them.
//   node tools/make-clips.mjs <takesDir> [name ...]      (names: only those clips; default: all)
// Each entry: { "out", "take", "from", "to", "speed", "why" }. from/to are demo seconds from the
// take's first frame; speed < 1 is smooth slow motion only where the take captured enough frames
// (tools/record/gaps.mjs says how smooth a window plays). Clips are written over existing files.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const [takesDir, ...only] = process.argv.slice(2);
if (!takesDir) throw new Error("usage: node tools/make-clips.mjs <takesDir> [name ...]");
const clips = JSON.parse(readFileSync(path.join(here, "clips.json"), "utf8"));

for (const c of clips) {
  const name = path.basename(c.out, ".mp4");
  if (only.length && !only.includes(name)) continue;
  const take = path.join(takesDir, c.take);
  const gaps = spawnSync(process.execPath, [path.join(here, "record/gaps.mjs"), take, `${c.from}-${c.to}@${c.speed}`], { encoding: "utf8" });
  process.stdout.write(gaps.stdout);
  const res = spawnSync(
    process.execPath,
    [path.join(here, "record/segment.mjs"), take, path.join(root, c.out), String(c.from), String(c.to), String(c.speed), String(c.crf ?? 18)],
    { stdio: "inherit", env: { ...process.env, PRESET: process.env.PRESET || "medium", THREADS: process.env.THREADS || "2" } },
  );
  if (res.status !== 0) throw new Error(`${name}: segment failed`);
}
