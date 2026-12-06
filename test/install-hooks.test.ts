// @ts-nocheck
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HOOK_EVENTS } from "../src/hook.mjs";
import {
  ANTIGRAVITY_EVENTS,
  CODEX_EVENTS,
  CURSOR_EVENTS,
  HOOK_COMMAND,
  HOOK_COMMAND_AUTOSTART,
  HOOK_FILE,
  HOOK_PROVIDERS,
  inNpxCache,
  installAllHooks,
  installedHookProviders,
  installHooks,
  normalizeHookProviders,
} from "../src/install-hooks.mjs";

let dir: string;
const file = () => path.join(dir, ".claude", "settings.local.json");
const read = async () => JSON.parse(await readFile(file(), "utf8"));

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "avw-hooks-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("installHooks", () => {
  it("adds the 10 events pointing to this tool's absolute hook path, with matcher only on tool events", async () => {
    expect(path.isAbsolute(HOOK_FILE)).toBe(true);
    const r = await installHooks(dir);
    expect(r.added).toHaveLength(10);
    const s = await read();
    expect(Object.keys(s.hooks).sort()).toEqual([...HOOK_EVENTS].sort());
    const h = s.hooks.PreToolUse[0];
    expect(h.matcher).toBe("*");
    expect(h.hooks[0]).toEqual({
      type: "command",
      command: HOOK_COMMAND,
      async: true,
      timeout: 5,
    });
    expect(s.hooks.Stop[0].matcher).toBeUndefined();
  });

  it("is idempotent", async () => {
    await installHooks(dir);
    const first = await readFile(file(), "utf8");
    const r = await installHooks(dir);
    expect(r.added).toHaveLength(0);
    expect(r.unchanged).toHaveLength(10);
    expect(await readFile(file(), "utf8")).toBe(first);
  });

  it("keeps other settings and other hooks, and remove deletes only ours", async () => {
    await mkdir(path.dirname(file()), { recursive: true });
    const other = { matcher: "Bash", hooks: [{ type: "command", command: "echo mine" }] };
    await writeFile(
      file(),
      JSON.stringify({ permissions: { allow: ["Bash(ls)"] }, hooks: { PreToolUse: [other] } }),
    );
    await installHooks(dir);
    let s = await read();
    expect(s.permissions.allow).toEqual(["Bash(ls)"]);
    expect(s.hooks.PreToolUse[0]).toEqual(other);
    expect(s.hooks.PreToolUse).toHaveLength(2);

    const r = await installHooks(dir, { remove: true });
    expect(r.removed).toHaveLength(10);
    s = await read();
    expect(s.permissions.allow).toEqual(["Bash(ls)"]);
    expect(s.hooks).toEqual({ PreToolUse: [other] });
  });

  it("upgrades an older repo-local hook command when installing", async () => {
    await mkdir(path.dirname(file()), { recursive: true });
    const legacy = {
      matcher: "*",
      hooks: [
        { type: "command", command: 'node "$CLAUDE_PROJECT_DIR/scripts/agent-village/hook.mjs"' },
      ],
    };
    await writeFile(file(), JSON.stringify({ hooks: { PreToolUse: [legacy] } }));
    const r = await installHooks(dir);
    expect(r.added).toContain("PreToolUse");
    const s = await read();
    expect(s.hooks.PreToolUse).toHaveLength(1);
    expect(s.hooks.PreToolUse[0].hooks[0].command).toBe(HOOK_COMMAND);
  });

  it("replaces and removes hooks that an npm or npx install, or an older name, wrote", async () => {
    await mkdir(path.dirname(file()), { recursive: true });
    const theirs = [
      'node "/home/me/.npm/_npx/0a1b2c3d/node_modules/ultronview/src/hook.mjs"',
      String.raw`node "C:\Users\me\AppData\Roaming\npm\node_modules\ultronview\src\hook.mjs" --guard`,
      'node "/home/me/code/ultronsworld/src/hook.mjs" --read-usage',
    ].map((command) => ({ matcher: "*", hooks: [{ type: "command", command }] }));
    const other = { matcher: "*", hooks: [{ type: "command", command: "node lint.mjs" }] };
    const settings = JSON.stringify({ hooks: { PreToolUse: [...theirs, other] } });

    await writeFile(file(), settings);
    await installHooks(dir);
    let s = await read();
    expect(s.hooks.PreToolUse).toHaveLength(2);
    expect(s.hooks.PreToolUse).toContainEqual(other);
    expect(s.hooks.PreToolUse.map((g: any) => g.hooks[0].command)).toContain(HOOK_COMMAND);

    await writeFile(file(), settings);
    await installHooks(dir, { remove: true });
    s = await read();
    expect(s.hooks).toEqual({ PreToolUse: [other] });
  });

  it("knows a hook file in npx's download cache, which npm may clear", () => {
    expect(inNpxCache("/home/me/.npm/_npx/0a1b2c3d/node_modules/ultronview/src/hook.mjs")).toBe(
      true,
    );
    expect(
      inNpxCache(
        String.raw`C:\Users\me\AppData\Local\npm-cache\_npx\9f8e7d\node_modules\ultronview\src\hook.mjs`,
      ),
    ).toBe(true);
    expect(inNpxCache("/usr/lib/node_modules/ultronview/src/hook.mjs")).toBe(false);
    expect(inNpxCache("/home/me/code/_npx/ultronview/src/hook.mjs")).toBe(false);
    expect(inNpxCache(null)).toBe(false);
    // This checkout is not in npx's cache.
    expect(inNpxCache()).toBe(false);
    expect(inNpxCache(HOOK_FILE)).toBe(false);
  });

  it("remove on a missing file changes nothing", async () => {
    const r = await installHooks(dir, { remove: true });
    expect(r.removed).toHaveLength(0);
    await expect(readFile(file(), "utf8")).rejects.toThrow();
  });

  it("refuses to overwrite a broken settings file", async () => {
    await mkdir(path.dirname(file()), { recursive: true });
    await writeFile(file(), "{ not json");
    await expect(installHooks(dir)).rejects.toThrow(/not valid JSON/);
    expect(await readFile(file(), "utf8")).toBe("{ not json");
  });

  it("supports --autostart option for SessionStart backend launch", async () => {
    const r = await installHooks(dir, { autostart: true });
    expect(r.added).toHaveLength(10);
    const s = await read();
    expect(s.hooks.SessionStart[0].hooks[0].command).toBe(HOOK_COMMAND_AUTOSTART);
  });

  it("guard mode makes only PreToolUse synchronous, with the guard timeout", async () => {
    const r = await installHooks(dir, { guard: true });
    expect(r.added).toHaveLength(10);
    let s = await read();
    expect(s.hooks.PreToolUse[0].hooks[0]).toEqual({
      type: "command",
      command: `${HOOK_COMMAND} --guard --guard-timeout 600`,
      async: false,
      timeout: 600,
    });
    expect(s.hooks.PostToolUse[0].hooks[0]).toEqual({
      type: "command",
      command: HOOK_COMMAND,
      async: true,
      timeout: 5,
    });
    expect((await installHooks(dir, { guard: true })).unchanged).toHaveLength(10);

    const custom = await installHooks(dir, { guard: true, guardTimeout: 120 });
    expect(custom.added).toEqual(["PreToolUse"]);
    expect((await read()).hooks.PreToolUse[0].hooks[0]).toMatchObject({
      async: false,
      timeout: 120,
    });

    const back = await installHooks(dir);
    expect(back.added).toEqual(["PreToolUse"]);
    s = await read();
    expect(s.hooks.PreToolUse).toHaveLength(1);
    expect(s.hooks.PreToolUse[0].hooks[0]).toEqual({
      type: "command",
      command: HOOK_COMMAND,
      async: true,
      timeout: 5,
    });
  });

  it("read-usage adds the flag to every event", async () => {
    await installHooks(dir, { readUsage: true, guard: true, guardTimeout: 30 });
    const s = await read();
    for (const event of HOOK_EVENTS) {
      expect(s.hooks[event][0].hooks[0].command).toContain(" --read-usage");
    }
    expect(s.hooks.PreToolUse[0].hooks[0].command).toBe(
      `${HOOK_COMMAND} --read-usage --guard --guard-timeout 30`,
    );
    const r = await installHooks(dir, { remove: true });
    expect(r.removed).toHaveLength(10);
  });

  it("rejects guard timeouts outside 10-3600 whole seconds", async () => {
    await expect(installHooks(dir, { guard: true, guardTimeout: 5 })).rejects.toThrow(/10 to 3600/);
    await expect(installHooks(dir, { guard: true, guardTimeout: 1.5 })).rejects.toThrow();
    await expect(installHooks(dir, { guard: true, guardTimeout: 4000 })).rejects.toThrow();
  });
});

