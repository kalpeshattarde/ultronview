// Record real footage of the live village with Chrome's screencast (GPU, real time).
// Usage: node record.mjs <url> <outDir> <w> <h> <dpr> <warmupMs> <durationMs> [actionsJson]
// actionsJson: [{ "at": ms, "type": "wheel", "x": .., "y": .., "dy": -100, "steps": 10, "every": 60 },
//               { "at": ms, "type": "key", "key": "r" }, { "at": ms, "type": "dblclick", "x": .., "y": .. }]
// Writes <outDir>/frames/NNNNN.jpg, <outDir>/frames.json (timestamps) and <outDir>/state.json
// (demo facts polled from /state every 250 ms: conflict, loop, hold, burn).
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { clientShim } from "./slowclock.mjs";
const SLOW_K = Number(process.env.SLOW_K) || 0;
const SLOW_T0 = Number(process.env.SLOW_T0) || 0;

const [url, outDir, w, h, dprArg, warmArg, durArg, actionsArg] = process.argv.slice(2);
const width = Number(w),
  height = Number(h),
  dpr = Number(dprArg) || 1;
const warmup = Number(warmArg) || 8000,
  duration = Number(durArg) || 42000;
const actions = actionsArg ? JSON.parse(actionsArg) : [];
const framesDir = path.join(outDir, "frames");
mkdirSync(framesDir, { recursive: true });
const origin = new URL(url).origin;

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const port = 9500 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(path.join(os.tmpdir(), "uv-rec-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--hide-scrollbars",
    "--mute-audio",
    "--use-angle=d3d11",
    "--ignore-gpu-blocklist",
    "--enable-gpu-rasterization",
    `--window-size=${width},${height}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page;
for (let i = 0; i < 80 && !page; i++) {
  try {
    page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
  } catch {
    /* starting */
  }
  if (!page) await sleep(150);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
let id = 0;
const pending = new Map();
const frames = [];
let recording = false;
let n = 0;
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    return;
  }
  if (msg.method === "Page.screencastFrame") {
    const { data, metadata, sessionId } = msg.params;
    ws.send(JSON.stringify({ id: ++id, method: "Page.screencastFrameAck", params: { sessionId } }));
    if (!recording) return;
    const file = `${String(n++).padStart(5, "0")}.jpg`;
    writeFileSync(path.join(framesDir, file), Buffer.from(data, "base64"));
    frames.push({ file, t: metadata.timestamp });
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const k = ++id;
    pending.set(k, { resolve, reject });
    ws.send(JSON.stringify({ id: k, method, params }));
  });

async function act(a) {
  if (a.type === "wheel") {
    for (let i = 0; i < (a.steps ?? 1); i++) {
      await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: a.x, y: a.y, deltaX: 0, deltaY: a.dy ?? -100 });
      await sleep(a.every ?? 50);
    }
  } else if (a.type === "key") {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: a.key, text: a.key });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: a.key });
  } else if (a.type === "dblclick" || a.type === "click") {
    const clicks = a.type === "dblclick" ? 2 : 1;
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: a.x, y: a.y });
    for (let c = 1; c <= clicks; c++) {
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x: a.x, y: a.y, button: "left", clickCount: c });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: a.x, y: a.y, button: "left", clickCount: c });
    }
  } else if (a.type === "move") {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: a.x, y: a.y });
  } else if (a.type === "type") {
    for (const ch of a.text) {
      await send("Input.insertText", { text: ch });
      await sleep(a.every ?? 60);
    }
  } else if (a.type === "eval") {
    await send("Runtime.evaluate", { expression: a.js });
  }
}

const facts = [];
try {
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile: false });
  if (SLOW_K) await send("Page.addScriptToEvaluateOnNewDocument", { source: clientShim(SLOW_K, SLOW_T0) });
  await send("Page.navigate", { url });
  if (SLOW_K) {
    await send("Animation.enable");
    await send("Animation.setPlaybackRate", { playbackRate: 1 / SLOW_K });
  }
  await sleep(warmup);
  recording = true;
  const t0 = Date.now();
  const queue = [...actions].sort((a, b) => a.at - b.at);
  let nextPoll = 0;
  while (Date.now() - t0 < duration) {
    const el = Date.now() - t0;
    while (queue.length && queue[0].at <= el) void act(queue.shift());
    if (el >= nextPoll) {
      nextPoll = el + 250;
      fetch(`${origin}/state`)
        .then((r) => r.text())
        .then((s) => {
          facts.push({
            ms: el,
            wall: Date.now() / 1000,
            conflict: s.includes(String.fromCharCode(34)+"kind"+String.fromCharCode(34)+":"+String.fromCharCode(34)+"conflict"),
            loop: /failures in a row/i.test(s),
            hold: s.includes(String.fromCharCode(34)+"kind"+String.fromCharCode(34)+":"+String.fromCharCode(34)+"approval"),
            burn: (s.match(/"burnUsd"\s*:\s*([0-9.]+)/) || [])[1] ?? null,
          });
        })
        .catch(() => {});
    }
    const tReq = Date.now();
    const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 });
    const file = String(n++).padStart(5, "0") + ".jpg";
    writeFileSync(path.join(framesDir, file), Buffer.from(shot.data, "base64"));
    frames.push({ file, t: (tReq - t0) / 1000 });
  }
  recording = false;
  const spanS = frames.length ? frames.at(-1).t - frames[0].t : 0;
  writeFileSync(path.join(outDir, "frames.json"), JSON.stringify({ width, height, dpr, slowK: SLOW_K || 1, frames }, null, 0));
  writeFileSync(path.join(outDir, "state.json"), JSON.stringify(facts));
  console.log(`frames=${frames.length} span=${spanS.toFixed(2)}s fps=${(frames.length / Math.max(spanS, 0.001)).toFixed(1)}`);
} finally {
  ws.close();
  chrome.kill();
  await sleep(400);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* held */
  }
}
