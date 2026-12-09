// Writes the three root compositions of the UltronView launch film (16:9, 4:5, 9:16) from one shot
// list, timed to the narration in assets/voice/voice.json (made by tools/voice.mjs).
//
//   node tools/voice.mjs && node tools/build-film.mjs     (then: npx hyperframes check)
//
// The output is plain HyperFrames HTML: every timed element is written into the file.
// The voice is the clock: each line starts a set gap after the last one, a cut lands LEAD seconds
// before the line that opens its shot, and each plate lands on the first word of its line.
// Footage regions are in source pixels: { x, y, w } frames the rectangle at (x, y), w wide, with the
// output's aspect ratio. The camera is a GSAP transform on an untimed wrapper; the <video> inside it is
// laid out at its source size, so a region as wide as the output shows native pixels.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const VOICE = JSON.parse(readFileSync(path.join(here, "assets/voice/voice.json"), "utf8"));

const LEAD = 0.18; // a cut lands this long before the line it opens
const GAP_SAME = 0.28; // silence between two lines inside one shot
const GAP_CUT = 0.36; // silence between two lines across a cut
const GAP_MIN = 0.3; // never less silence than this before a line that opens a shot
const FIRST = 0.12; // the first word, just after frame 0

// Every clip is a window of a slow-clock take with no capture gap over ~70 ms and no layout jump
// inside it (tools/clips.json lists the windows; tools/record/gaps.mjs measures them).
const SRC = {
  hook: { file: "assets/footage/clips/hook.mp4", w: 3840, h: 2160 },
  caught: { file: "assets/footage/clips/caught.mp4", w: 3840, h: 2160 },
  wide: { file: "assets/footage/clips/wide.mp4", w: 3840, h: 2160 },
  loop: { file: "assets/footage/clips/loop2.mp4", w: 3840, h: 2160 },
  privacy: { file: "assets/footage/clips/privacy.mp4", w: 3840, h: 2160 },
  claim: { file: "assets/footage/clips/claim2.mp4", w: 3840, h: 2160 },
  robotsA: { file: "assets/footage/clips/robotsA.mp4", w: 2880, h: 1620 },
  robotsB: { file: "assets/footage/clips/robotsB.mp4", w: 2880, h: 1620 },
  pano: { file: "assets/footage/pano.mp4", w: 2880, h: 1620 },
  neighbors: { file: "assets/footage/neighbors2.mp4", w: 2880, h: 1620 },
  agents: { file: "assets/footage/clips/agents.mp4", w: 2880, h: 1620 },
  composer: { file: "assets/footage/composer.mp4", w: 2880, h: 1620 },
  vwide: { file: "assets/footage/clips/vwide.mp4", w: 1620, h: 2880 },
  vloop: { file: "assets/footage/clips/vloop.mp4", w: 1620, h: 2880 },
  vclaim: { file: "assets/footage/v-claim.mp4", w: 1620, h: 2880 },
  vpano: { file: "assets/footage/v-pano.mp4", w: 1620, h: 2880 },
  vneighbors: { file: "assets/footage/v-neighbors2.mp4", w: 1620, h: 2880 },
};

// What each plate says (the narration's words, condensed where a line runs long). *Stars* mark the
// one word printed in crimson. "title" plates are the big hook and claim; the rest are captions.
const COPY = {
  hook: { text: "Two of my AI agents just edited the *same file*.", tone: "crimson", size: "title" },
  caught: { text: "UltronView caught it the moment it *happened*.", tone: "steel" },
  wide: { text: "My repo is a village. Every folder is a *building*.", tone: "steel" },
  robots: { text: "Every agent is a *robot*.", second: "Claude Code, Codex, Cursor, Antigravity, Gemini", tone: "steel" },
  loop: { text: "Then my lead agent got stuck in a *loop*.", tone: "crimson" },
  hold: { text: "It held the next call until I chose: *Approve* or Block.", tone: "crimson" },
  steer: { text: "Then I told it what to do *instead*.", tone: "steel" },
  pano: { text: "I can stand in the street and *look around*.", tone: "steel" },
  neighbors: { text: "Two repos? The robots *fly* between them.", tone: "steel" },
  agents: { text: "I see who leads, and who is *talking* to whom.", tone: "steel" },
  privacy: { text: "It runs only on *your machine*.", second: "127.0.0.1 · No account · No telemetry · MIT licence", tone: "steel" },
  exportLine: { text: "One command turns it into a page *anyone* can open.", tone: "steel" },
  claim: { text: "Stop guessing what your coding agents are *touching*.", tone: "crimson", size: "title" },
};

// Real `ultronview export` output (run on the demo project, 2026-12-09), paths shortened to dist.
const TERMINAL = [
  { cmd: "npx ultronview export --out dist" },
  { out: "Exported a static 3D showcase of Acme Web App to dist" },
  { out: "  32 files, 2.46 MB." },
  { out: "Publish it:" },
  { out: "  Vercel           npx vercel deploy dist --prod" },
  { out: "  Cloudflare Pages npx wrangler pages deploy dist" },
];

