// Render the brand's PNG and ICO files from the SVGs in this folder and one real frame of the village.
//   node Content/brand/build-brand.mjs            (CHROME=<path to chrome> if it is not in the default place)
// Writes ultronview-icon-512.png, ultronview-icon-180.png, favicon.ico, banner-1280x640.png and
// banner-1500x500.png. The banners' background is banner-frame.jpg: a 4K frame of the demo village
// at the moment two agents edit the same file (take B, 3.4 s), cropped to 2:1.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const fontDir = path.join(here, "../launch-film/assets/fonts");
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const dataUri = (file, type) => `data:${type};base64,${readFileSync(file).toString("base64")}`;
const svg = (name) => dataUri(path.join(here, name), "image/svg+xml");

const FONTS = `
  @font-face { font-family: "Overpass"; font-weight: 600; src: url("${dataUri(path.join(fontDir, "overpass-latin-600-normal.woff2"), "font/woff2")}") format("woff2"); }
  @font-face { font-family: "Overpass"; font-weight: 800; src: url("${dataUri(path.join(fontDir, "overpass-latin-800-normal.woff2"), "font/woff2")}") format("woff2"); }
  @font-face { font-family: "Overpass Mono"; font-weight: 600; src: url("${dataUri(path.join(fontDir, "overpass-mono-latin-600-normal.woff2"), "font/woff2")}") format("woff2"); }`;

// --- Chrome over the DevTools protocol -------------------------------------------------------------
const port = 9700 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(path.join(os.tmpdir(), "uv-brand-"));
const chrome = spawn(
  CHROME,
  ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"],
  { stdio: "ignore" },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 80 && !target; i++) {
  try {
    target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
  } catch {
    /* starting */
  }
  if (!target) await sleep(150);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
let seq = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

const tmp = mkdtempSync(path.join(os.tmpdir(), "uv-brand-pages-"));
let pageNo = 0;
async function render(html, w, h, { transparent = false } = {}) {
  const file = path.join(tmp, `page-${pageNo++}.html`);
  writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: ${w}px; height: ${h}px; overflow: hidden; background: transparent; }
  </style></head><body>${html}</body></html>`);
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setDefaultBackgroundColorOverride", transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
  await send("Page.navigate", { url: pathToFileURL(file).href });
  for (let i = 0; i < 100; i++) {
    const { result } = await send("Runtime.evaluate", {
      expression: "document.readyState === 'complete' && document.fonts.status === 'loaded' && [...document.images].every((i) => i.complete)",
      returnByValue: true,
    });
    if (result.value) break;
    await sleep(50);
  }
  await sleep(100);
  const { data } = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  return Buffer.from(data, "base64");
}

// An ICO file holding PNG images (every browser since IE Vista reads these).
function ico(images) {
  const head = Buffer.alloc(6);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let offset = head.length + dir.length;
  images.forEach(({ size, png }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([head, dir, ...images.map((i) => i.png)]);
}

// --- Icons -------------------------------------------------------------------------------------------
// Avatars and the Apple touch icon are full squares (the platforms round or circle them); the mark
// keeps clear of a circular crop.
const markOnDark = svg("ultronview-mark-on-dark.svg");
const square = (s) =>
  `<div style="width:${s}px;height:${s}px;background:#141922;display:flex;align-items:center;justify-content:center">
     <img src="${markOnDark}" style="height:${Math.round(s * 0.66)}px;margin-left:${Math.round(s * 0.02)}px"></div>`;
writeFileSync(path.join(here, "ultronview-icon-512.png"), await render(square(512), 512, 512));
writeFileSync(path.join(here, "ultronview-icon-180.png"), await render(square(180), 180, 180));

const fav = svg("favicon.svg");
const favPngs = [];
for (const size of [16, 32, 48]) {
  favPngs.push({ size, png: await render(`<img src="${fav}" style="width:${size}px;height:${size}px;display:block">`, size, size, { transparent: true }) });
}
writeFileSync(path.join(here, "favicon.ico"), ico(favPngs));

// --- Banners -----------------------------------------------------------------------------------------
const frame = dataUri(path.join(here, "banner-frame.jpg"), "image/jpeg");
const logo = svg("ultronview-logo.svg");
const plateCss = (scale) => `
  position:absolute; background:#E8ECF1; color:#141922; border-radius:${8 * scale}px; overflow:hidden;
  box-shadow:0 ${14 * scale}px ${30 * scale}px rgba(20,25,34,0.35); font-family:'Overpass',sans-serif;`;
const plate = ({ left, top, width, scale, logoW, title, cmd, small }) => `
  <div style="${plateCss(scale)} left:${left}px; top:${top}px; width:${width}px; padding:${34 * scale}px ${36 * scale}px ${30 * scale}px;">
    <div style="position:absolute;left:0;top:0;width:100%;height:${12 * scale}px;background:#C81E3A"></div>
    <img src="${logo}" style="display:block;width:${logoW}px;margin:${4 * scale}px 0 ${20 * scale}px -${4 * scale}px">
    <p style="font-weight:800;font-size:${title}px;line-height:1.05;letter-spacing:-0.015em">Stop guessing what your coding agents are <span style="color:#C81E3A">touching</span>.</p>
    <p style="margin-top:${18 * scale}px;font-family:'Overpass Mono',monospace;font-weight:600;font-size:${cmd}px"><span style="color:#C81E3A">$</span> npx ultronview demo</p>
    <p style="margin-top:${12 * scale}px;font-weight:600;font-size:${small}px;line-height:1.3;color:#45526A">Your repo as a 3D village. Free, local, MIT.</p>
  </div>`;

// GitHub keeps a 40 px border clear. The conflict beam sits on the frame's left half, so the plate
// takes the right half (left 664 = 1280 - 56 - 560).
writeFileSync(
  path.join(here, "banner-1280x640.png"),
  await render(
    `<img src="${frame}" style="position:absolute;left:0;top:0;width:1280px;height:640px;object-fit:cover">
     ${plate({ left: 664, top: 64, width: 560, scale: 1, logoW: 300, title: 46, cmd: 26, small: 20 })}`,
    1280,
    640,
  ),
);
// X shows the profile picture over the bottom left and trims the top and bottom on phones:
// the plate sits right of centre, inside the middle 400 px.
writeFileSync(
  path.join(here, "banner-1500x500.png"),
  await render(
    `<img src="${frame}" style="position:absolute;left:0;top:0;width:1500px;height:500px;object-fit:cover;object-position:30% 55%">
     ${plate({ left: 860, top: 70, width: 560, scale: 0.86, logoW: 250, title: 38, cmd: 22, small: 17 })}`,
    1500,
    500,
  ),
);

ws.close();
chrome.kill();
await sleep(400);
for (const dir of [tmp, profile]) {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* Chrome may still hold its profile */
  }
}
console.log("wrote ultronview-icon-512.png, ultronview-icon-180.png, favicon.ico, banner-1280x640.png, banner-1500x500.png");
