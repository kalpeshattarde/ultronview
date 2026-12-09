# Instructions for Claude Code — `ultronview` (UltronView)

Read [AGENTS.md](AGENTS.md) first for the shared repository rules. Then check [CONTINUATION.md](CONTINUATION.md) for handoff notes and [MEMORY.md](MEMORY.md) for Windows, WebGL and GitHub push quirks. To improve the project, follow [Content/CLAUDE-ENHANCEMENT-GUIDE.md](Content/CLAUDE-ENHANCEMENT-GUIDE.md): its ranked backlog, workflow, ready prompts and definition of done.

@./AGENTS.md

---

## Claude Code Session Guidelines

- **Pull first:** `git -c http.sslBackend=openssl pull origin main`. Antigravity, Copilot and cloud sessions push to `main` too.
- **Tests in PowerShell:** run `npm run format:check; if ($LASTEXITCODE -eq 0) { npm test }` from PowerShell, never Git Bash. Under Git Bash, Vitest loads twice (`D:` vs `d:`) and every suite fails.
- **Live telemetry (optional):** if `hooks install` has not been run in this project, report your work to a running village by hand:
  ```powershell
  node bin/avw.mjs ensure --project . --port auto
  node bin/avw.mjs emit --project . --provider claude --event PreToolUse --tool Edit --path <rel-path>
  node bin/avw.mjs emit --project . --provider claude --event Stop
  ```
- **Logs:** tag `CHANGES.md` and `CONTINUATION.md` entries with `[claude-code]` and the date.
- **Visual changes:** for edits to `public/scene3d.mjs`, `public/scene.mjs`, `public/agents-view.mjs` or `examples/village-preview.html`, take headless Chrome screenshots through `--remote-debugging-port` and Node's `WebSocket`. Check `?lite=1`, `?quality=low` and a 375 px width as well.
- **Content:** launch videos live in `Content/` (see [Content/README.md](Content/README.md)). Keep each one under 50 MB, and keep them out of the npm `files` list.
- **Commits:** commit or push only when the owner asks. Push with `git -c http.sslBackend=openssl push origin main`.
- **Before the final reply:** run `npm run format:check` and `npm test` after the last edit, and report the real counts.