describe("installAllHooks (Claude Code, Cursor, Antigravity, Codex)", () => {
  const cursorFile = () => path.join(dir, ".cursor", "hooks.json");
  const agyFile = () => path.join(dir, ".agents", "hooks.json");
  const codexFile = () => path.join(dir, ".codex", "hooks.json");
  const readJson = async (p: string) => JSON.parse(await readFile(p, "utf8"));

  it("normalizes provider flags and rejects unknown names", () => {
    expect(normalizeHookProviders(undefined)).toEqual([...HOOK_PROVIDERS]);
    expect(normalizeHookProviders("all")).toEqual([...HOOK_PROVIDERS]);
    expect(normalizeHookProviders(["cursor,agy", "claude-code", "chatgpt"])).toEqual([
      "cursor",
      "antigravity",
      "claude",
      "codex",
    ]);
    expect(() => normalizeHookProviders("vscode")).toThrow(/Unknown hook provider/);
  });

  it("installs valid configs for all four tools, is idempotent, and preserves existing hooks", async () => {
    await mkdir(path.join(dir, ".cursor"), { recursive: true });
    await writeFile(
      cursorFile(),
      JSON.stringify({ version: 1, hooks: { preToolUse: [{ command: "echo keep-cursor" }] } }),
    );
    await mkdir(path.join(dir, ".agents"), { recursive: true });
    await writeFile(
      agyFile(),
      JSON.stringify({ "lint-checker": { PostToolUse: [{ matcher: "*", hooks: [] }] } }),
    );
    await mkdir(path.join(dir, ".codex"), { recursive: true });
    await writeFile(
      codexFile(),
      JSON.stringify({
        hooks: {
          PreToolUse: [
            { matcher: "^Bash$", hooks: [{ type: "command", command: "echo keep-codex" }] },
          ],
        },
      }),
    );

    const first = await installAllHooks(dir, { autostart: true });
    expect(first.addedProviders).toEqual(["Claude Code", "Cursor", "Antigravity", "Codex"]);

    const cursor = await readJson(cursorFile());
    expect(cursor.version).toBe(1);
    expect(Object.keys(cursor.hooks).sort()).toEqual([...CURSOR_EVENTS].sort());
    expect(cursor.hooks.preToolUse[0]).toEqual({ command: "echo keep-cursor" });
    expect(cursor.hooks.preToolUse[1].command).toBe(
      `${HOOK_COMMAND} --provider cursor --autostart`,
    );

    const agy = await readJson(agyFile());
    expect(agy["lint-checker"]).toBeDefined();
    expect(Object.keys(agy.ultronview).sort()).toEqual([...ANTIGRAVITY_EVENTS].sort());
    expect(agy.ultronview.SessionStart[0].command).toBe(
      `${HOOK_COMMAND} --provider antigravity --autostart`,
    );
    expect(agy.ultronview.PreToolUse[0].matcher).toBe("*");
    expect(agy.ultronview.PreToolUse[0].hooks[0].command).toBe(
      `${HOOK_COMMAND} --provider antigravity --autostart`,
    );

    const codex = await readJson(codexFile());
    expect(Object.keys(codex.hooks).sort()).toEqual([...CODEX_EVENTS].sort());
    expect(codex.hooks.PreToolUse[0].hooks[0].command).toBe("echo keep-codex");
    expect(codex.hooks.PreToolUse[1].matcher).toBe(".*");
    expect(codex.hooks.PreToolUse[1].hooks[0]).toEqual({
      type: "command",
      command: `${HOOK_COMMAND} --provider codex --autostart`,
      timeout: 5,
    });

    const second = await installAllHooks(dir, { autostart: true });
    expect(second.addedProviders).toEqual([]);

    const removed = await installAllHooks(dir, { remove: true });
    expect(removed.removedProviders).toEqual(["Claude Code", "Cursor", "Antigravity", "Codex"]);
    expect((await readJson(cursorFile())).hooks).toEqual({
      preToolUse: [{ command: "echo keep-cursor" }],
    });
    expect(await readJson(agyFile())).toEqual({
      "lint-checker": { PostToolUse: [{ matcher: "*", hooks: [] }] },
    });
    expect((await readJson(codexFile())).hooks).toEqual({
      PreToolUse: [{ matcher: "^Bash$", hooks: [{ type: "command", command: "echo keep-codex" }] }],
    });
  });

  it("ifMissing preserves existing --guard and --read-usage configs", async () => {
    await installAllHooks(dir, { guard: true, guardTimeout: 90, readUsage: true });
    const preBefore = (await readJson(path.join(dir, ".claude", "settings.local.json"))).hooks
      .PreToolUse[0].hooks[0].command;
    expect(preBefore).toContain("--guard");

    const skipped = await installAllHooks(dir, { autostart: true, ifMissing: true });
    expect(skipped.addedProviders).toEqual([]);
    expect(skipped.results.every((r) => r.skipped)).toBe(true);

    const preAfter = (await readJson(path.join(dir, ".claude", "settings.local.json"))).hooks
      .PreToolUse[0].hooks[0].command;
    expect(preAfter).toBe(preBefore);
  });

  it("applies --guard to Cursor, Antigravity, Codex, and Claude PreToolUse", async () => {
    await installAllHooks(dir, { guard: true, guardTimeout: 45, readUsage: true });
    const cursor = await readJson(cursorFile());
    expect(cursor.hooks.preToolUse[0]).toEqual({
      command: `${HOOK_COMMAND} --provider cursor --guard --guard-timeout 45`,
      timeout: 45,
      failClosed: false,
    });
    expect(cursor.hooks.postToolUse[0].command).not.toContain("--read-usage");

    const agy = await readJson(agyFile());
    expect(agy.ultronview.PreToolUse[0].hooks[0]).toEqual({
      type: "command",
      command: `${HOOK_COMMAND} --provider antigravity --guard --guard-timeout 45`,
      timeout: 45,
    });

    const codex = await readJson(codexFile());
    expect(codex.hooks.PreToolUse[0].hooks[0]).toEqual({
      type: "command",
      command: `${HOOK_COMMAND} --provider codex --guard --guard-timeout 45`,
      timeout: 45,
    });
  });
});

