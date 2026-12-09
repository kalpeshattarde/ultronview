# Claude Enhancement Guide (`Content/CLAUDE-ENHANCEMENT-GUIDE.md`)

How a Claude Code session should improve UltronView: what to read first, what must not change, a ranked list of next improvements, and the steps that make a change finished.

`AGENTS.md` holds the rules. This guide does not replace it. Where they differ, `AGENTS.md` wins.

> Last reviewed: 2026-12-09 `[claude-code]`, at `f1b5ee3` (3D quality controls and lite mode). Vitest: 30 files, 454 tests (453 pass, 1 skipped on Windows).

---

## 1. Start of Every Session

1. `git -c http.sslBackend=openssl pull origin main`. Other sessions (Antigravity, Copilot, cloud runs) also push to `main`.
2. Read, in order: `AGENTS.md`, `CONTINUATION.md`, `MEMORY.md`, `PROJECT-STRUCTURE.md`. Then read `CONTEXT.md` for the part you will touch.
3. Run the baseline from **PowerShell**, not Git Bash. Under Git Bash, Vitest loads twice (`D:` vs `d:`) and every suite fails:
   ```powershell
   npm run format:check; if ($LASTEXITCODE -eq 0) { npm test }
   ```
4. If the baseline fails, stop and report it before changing anything. `test/hook.test.ts` "exits 0 quickly" can fail once on a cold start, so rerun it before you treat it as a regression.
5. Run one coding session per working copy. Two sessions overwrite each other's edits in shared files (`public/scene3d.mjs`, `public/village.mjs`, `README.md`).

---

## 2. Lines Not to Cross

A short version of `AGENTS.md`. Read the full rules there.

| Area | Keep |
| :--- | :--- |
| Server | `127.0.0.1` only, the `421`/`413`/`415` guards, `403` for a non-local `Origin` on control POSTs, CSP `default-src 'self'`, `no-store`, `nosniff` |
| Privacy | Never log, store or send prompts, file contents, full shell commands or secrets. Only sanitised metadata leaves the hook and the proxy |
| Opt-in | `ultronview`, `serve` and `ensure` never write hook files. Hooks, `--guard`, `--read-usage` and the proxy stay opt-in |
| Command Composer | `spawn` with an argument array and `shell: false`, the prompt on stdin, a registered village root only, the run and note caps |
| Browser | `createElement` + `textContent`, never `innerHTML`; `hsl()` variables; no CDN; relative URLs only; a showcase stays read-only |
| Pure modules | Model, layout and state logic stays DOM-free, so Vitest tests it in Node |
| Offline preview | `examples/village-preview.html` keeps working from `file://`: one inline script, no `type="module"`, no `src=` |
| Robots | `buildPrime` loads `public/models/prime_unit.glb`; `buildUltron` stays as the fallback (`?bot=classic`); keep the `J_<joint>` / `M_<joint>_<kind>` names |
| Names | `ultronview` and `avw`, `agents-village.config.json`, the `AVW_*` variables, `LEGACY_MARKERS`. No Marvel or comic-book references in UI text, CLI output or docs |
| Scope | One developer on one machine. No team hubs, logins, remote telemetry relays, GitHub webhooks or crowds |
| Windows | PowerShell 5.1 (`;` and `$LASTEXITCODE`, never `&&`), `os.tmpdir()` and `os.homedir()`, CLIs found without a shell (`resolveCli`) |

**Paid or hosted features:** the owner is still deciding whether to add a paid cloud or team tier (as of 2026-12-07). Until `AGENTS.md` rule 7 changes, do not build any of it, even as a stub.

---

## 3. Ranked Backlog

Each item gives the reason, the files, the approach, and when it counts as done. Do them in order unless the owner names another one. Do one item per commit.

### Done: Bring the Docs Up to Date with `f1b5ee3` (2026-12-09)

Done on 2026-12-09 `[claude-code]` (see `CHANGES.md`). Kept here so the list of what changed stays findable.

**Why.** The 3D quality and lite-mode commit changed how the page loads three.js and added CLI flags. Most docs still describe the state before it.