const r = (x, y, w) => ({ x, y, w });
const REST = "rest"; // a camera key that runs to the end of its shot

// Shot lists. lines: the narration lines the shot carries, in order. cutAt: a fixed cut (when the
// previous clip runs out mid-line). minDur: hold the shot at least this long (an action finishing).
// cams: [{ at, to, dur, ease }] relative to the shot; pos: plate corner per line or for all lines.
function shots16() {
  return [
    {
      id: "hook", src: "hook", ms: 0, lines: ["hook"], pos: ["right", "top"],
      cams: [{ at: 0, to: r(500, 350, 1560) }, { at: 0, to: r(520, 360, 1520), dur: REST }],
    },
    {
      // The 4K conflict window is 2.25 s at real speed; the hook line carries on over the wide UI.
      // A capture gap 3.87 s into the clip: cut before it (maxDur).
      id: "caught", src: "caught", ms: 0, cutAt: 2.25, maxDur: 3.85, lines: ["caught"], pos: ["left", "bottom"],
      // The camera never rests: freezedetect flagged 2.2 s of near-still UI after the pull-back.
      cams: [
        { at: 0, to: r(0, 0, 2600) },
        { at: 0, to: r(0, 0, 2520), dur: 0.3 },
        { at: 0.3, to: r(0, 0, 3840), dur: 0.6, ease: "power3.inOut" },
        { at: 0.9, to: r(0, 0, 3540), dur: REST },
      ],
      sfx: [{ file: "assets/sfx/whoosh-short.mp3", at: 0.26, vol: 0.35 }],
    },
    {
      id: "wide", src: "wide", ms: 0, lines: ["wide"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(30, 330, 2870) }, { at: 0, to: r(100, 380, 2780), dur: REST }],
    },
    {
      // The demo raises its Conflict banner 2.6 s into the follow take, which shifts the page: the
      // robots materialise in one take, and a cut on the action picks the lead up after the banner.
      id: "robots", src: "robotsA", ms: 0, maxDur: 2.92, lines: ["robots"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(420, 300, 1920) }, { at: 0, to: r(470, 330, 1840), dur: REST }],
    },
    {
      id: "robots2", src: "robotsB", ms: 0, cont: true,
      cams: [{ at: 0, to: r(690, 388, 1500) }, { at: 0, to: r(720, 405, 1440), dur: REST }],
    },
    {
      // "Needs approval" appears 1.93 s in and pushes the page down; the camera move hides it. A longer
      // pause before the hold line lets the loop line be read and the move land.
      id: "loop", src: "loop", ms: 0, lines: ["loop", "hold"], gaps: { hold: 0.5 },
      pos: { loop: ["right", "bottom"], hold: ["left", "bottom"] },
      cams: [
        { at: 0, to: r(0, 0, 2200) },
        { at: 0, to: r(0, 0, 2112), dur: 1.6 },
        { at: 1.6, to: r(1640, 760, 2200), dur: 0.55, ease: "power3.inOut" },
        { at: 2.15, to: r(1600, 740, 2240), dur: REST },
      ],
    },
    {
      // The Loop banner lands 2.77 s into the take and shifts the page: the shot ends before it,
      // with the note half typed.
      id: "steer", src: "composer", ms: 0.38, maxDur: 2.36, lines: ["steer"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(1200, 180, 1680) }, { at: 0, to: r(1500, 250, 1380), dur: REST, ease: "power1.inOut" }],
      sfx: [{ file: "assets/sfx/typing.mp3", at: 0.5, ms: 0, dur: 1.85, vol: 0.22 }],
    },
    {
      id: "pano", src: "pano", ms: 1.2, lines: ["pano"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(0, 0, 2880) }, { at: 0, to: r(60, 34, 2760), dur: REST }],
    },
    {
      id: "neighbors", src: "neighbors", ms: 0.1, lines: ["neighbors"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(240, 80, 2420) }, { at: 0, to: r(380, 150, 2180), dur: REST }],
    },
    {
      id: "agents", src: "agents", ms: 0, lines: ["agents"], pos: ["right", "bottom"],
      cams: [{ at: 0, to: r(0, 215, 2300) }, { at: 0, to: r(60, 245, 2180), dur: REST }],
    },
    {
      id: "privacy", src: "privacy", ms: 0, lines: ["privacy"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(30, 400, 2870) }, { at: 0, to: r(220, 520, 2640), dur: REST }],
    },
    {
      // Same night aerial as the neighbours beat, later in the take and framed on the right.
      id: "export", src: "neighbors", ms: 3.5, minDur: 3.9, lines: ["exportLine"], pos: ["left", "top"],
      terminal: { at: 0.3, pos: ["left", "bottom"] },
      cams: [{ at: 0, to: r(560, 160, 2300) }, { at: 0, to: r(620, 200, 2220), dur: REST }],
      sfx: [
        { file: "assets/sfx/typing.mp3", at: 0.65, ms: 0.4, dur: 0.9, vol: 0.2 },
        { file: "assets/sfx/key-press.mp3", at: 1.6, vol: 0.3 },
      ],
    },
    {
      id: "claim", src: "claim", ms: 0, lines: ["claim"], pos: ["right", "top"], under: 0.5,
      cams: [{ at: 0, to: r(500, 620, 2400) }, { at: 0, to: r(30, 400, 2870), dur: REST, ease: "power2.out" }],
    },
    { id: "end", endcard: true, lines: ["cta"], lineDelay: 0.45, hold: 2.4 },
  ];
}

