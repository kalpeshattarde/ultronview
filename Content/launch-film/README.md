# UltronView launch film (`Content/launch-film/`)

The source of the three launch videos in `Content/`: a [HyperFrames](https://hyperframes.heygen.com) project (HTML and GSAP rendered to MP4) built from real recordings of the demo village, with a male voiceover and four sound effects.

| Composition | Size | Output |
| :--- | :--- | :--- |
| `index.html` | 1920 x 1080 | `Content/ultronview-launch-16x9.mp4` |
| `feed-4x5/index.html` | 1080 x 1350 | `Content/ultronview-launch-4x5.mp4` |
| `vertical-9x16/index.html` | 1080 x 1920 | `Content/ultronview-launch-9x16.mp4` |

The 4:5 and 9:16 films are sub-projects, because HyperFrames allows one root composition per folder; the generator gives each an `assets` junction to `../assets`. The three HTML files are generated: edit `tools/build-film.mjs` (shots, framing, plates), `voiceover.json` (the script) or `tools/clips.json` (footage windows), then generate again. [`STORYLINES.md`](STORYLINES.md) has the three film ideas, [`SPEC.md`](SPEC.md) the one built, and `REVIEW.md` the last frame-by-frame review.

---

## What is and is not in Git

Kept: the compositions, `tools/`, `voiceover.json`, the fonts (`assets/fonts/`, SIL OFL), the sound effects (`assets/sfx/`, Pixabay Content License, see `assets/sfx/CREDITS.md`) and the voice files (`assets/voice/`).

Not kept (`.gitignore`): `assets/footage/` (the recordings and clips, about 250 MB), the `feed-4x5/assets` and `vertical-9x16/assets` junctions, `renders/`, `.hyperframes/`, and the Studio preview's caches (`.transcode-cache/`, `.waveform-cache/`). Raw takes (one JPEG per captured frame) live in a scratch folder and are never committed.

---

## Pipeline

### 1. Record

The village is recorded through a **slow clock**: the demo server and the page both run K times slower (`tools/record/slowclock.mjs`), Chrome takes a screenshot as fast as it can, and each frame is stamped with demo time. A 2880 x 1620 screenshot takes about a second, so at K = 40 a take captures 40 to 60 frames per demo second, enough for smooth 30 fps footage and some slow motion.

```bash
# A slow demo server (K = 40). Keep T0: the recorder must use the same one.
T0=$(node -e "console.log(Date.now())")
SLOW_SERVER=1 SLOW_K=40 SLOW_T0=$T0 node --import ./Content/launch-film/tools/record/slowclock.mjs \
  bin/avw.mjs serve --project examples --demo --port 4395

# The takes, each started at its phase of the 20 s demo loop (see the plan format in the script).
node Content/launch-film/tools/record/record-takes.mjs plan.json
```

Run nothing heavy while a take records. A busy CPU makes Chrome drop frames, and every gap over about 70 ms is a visible hitch in the film. This is what made the earlier launch videos stutter.

The demo loop (`src/demo.mjs`) repeats every 20 s: conflict at 3.3 s, cleared at 6.0 s, the loop flagged at 12.8 s, the held call at 14.6 s, reset at 19.4 s. Banners push the page down when they appear and leave, so no shot may span one of those moments unless a camera move hides it.

### 2. Check and cut

```bash
node tools/record/gaps.mjs <takeDir> 8.2-10.85@0.75      # how smoothly a window plays at a speed
node tools/record/process.mjs <takeDir> assets/footage/<name>.mp4   # a whole take at 30 fps
node tools/make-clips.mjs <takesDir> [name ...]           # the windows in tools/clips.json
```

`gaps.mjs` prints the worst held frame in a window: `smooth` (up to 50 ms), `ok` (up to 70 ms) or `HITCH`. Every window in the film is smooth or ok.

### 3. Voice

```bash
KOKORO_JS=<path to kokoro-js/dist/kokoro.js> node tools/voice.mjs
```

Renders `voiceover.json` with Kokoro-82M (voice `am_michael`, speed 1.05) on the CPU, levels each line to -16 LUFS (peaks under -1.5 dBTP), measures where the speech starts and ends, and writes `assets/voice/<id>.wav` and `assets/voice/voice.json`. Without `KOKORO_JS` it falls back to `npx hyperframes tts`, which needs Python and `kokoro-onnx`.

### 4. Build, check, render

```bash
node tools/build-film.mjs                 # writes the three compositions; needs FFmpeg's ffprobe on PATH
npx hyperframes check . --json            # lint, layout, motion, contrast (also feed-4x5, vertical-9x16)
npx hyperframes snapshot . --at 0,3,8     # look at frames before rendering
npx hyperframes render . -o renders/ultronview-launch-16x9.mp4 -q delivery -w 4 --max-bitrate 6M --video-frame-format png
npx hyperframes render feed-4x5 -o renders/ultronview-launch-4x5.mp4 -q delivery -w 4 --max-bitrate 6M --video-frame-format png
npx hyperframes render vertical-9x16 -o renders/ultronview-launch-9x16.mp4 -q delivery -w 4 --max-bitrate 6M --video-frame-format png
```

The films in `Content/` were rendered with HyperFrames 0.10.27: use `npx hyperframes@0.10.27 ...` to render them identically. `--max-bitrate 6M` keeps each film under 50 MB (the earlier videos ran 4 to 6 Mbps). PNG frame extraction keeps the UI text crisp. Each worker is a Chrome process of about 256 MB.

**Framing.** A camera region is in source pixels, `r(x, y, width)`. The generator warns when one leaves the source frame, but in the 4K desktop takes (3840 x 2160) a region must also stay inside the 3D canvas: right of the page margin (x >= 30), below the view toolbar (y >= 250, or >= 350 while a banner shows), above the bottom bar (y <= 2040) and left of the zoom buttons (x <= 2910). Tall 4:5 and 9:16 crops rarely fit there, so their wide and closing island shots come from the portrait takes (1620 x 2880).

The narration is the clock: each line starts a fixed gap after the previous one, a cut lands 0.18 s before the line that opens its shot, and each plate drops in on the first word of its line. A shot whose footage would run into a jump has a `maxDur`; one whose action must finish has a `minDur`.

### 5. Verify

```bash
ffmpeg -i renders/<file>.mp4 -vf freezedetect=n=0.002:d=0.25 -map 0:v -f null -   # no frozen runs but the end hold
npx hyperframes audio renders/<file>.mp4 --json                                     # loudness and peaks
```

Keep each file under 50 MB before it replaces a video in `Content/`.