**What changed in that commit:**
- `--lite` on `serve` and `demo` opens `/?lite=1`, which is Classic 2D mode for low-spec hardware.
- 3D quality has four presets: Auto, Low, Balanced (`medium`) and High. They are set with `?quality=` and stored in `localStorage` (`avw-quality`, `avw-3d-prefs`). The helpers are `normalizeQuality`, `nextQualityMode`, `qualityView` and `defaultQuality` in `public/render-model.mjs`.
- `public/scene3d.mjs` imports one tree-shaken bundle, `public/vendor/three/three-bundle.mjs`, built by `npm run build:vendor` (`scripts/build-three.mjs`, with `rolldown`). `three` is now a dev dependency. The server falls back to `node_modules/three` only when the bundle is missing.
- `bin/avw.mjs` loads its command modules lazily, for a faster start.

**Files:** `CONTEXT.md` (stack, vendored three.js), `MEMORY.md` §2 (the vendor note), `README.md` (the `--lite` flag and the quality presets, where it still says "High / Low"), `USER-GUIDE.md`, `SKILL.md` (still says 443 tests), `AGENTS.md` (451 tests; add `npm run build:vendor` to the command table), `CHANGES.md` (add the missing entry for `f1b5ee3`), `PROJECT-STRUCTURE.md` (`scripts/`, `public/vendor/three/`).

**Done when** every doc gives the same test count as `npm test`, and no doc says three.js is served only from `node_modules`.

### P1: Show the Task Source in the Side Panel

**Why.** `scanRepo` already reports `taskSource` (`{ kind: "table" | "checklist", file }` or `null`), but nothing shows it. Users cannot tell why the floor counts look the way they do.