// 4:5 carries the same beats and clips; only the regions and plate corners change.
function shots45() {
  const s = shots16();
  const set = (id, cams, pos, extra) => {
    const shot = s.find((x) => x.id === id);
    if (cams) shot.cams = cams;
    if (pos) shot.pos = pos;
    if (extra) Object.assign(shot, extra);
  };
  set("hook", [{ at: 0, to: r(575, 350, 1080) }, { at: 0, to: r(585, 357, 1060), dur: REST }], ["left", "top"]);
  set("caught", [
    { at: 0, to: r(0, 0, 1300) },
    { at: 0, to: r(0, 0, 1260), dur: 0.3 },
    { at: 0.3, to: r(0, 0, 1728), dur: 0.6, ease: "power3.inOut" },
    { at: 0.9, to: r(0, 0, 1600), dur: REST },
  ]);
  // The island beats use the portrait takes: a tall crop of the 4K desktop take shows the header and toolbar.
  set("wide", [{ at: 0, to: r(0, 400, 1620) }, { at: 0, to: r(30, 420, 1560), dur: REST }], ["left", "top"], { src: "vwide" });
  set("robots", [{ at: 0, to: r(720, 0, 1296) }, { at: 0, to: r(760, 40, 1216), dur: REST }]);
  set("robots2", [{ at: 0, to: r(864, 90, 1152) }, { at: 0, to: r(880, 110, 1120), dur: REST }]);
  set(
    "loop",
    [
      { at: 0, to: r(0, 0, 1600) },
      { at: 0, to: r(0, 0, 1530), dur: 1.6 },
      { at: 1.6, to: r(2440, 400, 1360), dur: 0.55, ease: "power3.inOut" },
      { at: 2.15, to: r(2470, 440, 1320), dur: REST },
    ],
    { loop: ["left", "bottom"], hold: ["left", "top"] },
  );
  set("steer", [{ at: 0, to: r(2240, 280, 640) }, { at: 0, to: r(2256, 292, 616), dur: REST, ease: "power1.inOut" }]);
  set("pano", [{ at: 0, to: r(792, 0, 1296) }, { at: 0, to: r(812, 25, 1256), dur: REST }]);
  set("neighbors", [{ at: 0, to: r(700, 0, 1296) }, { at: 0, to: r(812, 40, 1232), dur: REST }]);
  set("agents", [{ at: 0, to: r(480, 0, 1296) }, { at: 0, to: r(520, 40, 1232), dur: REST }], ["left", "bottom"]);
  set("privacy", [{ at: 0, to: r(745, 250, 1432) }, { at: 0, to: r(800, 290, 1360), dur: REST }]);
  set("export", [{ at: 0, to: r(1100, 0, 1296) }, { at: 0, to: r(1150, 40, 1232), dur: REST }]);
  set("claim", [{ at: 0, to: r(250, 800, 1150) }, { at: 0, to: r(0, 420, 1620), dur: REST, ease: "power2.out" }], ["left", "top"], { src: "vclaim", under: 0.45 });
  return s;
}