describe("installedHookProviders", () => {
  it("reads which tools already have UltronView hooks, and writes nothing", async () => {
    expect(await installedHookProviders(dir)).toEqual([]);
    // A broken or foreign hooks file counts as no hooks.
    await mkdir(path.join(dir, ".codex"), { recursive: true });
    await writeFile(path.join(dir, ".codex", "hooks.json"), "{ not json", "utf8");
    await mkdir(path.join(dir, ".cursor"), { recursive: true });
    await writeFile(
      path.join(dir, ".cursor", "hooks.json"),
      JSON.stringify({ version: 1, hooks: { stop: [{ command: "node other-tool.mjs" }] } }),
      "utf8",
    );
    expect(await installedHookProviders(dir)).toEqual([]);

    await installAllHooks(dir, { providers: ["claude", "antigravity"] });
    expect(await installedHookProviders(dir)).toEqual(["claude", "antigravity"]);
    // Only the two requested files were written; the others are untouched.
    expect(await readFile(path.join(dir, ".codex", "hooks.json"), "utf8")).toBe("{ not json");
    expect(
      JSON.parse(await readFile(path.join(dir, ".cursor", "hooks.json"), "utf8")).hooks,
    ).toEqual({ stop: [{ command: "node other-tool.mjs" }] });
  });
});