**Files:** `src/repo-scan.mjs` (the source, unchanged), `src/server.mjs` (around the `scanRepo` call: copy `taskSource` into each village's state), the state contract in `src/contract.mjs`, a pure label helper in `public/render-model.mjs`, the row in `public/panel.mjs`, and tests in `test/server.test.ts` and `test/render-model.test.ts`.

**Approach.** Today `taskSource` stops at `scanRepo` and never reaches the state, so pass it through first. Then write a pure `taskSourceLabel(taskSource)`, for example "Tasks from TASKS.md (table)" or "Tasks from README.md checklist". Show only the relative file name, never a full path, because the public state must not carry local paths (the guardrail and export tests check it). Render it with `textContent`.

**Done when** the label shows in the live page and in an export, and the tests cover `table`, `checklist` and `null`.

### P2: Bring the Offline Preview Closer to the Live Page

**Why.** `examples/village-preview.html` lacks grid growth, neighbour-village flights and the Command Composer (`CONTINUATION.md` §6.4).

**Approach.** Port the pure maths from `public/layout.mjs` (board sizes 9, 13, 17, 21) and `public/flight-model.mjs` into the preview's one inline script, as plain functions. The composer is a mock that only shows what would be sent and starts nothing. No imports and no `src=`.

**Done when** `test/preview.test.ts` passes (the `new Function()` compile check), the file opens by double-click, and a short scripted sequence shows a board growing and one flight.

### P2: Scale Settings for Bigger Solo Projects

These ideas fit a single developer (`CONTINUATION.md` §5). They are not scheduled, so pick one per change.
- Make `MAX_FEATURES` (8, `src/project-profile.mjs`) and `MAX_VILLAGERS` (30, `src/event-model.mjs`) configurable in `agents-village.config.json`. Add a plain-words check in `src/config.mjs` and an upper limit.
- Draw distant robots with `InstancedMesh` as a level of detail in `public/scene3d.mjs`, and tie it to the Low and Auto quality presets.
- Cap `updateLabels()` at about 15 labels, nearest first.
- Stream state deltas over SSE instead of the whole state every 250 ms. Keep the full state on connect, and keep `publicState()` as the only source.

**Done when** the new behaviour has a pure-model test, and Low quality and `--lite` still run smoothly in a headless check.

### P3: Prime Unit Model Work (`tools/blender/`)

- At the next rebuild, change `generator="Agent Village prime_unit webexport"` in `tools/blender/prime_unit/webexport.py` to `"UltronView prime_unit webexport"`.
- Ideas: a jaw node so the unit can talk, and a lower-detail model for crowds that the Low preset can pick.
- Rebuild only with `blender -b --factory-startup -P tools/blender/build_prime_unit.py -- --reset --web-glb public/models/prime_unit.glb`. Then run `python3 -m unittest discover -s tools/blender/tests` and `test/prime-model.test.ts`. The design is an original android, so keep it that way.

### P3: Launch Content

- Put the 47-second cuts in `Content/` on the project page in place of the 25-second video. That change belongs to the website repository (`akceleratehq-website-main`), not this one.
- After the next npm release, re-export the live demo (`node bin/avw.mjs export --project examples --demo --out <dir>`) in the website repository.

---

## 4. Workflow for One Change

1. **Plan.** Name the backlog item, the files, and the test you will add first.
2. **Pure logic first.** Put the logic in a DOM-free module (`public/*-model.mjs`, `src/event-model.mjs` and so on) and test it in Vitest.
3. **Then the renderer.** Wire it into `public/scene3d.mjs`, `public/scene.mjs`, `public/panel.mjs` or `public/village.mjs`.
4. **Format and test** in PowerShell:
   ```powershell
   npm run format; npm run format:check; if ($LASTEXITCODE -eq 0) { npm test }
   ```
   If you touched `tools/blender/`, also run `python3 -m unittest discover -s tools/blender/tests`.
5. **Visual check** for any change to `public/scene3d.mjs`, `public/scene.mjs`, `public/agents-view.mjs` or the preview. Use headless Chrome through `--remote-debugging-port` and Node's built-in `WebSocket`, never `--virtual-time-budget` (the `/stream` connection keeps it open). Check desktop width and a 375 px phone width (`Emulation.setDeviceMetricsOverride`). Check `?lite=1` and `?quality=low` as well.
6. **Exports** (if you touched `public/` or `src/export.mjs`): run `node bin/avw.mjs export --project examples --demo --out <temp dir>` and serve it under a sub-path. `test/export.test.ts` covers most of it.
7. **Docs.** Add a `CHANGES.md` entry tagged `[claude-code]` with the date, refresh `CONTINUATION.md` §1, and update `PROJECT-STRUCTURE.md` for new files and the test counts in `AGENTS.md`.
8. **Commit** with a conventional subject (`feat:`, `fix:`, `docs:`). Commit or push only when the owner asks. Push with `git -c http.sslBackend=openssl push origin main`.

---

## 5. Ready-to-Paste Prompts

Paste one of these into Claude Code at the repository root.

**Docs sync:**
```text
Read AGENTS.md and Content/CLAUDE-ENHANCEMENT-GUIDE.md. Do the backlog item
"P1: Bring the Docs Up to Date with f1b5ee3". Run npm test from PowerShell first
and use its real counts. Change docs only. Run format:check and npm test at the
end, and do not commit.
```

**Task source label:**
```text
Read AGENTS.md and Content/CLAUDE-ENHANCEMENT-GUIDE.md. Do "P1: Show the Task Source
in the Side Panel". Write the pure helper and its tests first, then the panel row
(textContent only, relative file name only). Check the live page and an export in
headless Chrome. Update CHANGES.md and CONTINUATION.md. Do not commit.
```

**Offline preview:**
```text
Read AGENTS.md, MEMORY.md §3 and Content/CLAUDE-ENHANCEMENT-GUIDE.md. Do "P2: Bring
the Offline Preview Closer to the Live Page" in examples/village-preview.html: one
inline script, no modules, no src=. test/preview.test.ts must pass. Do not commit.
```

**Review before a release:**
```text
Read AGENTS.md section 1 and check the working tree against it: the server guards,
the privacy rules, innerHTML, relative URLs, the offline preview, and the npm files
list (npm pack --dry-run). List the findings with file:line. Change nothing.
```

---

## 6. Definition of Done

- [ ] `npm run format:check` is clean, and `npm test` passes in PowerShell with the counts recorded in `AGENTS.md`.
- [ ] Every new logic module is DOM-free and has Vitest coverage.
- [ ] No `innerHTML`, no absolute URL in `public/`, no CDN, no new runtime dependency.
- [ ] Nothing new is logged, stored or sent that could hold a prompt, file contents, a full command, a secret or a local path.
- [ ] The offline preview still opens from `file://`, and an export still works under a sub-path.
- [ ] `CHANGES.md`, `CONTINUATION.md` and `PROJECT-STRUCTURE.md` match the change.
- [ ] `npm pack --dry-run` still leaves out `Content/`, README images, the SVGs and `village-preview.html`.