// 9:16 drops the org chart and the export; the island beats come from the portrait takes.
function shots916() {
  return [
    {
      // Between the toolbar (y < 346) and the bottom bar (y > 2040); the plate sits low so it hides neither agent.
      id: "hook", src: "hook", ms: 0, lines: ["hook"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(680, 350, 950) }, { at: 0, to: r(690, 356, 935), dur: REST }],
    },
    {
      id: "caught", src: "caught", ms: 0, cutAt: 2.25, maxDur: 3.85, lines: ["caught"], pos: ["left", "bottom"],
      cams: [
        { at: 0, to: r(3000, 300, 840) },
        { at: 0, to: r(3010, 318, 815), dur: 0.3 },
        { at: 0.3, to: r(2625, 0, 1215), dur: 0.6, ease: "power3.inOut" },
        { at: 0.9, to: r(2665, 60, 1140), dur: REST },
      ],
      sfx: [{ file: "assets/sfx/whoosh-short.mp3", at: 0.26, vol: 0.35 }],
    },
    {
      id: "wide", src: "vwide", ms: 0, lines: ["wide"], pos: ["left", "top"],
      cams: [{ at: 0, to: r(20, 71, 1520) }, { at: 0, to: r(60, 142, 1440), dur: REST }],
    },
    {
      id: "robots", src: "robotsA", ms: 0, maxDur: 2.92, lines: ["robots"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(915, 0, 911) }, { at: 0, to: r(940, 30, 860), dur: REST }],
    },
    {
      id: "robots2", src: "robotsB", ms: 0, cont: true,
      cams: [{ at: 0, to: r(1000, 30, 880) }, { at: 0, to: r(1010, 50, 860), dur: REST }],
    },
    {
      id: "loop", src: "vloop", ms: 0, minDur: 2.55, lines: ["loop"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(40, 160, 1460) }, { at: 0, to: r(80, 200, 1380), dur: REST }],
    },
    {
      // The builder card with Approve and Block, after "Needs approval" lands (1.93 s into the clip).
      id: "hold", src: "loop", ms: 2.0, lines: ["hold"], pos: ["left", "top"],
      cams: [{ at: 0, to: r(2625, 0, 1215) }, { at: 0, to: r(2700, 200, 1100), dur: REST }],
    },
    {
      id: "steer", src: "composer", ms: 0.38, maxDur: 2.36, lines: ["steer"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(2240, 300, 640) }, { at: 0, to: r(2252, 318, 616), dur: REST, ease: "power1.inOut" }],
      sfx: [{ file: "assets/sfx/typing.mp3", at: 0.5, ms: 0, dur: 1.85, vol: 0.22 }],
    },
    {
      id: "pano", src: "vpano", ms: 1.2, lines: ["pano"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(0, 0, 1620) }, { at: 0, to: r(40, 71, 1540), dur: REST }],
    },
    {
      id: "neighbors", src: "vneighbors", ms: 0.1, lines: ["neighbors"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(70, 250, 1430) }, { at: 0, to: r(110, 280, 1360), dur: REST }],
    },
    {
      // Continues the neighbours take where that shot ends (no skipped time), punched in 26%.
      id: "privacy", src: "vneighbors", ms: 3.11, lines: ["privacy"], pos: ["left", "bottom"],
      cams: [{ at: 0, to: r(270, 513, 1080) }, { at: 0, to: r(290, 540, 1040), dur: REST }],
    },
    {
      id: "claim", src: "vclaim", ms: 0, lines: ["claim"], pos: ["left", "top"], under: 0.45,
      cams: [{ at: 0, to: r(160, 284, 1300) }, { at: 0, to: r(20, 71, 1520), dur: REST, ease: "power2.out" }],
    },
    { id: "end", endcard: true, lines: ["cta"], lineDelay: 0.45, hold: 2.4 },
  ];
}

const FORMATS = [
  {
    file: "index.html", id: "main", W: 1920, H: 1080, shots: shots16(),
    type: { title: 80, caption: 58, second: 32, maxw: 1240, capw: 1060, margin: 96, term: 30 },
    end: { mark: 168, word: 104, cmd: 56, line: 34, small: 28 },
  },
  {
    // Each extra aspect is its own small project (one root composition per folder), sharing assets/.
    file: "feed-4x5/index.html", id: "feed", W: 1080, H: 1350, shots: shots45(),
    type: { title: 66, caption: 52, second: 30, maxw: 936, capw: 936, margin: 72, term: 28 },
    end: { mark: 150, word: 92, cmd: 50, line: 32, small: 28 },
  },
  {
    // 9:16 keeps every word inside 120-780 px across (TikTok's buttons sit on the right) and 288-1248 px down.
    file: "vertical-9x16/index.html", id: "vertical", W: 1080, H: 1920, shots: shots916(),
    type: { title: 66, caption: 54, second: 30, maxw: 660, capw: 660, margin: 120, top: 300, bottom: 680, term: 28 },
    end: { mark: 140, word: 80, cmd: 46, line: 30, small: 28, box: [120, 660], dy: -60 },
  },
];

const n = (v) => Math.round(v * 1000) / 1000;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const marked = (s) => esc(s).replace(/\*([^*]+)\*/g, "<em>$1</em>");

const lengths = new Map();
function mediaLength(file) {
  if (!lengths.has(file)) {
    const res = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(here, file)], {
      encoding: "utf8",
    });
    const secs = res.status === 0 ? Number(res.stdout.trim()) : NaN;
    // A missing ffprobe used to write data-duration="NaN" into every sound effect.
    if (!(secs > 0)) throw new Error(`ffprobe could not read ${file}: put FFmpeg's bin folder on PATH`);
    lengths.set(file, secs);
  }
  return lengths.get(file);
}

// Place every line on the clock and every cut against the lines.
function schedule(F) {
  const shots = F.shots.map((s) => ({ ...s }));
  const lines = {};
  let lastE = null;
  for (let k = 0; k < shots.length; k++) {
    const sh = shots[k];
    if (k === 0) sh.start = 0;
    else if (sh.cutAt !== undefined) sh.start = sh.cutAt;
    else {
      // Cut LEAD before the next line would start; hold an action to its end (minDur); cut before
      // the footage runs into a jump (maxDur).
      const prev = shots[k - 1];
      let start = lastE + GAP_CUT - LEAD;
      if (prev.minDur) start = Math.max(start, prev.start + prev.minDur);
      if (prev.maxDur) start = Math.min(start, prev.start + prev.maxDur);
      sh.start = start;
    }
    sh.start = n(sh.start);
    if (k > 0) shots[k - 1].dur = n(sh.start - shots[k - 1].start);
    for (const [i, id] of (sh.lines ?? []).entries()) {
      const v = VOICE[id];
      if (!v) throw new Error(`no voice for line "${id}": run node tools/voice.mjs`);
      let S;
      if (lastE === null) S = FIRST;
      else if (i === 0 && sh.cutAt === undefined) S = Math.max(sh.start + LEAD + (sh.lineDelay ?? 0), lastE + GAP_MIN);
      else S = Math.max(lastE + (sh.gaps?.[id] ?? GAP_SAME), sh.start + LEAD);
      lines[id] = { S: n(S), E: n(S + v.end - v.start), shot: sh.id, first: i === 0 };
      lastE = S + v.end - v.start;
    }
  }
  const last = shots.at(-1);
  last.dur = n(lastE - last.start + (last.hold ?? 2.4));
  return { shots, lines, total: n(last.start + last.dur) };
}

