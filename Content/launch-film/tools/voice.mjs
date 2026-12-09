// Renders the narration in voiceover.json with the local Kokoro-82M voice (`hyperframes tts`) and
// measures each line, so tools/build-film.mjs can time every shot and plate to the voice.
//
//   node tools/voice.mjs            all lines
//   node tools/voice.mjs hook cta   only these lines
//
// HYPERFRAMES_CLI may name the CLI to run (a launcher .mjs or the bin); the default is the pinned
// `npx --yes hyperframes@0.10.27`. FFmpeg and ffprobe must be on PATH.
// Writes assets/voice/<id>.wav and assets/voice/voice.json: { id: { file, dur, start, end } }, where
// start and end are where speech begins and ends inside the file (silence trimmed by measurement).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const script = JSON.parse(readFileSync(path.join(here, "voiceover.json"), "utf8"));
const only = new Set(process.argv.slice(2));
const outDir = path.join(here, "assets", "voice");
mkdirSync(outDir, { recursive: true });
const metaPath = path.join(outDir, "voice.json");
const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, "utf8")) : {};

const cli = process.env.HYPERFRAMES_CLI;
// KOKORO_JS may name kokoro-js's dist/kokoro.js: the same Kokoro-82M model, run in Node, for machines
// without the Python packages `hyperframes tts` needs (`pip install kokoro-onnx soundfile`).
let kokoro = null;
if (process.env.KOKORO_JS) {
  const { pathToFileURL } = await import("node:url");
  const { KokoroTTS } = await import(pathToFileURL(process.env.KOKORO_JS).href);
  kokoro = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "fp32", device: "cpu" });
}
async function tts(text, out) {
  if (kokoro) {
    const audio = await kokoro.generate(text, { voice: script.voice, speed: script.speed });
    await audio.save(out);
    return;
  }
  const args = ["tts", "--voice", script.voice, "--speed", String(script.speed), "--output", out, text];
  const res = cli
    ? spawnSync(process.execPath, [cli, ...args], { cwd: here, encoding: "utf8" })
    : spawnSync("npx", ["--yes", "hyperframes@0.10.27", ...args], { cwd: here, encoding: "utf8", shell: false });
  if (res.status !== 0) throw new Error(`tts failed for ${out}: ${res.stderr || res.stdout}`);
}

function measure(file) {
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], {
    encoding: "utf8",
  });
  const dur = Number(probe.stdout.trim());
  const sd = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "silencedetect=n=-42dB:d=0.06", "-f", "null", "-"], {
    encoding: "utf8",
  });
  const log = sd.stderr;
  const starts = [...log.matchAll(/silence_start: ([0-9.]+)/g)].map((m) => Number(m[1]));
  const ends = [...log.matchAll(/silence_end: ([0-9.]+)/g)].map((m) => Number(m[1]));
  // Leading silence: a silence that starts at ~0 ends where speech begins.
  const start = starts.length && starts[0] < 0.02 ? ends[0] ?? 0 : 0;
  // Trailing silence: the last silence that runs to the end of the file.
  const last = starts.at(-1);
  const end = last !== undefined && last > start && (ends.length < starts.length || Math.abs(ends.at(-1) - dur) < 0.02) ? last : dur;
  return { dur: round(dur), start: round(start), end: round(end) };
}
const round = (v) => Math.round(v * 1000) / 1000;

// Level a line to -16 LUFS (social loudness) with its true peak at or under -1.5 dBTP. Kokoro's
// speech has a high crest factor, so a static gain hits the peak ceiling first (lines landed at -18 to
// -24 LUFS); loudnorm limits the peaks while it levels, so every line reaches the same loudness.
function filter(file, af) {
  const tmp = file.replace(/\.wav$/, ".lvl.wav");
  const res = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-af", af, "-ar", "48000", "-c:a", "pcm_s16le", tmp]);
  if (res.status !== 0) throw new Error(`level failed for ${file}`);
  renameSync(tmp, file);
}
function loudness(file) {
  const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], {
    encoding: "utf8",
  }).stderr;
  const I = Number((log.match(/I:\s+(-?[0-9.]+) LUFS/g) ?? []).at(-1)?.match(/-?[0-9.]+/)[0]);
  const P = Number((log.match(/Peak:\s+(-?[0-9.]+) dBFS/g) ?? []).at(-1)?.match(/-?[0-9.]+/)[0]);
  return { lufs: round(I), peak: round(P) };
}
function normalize(file) {
  filter(file, "loudnorm=I=-16:TP=-1.5:LRA=11");
  // Single-pass loudnorm does not settle on a 2-3 s clip (one line landed at -20.4 LUFS): make up the
  // rest with gain into a limiter whose ceiling keeps the true peak near -1.5 dBTP.
  for (let pass = 0; pass < 3; pass++) {
    const { lufs } = loudness(file);
    if (!Number.isFinite(lufs) || Math.abs(lufs + 16) <= 0.4) break;
    filter(file, `volume=${(-16 - lufs).toFixed(2)}dB,alimiter=limit=0.8:attack=3:release=50:level=false`);
  }
  return loudness(file);
}

for (const line of script.lines) {
  if (only.size && !only.has(line.id)) continue;
  const file = path.join(outDir, `${line.id}.wav`);
  await tts(line.say, file);
  const level = normalize(file);
  meta[line.id] = { file: `assets/voice/${line.id}.wav`, ...measure(file), ...(level ?? {}) };
  const m = meta[line.id];
  console.log(
    `${line.id.padEnd(11)} ${m.dur.toFixed(2)} s  speech ${m.start.toFixed(2)}-${m.end.toFixed(2)}  ${m.lufs ?? "?"} LUFS ${m.peak ?? "?"} dBTP  "${line.say}"`,
  );
}
writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
const total = script.lines.reduce((a, l) => a + (meta[l.id] ? meta[l.id].end - meta[l.id].start : 0), 0);
console.log(`speech total ${total.toFixed(2)} s over ${script.lines.length} lines`);