function camState(F, reg) {
  const s = F.W / reg.w;
  return { x: n(-reg.x * s), y: n(-reg.y * s), scale: n(s) };
}

// The U mark, from Content/brand/ultronview-mark.svg (same geometry), split into the parts it builds in.
const MARK = {
  steel: [
    ["M0 -120L34.64 -100L0 -80L-34.64 -100Z", "#C3CCD9"],
    ["M34.64 -20L34.64 -100L0 -80L0 0Z", "#45526A"],
    ["M34.64 -20L69.28 0L34.64 20L0 0Z", "#C3CCD9"],
    ["M103.92 60L103.92 -60L69.28 -40L69.28 80Z", "#45526A"],
    ["M-34.64 20L69.28 80L69.28 -40L34.64 -60L34.64 20L0 0L0 -80L-34.64 -100Z", "#7E8CA3"],
  ],
  grooves: ["M-34.64 -20L0 0", "M-34.64 -60L0 -40", "M34.64 20L69.28 40", "M34.64 -20L69.28 0"],
  crimson: [
    ["M103.92 -60L103.92 -100L69.28 -80L69.28 -40Z", "#8C1427"],
    ["M69.28 -120L103.92 -100L69.28 -80L34.64 -100Z", "#E5536B"],
    ["M34.64 -60L69.28 -40L69.28 -80L34.64 -100Z", "#C81E3A"],
  ],
};

function build(F) {
  const { shots, lines, total } = schedule(F);
  const media = [];
  const overlays = [];
  const audio = [];
  const js = [];
  const order = shots.flatMap((s) => s.lines ?? []);

  for (const [k, shot] of shots.entries()) {
    if (shot.endcard) {
      overlays.push(endCard(F, shot, js));
      continue;
    }
    const src = SRC[shot.src];
    const camId = `cam-${shot.id}`;
    const vdur = n(shot.dur + (shot.under ?? 0));
    const len = mediaLength(src.file);
    if (shot.ms + vdur > len + 0.01) console.warn(`[${F.file}] ${shot.id}: needs ${n(shot.ms + vdur)} s of ${src.file}, has ${n(len)} s`);
    media.push(
      `    <!-- ${shot.id}: ${shot.start}s-${n(shot.start + shot.dur)}s -->\n` +
        `    <div id="${camId}" class="cam" data-layout-allow-overflow data-layout-ignore style="width: ${src.w}px; height: ${src.h}px; z-index: ${k + 1}">\n` +
        `      <video id="v-${shot.id}" class="clip" src="${src.file}" data-start="${shot.start}" data-duration="${vdur}" data-media-start="${shot.ms}" data-track-index="0" muted playsinline></video>\n` +
        `    </div>`,
    );
    let prev = null;
    for (const key of shot.cams) {
      const { x, y, w } = key.to;
      const h = (w * F.H) / F.W;
      if (x < 0 || y < 0 || x + w > src.w + 0.5 || y + h > src.h + 0.5) {
        console.warn(`[${F.file}] ${shot.id}: region ${x},${y} ${w}x${Math.round(h)} leaves the ${src.w}x${src.h} source`);
      }
      const st = camState(F, key.to);
      const at = n(shot.start + key.at);
      if (!prev || !key.dur) js.push(`tl.set("#${camId}", ${JSON.stringify(st)}, ${at});`);
      else {
        const dur = key.dur === REST ? n(vdur - key.at) : key.dur;
        js.push(
          `tl.fromTo("#${camId}", ${JSON.stringify(prev)}, { ...${JSON.stringify(st)}, duration: ${dur}, ease: "${key.ease ?? "none"}", immediateRender: false }, ${at});`,
        );
      }
      prev = st;
    }
    for (const id of shot.lines ?? []) {
      const next = order[order.indexOf(id) + 1];
      overlays.push(plate(F, shot, shots, id, lines, next, js));
    }
    if (shot.terminal) overlays.push(terminal(F, shot, js));
    for (const [i, fx] of (shot.sfx ?? []).entries()) {
      const at = n(shot.start + fx.at);
      const dur = n(Math.min(fx.dur ?? Infinity, mediaLength(fx.file) - (fx.ms ?? 0)));
      audio.push(
        `    <audio id="sfx-${shot.id}-${i + 1}" class="clip" src="${fx.file}" data-start="${at}" data-duration="${dur}" data-media-start="${fx.ms ?? 0}" data-track-index="4" data-volume="${fx.vol}"></audio>`,
      );
    }
  }

  // The narration: each file is placed so its first word lands on the line's start, and trimmed to
  // 0.06 s before its first word and 0.12 s after its last, so no two lines share the track.
  for (const id of order) {
    const v = VOICE[id];
    const L = lines[id];
    const ms = n(Math.max(0, v.start - 0.06, v.start - L.S));
    const start = n(L.S - (v.start - ms));
    const dur = n(Math.min(v.dur, v.end + 0.12) - ms);
    audio.push(
      `    <audio id="vo-${id}" class="clip" src="${v.file}" data-start="${start}" data-duration="${dur}" data-media-start="${ms}" data-track-index="3" data-volume="1"></audio>`,
    );
  }
  const end = shots.at(-1);
  audio.push(
    `    <audio id="sfx-end-1" class="clip" src="assets/sfx/impact-bass-1.mp3" data-start="${n(end.start + 1.08)}" data-duration="${n(mediaLength("assets/sfx/impact-bass-1.mp3"))}" data-media-start="0" data-track-index="4" data-volume="0.45"></audio>`,
  );

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${F.W}, height=${F.H}" />
    <!-- Generated by tools/build-film.mjs from the shot list and assets/voice/voice.json: edit there and run it again. -->
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
${baseCss(F)}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="${F.id}" data-start="0" data-duration="${total}" data-width="${F.W}" data-height="${F.H}">
${media.join("\n")}
${overlays.join("\n")}
${audio.join("\n")}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
${js.map((l) => `      ${l}`).join("\n")}
      window.__timelines["${F.id}"] = tl;
    </script>
  </body>
</html>
`;
}

function anchorCss(F, pos) {
  const T = F.type;
  const [hx, vy] = pos;
  const side = hx === "right" ? `right: ${T.margin}px;` : `left: ${T.margin}px;`;
  const vert = vy === "top" ? `top: ${T.top ?? T.margin}px;` : `bottom: ${T.bottom ?? T.margin}px;`;
  return `${side} ${vert}`;
}

function plate(F, shot, shots, id, lines, next, js) {
  const c = COPY[id];
  const L = lines[id];
  const pid = `pl-${id}`;
  const isFirst = L.S === FIRST;
  const at = isFirst ? 0 : n(Math.max(L.S - 0.12, shot.start));
  // A plate stays up until the next line's plate replaces it; across a fixed cut it is carried over.
  const nextShot = next ? shots.find((s) => s.id === lines[next].shot) : null;
  const carried = nextShot && (nextShot.id === shot.id || nextShot.cutAt !== undefined);
  // Otherwise it leaves with the picture: at the first cut that is not a continuation of this shot.
  let j = shots.indexOf(shot) + 1;
  while (j < shots.length && shots[j].cont) j++;
  const sceneEnd = j < shots.length ? shots[j].start : shots.at(-1).start + shots.at(-1).dur;
  const until = carried ? n(lines[next].S - 0.12 - 0.02) : n(sceneEnd);
  const dur = n(until - at);
  const pos = Array.isArray(shot.pos) ? shot.pos : shot.pos[id];
  const inner = `#${pid} .plate`;
  if (isFirst) {
    js.push(`tl.set("${inner}", { y: 0, rotation: 0, opacity: 1 }, 0);`, `tl.set("#${pid} .floor", { scaleX: 1 }, 0);`);
  } else {
    js.push(
      `tl.fromTo("${inner}", { y: -30, rotation: -1.5, opacity: 0 }, { y: 0, rotation: 0, opacity: 1, duration: 0.38, ease: "back.out(1.4)", immediateRender: false }, ${at});`,
      `tl.fromTo("#${pid} .floor", { scaleX: 0 }, { scaleX: 1, duration: 0.3, ease: "power3.out", immediateRender: false }, ${n(at + 0.16)});`,
    );
  }
  // Replaced inside a shot: lift out. Ending on a cut: leave with the picture.
  if (carried) {
    js.push(
      `tl.fromTo("${inner}", { y: 0, opacity: 1 }, { y: -20, opacity: 0, duration: 0.2, ease: "power2.in", immediateRender: false }, ${n(until - 0.2)});`,
    );
  }
  return (
    `    <div id="${pid}" class="clip" data-start="${at}" data-duration="${dur}" data-track-index="1" data-hold style="z-index: 100">\n` +
    `      <div class="plate ${c.size === "title" ? "title" : "caption"} tone-${c.tone}" style="${anchorCss(F, pos)}">\n` +
    `        <div class="floor"></div>\n` +
    `        <p class="l">${marked(c.text)}</p>\n` +
    (c.second ? `        <p class="s">${esc(c.second)}</p>\n` : "") +
    `      </div>\n` +
    `    </div>`
  );
}

function terminal(F, shot, js) {
  const id = `term-${shot.id}`;
  const at = n(shot.start + shot.terminal.at);
  const dur = n(shot.dur - shot.terminal.at);
  const lines = TERMINAL.map((l, i) =>
    l.cmd
      ? `        <p class="t cmd" id="${id}-l${i}"><span class="pr">$</span> <span class="typed">${esc(l.cmd)}</span></p>`
      : `        <p class="t out" id="${id}-l${i}">${esc(l.out)}</p>`,
  );
  const cmd = TERMINAL[0].cmd.length;
  const typeAt = n(at + 0.35);
  const typeDur = n(cmd * 0.028);
  js.push(
    `tl.fromTo("#${id} .term", { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: "power3.out", immediateRender: false }, ${at});`,
    `tl.fromTo("#${id}-l0 .typed", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: ${typeDur}, ease: "steps(${cmd})", immediateRender: false }, ${typeAt});`,
  );
  TERMINAL.slice(1).forEach((_, i) => {
    js.push(
      `tl.fromTo("#${id}-l${i + 1}", { opacity: 0 }, { opacity: 1, duration: 0.05, immediateRender: false }, ${n(typeAt + typeDur + 0.2 + i * 0.1)});`,
    );
  });
  return (
    `    <div id="${id}" class="clip" data-start="${at}" data-duration="${dur}" data-track-index="2" style="z-index: 101">\n` +
    `      <div class="term" style="${anchorCss(F, shot.terminal.pos)}">\n` +
    `${lines.join("\n")}\n` +
    `      </div>\n` +
    `    </div>`
  );
}

function endCard(F, shot, js) {
  const E = F.end;
  const id = "endcard";
  const s = E.mark / 216; // the mark's viewBox is 154.56 x 216
  const p = (d, fill) => `<path d="${d}" fill="${fill}" />`;
  const grooves = MARK.grooves.map((d) => `<path d="${d}" stroke="#6C7A92" stroke-width="1.4" />`).join("");
  const svg =
    `<svg class="mark" viewBox="0 0 154.56 216" width="${n(154.56 * s)}" height="${E.mark}" aria-label="UltronView mark">` +
    `<g transform="translate(42.64 128)">` +
    `<g id="ec-steel">${MARK.steel.map(([d, f]) => p(d, f)).join("")}${grooves}</g>` +
    `<g id="ec-crimson">${MARK.crimson.map(([d, f]) => p(d, f)).join("")}</g>` +
    `</g></svg>`;
  const at = shot.start;
  const cmd = "npx ultronview demo";
  js.push(
    `tl.fromTo("#${id} .ground", { yPercent: 100 }, { yPercent: 0, duration: 0.5, ease: "power3.inOut", immediateRender: false }, ${at});`,
    `tl.fromTo("#ec-steel", { scaleY: 0, transformOrigin: "50% 100%" }, { scaleY: 1, duration: 0.42, ease: "power3.out", immediateRender: false }, ${n(at + 0.45)});`,
    `tl.fromTo("#ec-crimson", { y: -70, opacity: 0 }, { y: 0, opacity: 1, duration: 0.36, ease: "back.out(1.6)", immediateRender: false }, ${n(at + 0.82)});`,
    `tl.fromTo("#${id} .word", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.45, ease: "power2.out", immediateRender: false }, ${n(at + 1.1)});`,
    `tl.fromTo("#${id} .cta", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out", immediateRender: false }, ${n(at + 1.5)});`,
    `tl.fromTo("#${id} .cta .typed", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: ${n(cmd.length * 0.04)}, ease: "steps(${cmd.length})", immediateRender: false }, ${n(at + 1.62)});`,
    `tl.fromTo("#${id} .facts", { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, ${n(at + 2.5)});`,
  );
  return (
    `    <div id="${id}" class="clip" data-start="${at}" data-duration="${shot.dur}" data-track-index="1" style="z-index: 200">\n` +
    `      <div class="ground"><div class="ground-floor"></div></div>\n` +
    `      <div class="lockup">\n` +
    `        ${svg}\n` +
    `        <p class="word">UltronView</p>\n` +
    `      </div>\n` +
    `      <p class="cta"><span class="pr">$</span> <span class="typed">${cmd}</span></p>\n` +
    `      <div class="facts">\n` +
    `        <p class="line">Live demo, nothing to install: <b>akceleratehq.com/ultronview/demo</b></p>\n` +
    `        <p class="small">Free and open source (MIT) · github.com/kalpeshattarde/ultronview</p>\n` +
    `      </div>\n` +
    `    </div>`
  );
}

function baseCss(F) {
  const T = F.type;
  const E = F.end;
  const box = E.box ?? [T.margin, F.W - 2 * T.margin];
  const mid = F.H * 0.5 + (E.dy ?? 0); // 9:16 lifts the card above the Reels/Shorts bottom bar
  return `      @font-face { font-family: "Overpass"; font-weight: 600; src: url("assets/fonts/overpass-latin-600-normal.woff2") format("woff2"); }
      @font-face { font-family: "Overpass"; font-weight: 800; src: url("assets/fonts/overpass-latin-800-normal.woff2") format("woff2"); }
      @font-face { font-family: "Overpass Mono"; font-weight: 600; src: url("assets/fonts/overpass-mono-latin-600-normal.woff2") format("woff2"); }
      :root { --ground: #e8ecf1; --ink: #141922; --crimson: #c81e3a; --steel: #7e8ca3; --muted: #45526a; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: ${F.W}px; height: ${F.H}px; overflow: hidden; background: var(--ink); }
      #root { position: relative; width: 100%; height: 100%; overflow: hidden; font-family: "Overpass", sans-serif; }
      .cam { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
      .cam video { position: absolute; left: 0; top: 0; width: 100%; height: 100%; object-fit: fill; }
      .plate { position: absolute; background: var(--ground); color: var(--ink); border-radius: 8px; box-shadow: 0 14px 30px rgba(20, 25, 34, 0.3); overflow: hidden; }
      .plate.title { max-width: ${T.maxw}px; padding: 30px 40px 30px; }
      .plate.caption { max-width: ${T.capw}px; padding: 24px 32px 24px; }
      .plate .floor { position: absolute; left: 0; top: 0; width: 100%; height: 12px; transform-origin: 0 50%; }
      .plate.caption .floor { height: 10px; }
      .tone-crimson .floor { background: var(--crimson); }
      .tone-steel .floor { background: var(--steel); }
      .plate .l { font-weight: 800; line-height: 1.04; letter-spacing: -0.015em; padding-top: 6px; }
      .plate.title .l { font-size: ${T.title}px; }
      .plate.caption .l { font-size: ${T.caption}px; }
      .plate .s { font-weight: 600; font-size: ${T.second}px; line-height: 1.2; color: var(--muted); margin-top: 10px; }
      .plate em { font-style: normal; color: var(--crimson); }
      .term { position: absolute; max-width: ${F.W - 2 * T.margin}px; padding: 26px 34px; background: var(--ink); color: #dce3ec; border-radius: 8px; box-shadow: 0 14px 30px rgba(20, 25, 34, 0.3); font-family: "Overpass Mono", monospace; font-weight: 600; font-size: ${T.term}px; line-height: 1.5; }
      .term .t { white-space: pre; }
      .term .cmd { color: #ffffff; }
      .term .pr, #endcard .pr { color: #e5536b; }
      .term .typed, #endcard .typed { display: inline-block; vertical-align: top; }
      #endcard { overflow: hidden; }
      #endcard .ground { position: absolute; inset: 0; background: var(--ground); }
      #endcard .ground-floor { position: absolute; left: 0; top: 0; width: 100%; height: 12px; background: var(--crimson); }
      #endcard .lockup { position: absolute; left: ${box[0]}px; width: ${box[1]}px; top: ${Math.round(mid - E.mark * 0.95)}px; display: flex; align-items: center; justify-content: center; gap: ${Math.round(E.mark * 0.18)}px; }
      #endcard .mark { overflow: visible; }
      #endcard .word { font-weight: 800; font-size: ${E.word}px; letter-spacing: -0.012em; color: var(--ink); line-height: 1; padding-top: ${Math.round(E.word * 0.12)}px; }
      #endcard .cta { position: absolute; left: ${box[0]}px; width: ${box[1]}px; top: ${Math.round(mid + E.mark * 0.28)}px; text-align: center; font-family: "Overpass Mono", monospace; font-weight: 600; font-size: ${E.cmd}px; color: var(--ink); }
      #endcard .facts { position: absolute; left: ${box[0]}px; width: ${box[1]}px; top: ${Math.round(mid + E.mark * 0.28 + E.cmd * 1.9)}px; text-align: center; }
      #endcard .line { font-weight: 600; font-size: ${E.line}px; color: var(--ink); line-height: 1.3; }
      #endcard .line b { font-weight: 800; }
      #endcard .small { font-weight: 600; font-size: ${E.small}px; color: var(--muted); margin-top: 14px; line-height: 1.3; }`;
}

// A sub-project gets the root's HyperFrames config and a link to the shared assets/ (a junction on
// Windows, which needs no admin rights; a symlink elsewhere). Both are listed in .gitignore.
function prepare(F) {
  const dir = path.dirname(path.join(here, F.file));
  if (dir === here) return;
  mkdirSync(dir, { recursive: true });
  const link = path.join(dir, "assets");
  if (!existsSync(link)) symlinkSync(path.join(here, "assets"), link, "junction");
  copyFileSync(path.join(here, "hyperframes.json"), path.join(dir, "hyperframes.json"));
  const meta = JSON.parse(readFileSync(path.join(here, "meta.json"), "utf8"));
  writeFileSync(
    path.join(dir, "meta.json"),
    `${JSON.stringify({ ...meta, id: `${meta.id}-${path.basename(dir)}`, name: `${meta.name} ${path.basename(dir)}` }, null, 2)}\n`,
  );
}

for (const F of FORMATS) {
  prepare(F);
  writeFileSync(path.join(here, F.file), build(F));
  const { shots, total } = schedule(F);
  console.log(`${F.file}: ${F.W}x${F.H}, ${total.toFixed(2)} s, ${shots.length} shots`);
  console.log(`  ${shots.map((s) => `${s.id} ${s.start.toFixed(2)}+${s.dur.toFixed(2)}`).join(" | ")}`);
}
