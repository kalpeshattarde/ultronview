// @ts-nocheck
import { spawn } from "node:child_process";
import http from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_GATES } from "../src/config.mjs";
import { classifyBash, providerReply, sanitizeHookInput } from "../src/hook.mjs";

const root = path.join(os.tmpdir(), "avw-sample-repo");
const HOOK = path.resolve(__dirname, "..", "src", "hook.mjs");

const dirs: string[] = [];
afterEach(async () => {
  while (dirs.length) await rm(dirs.pop()!, { recursive: true, force: true });
});

describe("sanitizeHookInput", () => {
  it("drops file content and makes the path relative", () => {
    const ev = sanitizeHookInput(
      {
        hook_event_name: "PreToolUse",
        session_id: "abc-123",
        tool_name: "Write",
        tool_use_id: "toolu_1",
        transcript_path: "/home/me/t.jsonl",
        tool_input: {
          file_path: path.join(root, "apps", "web", "x.ts"),
          content: "TOP-SECRET-BODY",
        },
      },
      root,
    );
    expect(ev.path).toBe("apps/web/x.ts");
    expect(ev.session).toMatch(/^[0-9a-f]{12}$/);
    const json = JSON.stringify(ev);
    expect(json).not.toContain("TOP-SECRET-BODY");
    expect(json).not.toContain("transcript");
    expect(json).not.toContain("abc-123");
  });

  it("marks a path outside the repo", () => {
    const ev = sanitizeHookInput(
      {
        hook_event_name: "PreToolUse",
        session_id: "s",
        tool_name: "Read",
        tool_input: { file_path: path.resolve(os.tmpdir(), "outside-secret.txt") },
      },
      root,
    );
    expect(ev.path).toBe("(outside repo)");
  });

  it("keeps only program and category for Bash", () => {
    const cmd =
      'API_KEY=sk-live-999 curl -H "Authorization: Bearer sk-live-999" https://x.example && npm run typecheck';
    const ev = sanitizeHookInput(
      {
        hook_event_name: "PreToolUse",
        session_id: "s",
        tool_name: "Bash",
        tool_input: { command: cmd, description: "secret" },
      },
      root,
    );
    expect(ev.bash).toEqual({ program: "curl", category: "typecheck" });
    expect(JSON.stringify(ev)).not.toContain("sk-live");
    expect(JSON.stringify(ev)).not.toContain("example");
  });

  it("gives Grep and Glob no path", () => {
    const ev = sanitizeHookInput(
      {
        hook_event_name: "PreToolUse",
        session_id: "s",
        tool_name: "Grep",
        tool_input: { pattern: "password", path: "/x" },
      },
      root,
    );
    expect(ev.tool).toBe("Grep");
    expect(ev.path).toBeUndefined();
    expect(JSON.stringify(ev)).not.toContain("password");
  });

  it("sanitises agent fields", () => {
    const ev = sanitizeHookInput(
      {
        hook_event_name: "SubagentStart",
        session_id: "s",
        agent_id: "a".repeat(200),
        agent_type: "db rls<script>/engineer" + "x".repeat(200),
      },
      root,
    );
    expect(ev.agentId.length).toBe(80);
    expect(ev.agentType).toMatch(/^[A-Za-z0-9_.-]+$/);
    expect(ev.agentType.length).toBeLessThanOrEqual(80);
  });

  it("ignores unknown events and junk", () => {
    expect(sanitizeHookInput(null, root)).toBeNull();
    expect(sanitizeHookInput({ hook_event_name: "Nope" }, root)).toBeNull();
  });

  it("normalizes Cursor, Antigravity, and Codex payloads without leaking secrets or contents", () => {
    const cursorEv = sanitizeHookInput(
      {
        hook_event_name: "preToolUse",
        conversation_id: "cursor-conv-1",
        workspace_roots: [root],
        tool_name: "Shell",
        tool_input: { command: "TOKEN=secret123 npx vitest run" },
      },
      root,
    );
    expect(cursorEv.event).toBe("PreToolUse");
    expect(cursorEv.provider).toBe("cursor");
    expect(cursorEv.tool).toBe("Bash");
    expect(cursorEv.bash).toEqual({ program: "npx", category: "tests" });
    expect(JSON.stringify(cursorEv)).not.toContain("secret123");
    expect(JSON.stringify(cursorEv)).not.toContain("cursor-conv-1");

    const agyFail = sanitizeHookInput(
      {
        hookEventName: "PostToolUse",
        conversationId: "agy-conv-9",
        workspacePaths: [root],
        error: "exit status 1",
        toolCall: {
          id: "call_1",
          name: "replace_file_content",
          args: {
            TargetFile: path.join(root, "src", "app.ts"),
            ReplacementContent: "TOP_SECRET_BODY",
          },
        },
      },
      root,
    );
    expect(agyFail.event).toBe("PostToolUseFailure");
    expect(agyFail.provider).toBe("antigravity");
    expect(agyFail.tool).toBe("Edit");
    expect(agyFail.path).toBe("src/app.ts");
    expect(JSON.stringify(agyFail)).not.toContain("TOP_SECRET_BODY");
    expect(JSON.stringify(agyFail)).not.toContain("agy-conv-9");

    const codexPatch = sanitizeHookInput(
      {
        hook_event_name: "PreToolUse",
        session_id: "codex-thr-1",
        tool_name: "apply_patch",
        tool_input: {
          patch:
            "*** Begin Patch\n*** Update File: src/server.mjs\n@@\n+SECRET_LINE\n*** End Patch",
        },
      },
      root,
      DEFAULT_GATES,
      { provider: "codex" },
    );
    expect(codexPatch.provider).toBe("codex");
    expect(codexPatch.tool).toBe("Edit");
    expect(codexPatch.path).toBe("src/server.mjs");
    expect(JSON.stringify(codexPatch)).not.toContain("SECRET_LINE");

    // Codex sends apply_patch's patch text in tool_input.command.
    const codexCommandPatch = sanitizeHookInput(
      {
        hook_event_name: "PostToolUse",
        session_id: "codex-thr-2",
        tool_name: "apply_patch",
        tool_input: {
          command: "*** Begin Patch\n*** Add File: docs/notes.md\n+SECRET_LINE\n*** End Patch",
        },
      },
      root,
      DEFAULT_GATES,
      { provider: "codex" },
    );
    expect(codexCommandPatch.tool).toBe("Edit");
    expect(codexCommandPatch.path).toBe("docs/notes.md");
    expect(JSON.stringify(codexCommandPatch)).not.toContain("SECRET_LINE");
  });

  it("formats provider replies cleanly for Antigravity, Cursor, and Claude/Codex", () => {
    expect(providerReply("antigravity", "PreToolUse")).toEqual({
      code: 0,
      stdout: '{"decision":"allow"}',
    });
    expect(providerReply("antigravity", "PreToolUse", { block: true, reason: "Loop" })).toEqual({
      code: 0,
      stdout: '{"decision":"deny","reason":"Loop"}',
    });
    expect(providerReply("antigravity", "Stop")).toEqual({ code: 0, stdout: "{}" });

    expect(providerReply("cursor", "preToolUse")).toEqual({ code: 0, stdout: "{}" });
    expect(providerReply("cursor", "PreToolUse")).toEqual({
      code: 0,
      stdout: '{"permission":"allow"}',
    });
    expect(
      JSON.parse(
        providerReply("cursor", "PreToolUse", { block: true, reason: "Conflict" }).stdout!,
      ),
    ).toMatchObject({ permission: "deny" });
    expect(providerReply("codex", "PreToolUse", { block: true, reason: "Paused" }).code).toBe(2);
  });
});

describe("classifyBash", () => {
  it.each([
    ["npm run typecheck", "typecheck"],
    ["npx tsc --noEmit", "typecheck"],
    ["npm run lint", "lint"],
    ["npx eslint .", "lint"],
    ["npx prettier --check x", "lint"],
    ["npx vitest run tests", "tests"],
    ["npm test", "tests"],
    ["pytest -q", "tests"],
    ["npm run build", "build"],
    ["npx vite build", "build"],
    ['git commit -m "npm run build"', "git_commit"],
    ["git push origin main", "git_push"],
    ["git status -sb", "git_other"],
    ["npm install", "npm_other"],
    ["ls -la", "other"],
    ["cd apps/web && npm run typecheck", "typecheck"],
    ["echo hi; npx vitest run && git commit -m x", "tests"],
    ["", "other"],
  ])("%s -> %s", (cmd, cat) => {
    expect(classifyBash(cmd, DEFAULT_GATES)).toBe(cat);
  });

  it("uses custom gates from config", () => {
    const customGates = [
      { id: "e2e", name: "Playwright", commandPatterns: ["playwright test"] },
      { id: "sec", name: "Security audit", commandPatterns: ["npm audit"] },
    ];
    expect(classifyBash("npx playwright test", customGates)).toBe("e2e");
    expect(classifyBash("npm audit --omit=dev", customGates)).toBe("sec");
  });
});

function runHook(stdin: string, port: number | undefined, projectDir = root, args: string[] = []) {
  return new Promise<{ code: number | null; out: string; ms: number }>((resolve) => {
    const t0 = Date.now();
    const env = { ...process.env, CLAUDE_PROJECT_DIR: projectDir };
    if (port !== undefined) env.AVW_PORT = String(port);
    else delete env.AVW_PORT;
    delete env.RF_VILLAGE_PORT;

    const p = spawn(process.execPath, [HOOK, ...args], { env });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => resolve({ code, out, ms: Date.now() - t0 }));
    p.stdin.end(stdin);
  });
}

describe("hook.mjs as a process", () => {
  it("posts the sanitised event using project config port and custom gates, and prints nothing", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "avw-hook-cfg-"));
    dirs.push(dir);
    const got: any[] = [];
    const srv = http.createServer((req, res) => {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => {
        got.push({ url: req.url, type: req.headers["content-type"], body: JSON.parse(b) });
        res.writeHead(204).end();
      });
    });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
    const port = (srv.address() as any).port;

    await writeFile(
      path.join(dir, "agents-village.config.json"),
      JSON.stringify({
        port,
        gates: [{ id: "e2e", name: "Playwright", commandPatterns: ["playwright test"] }],
      }),
      "utf8",
    );

    const input = {
      hook_event_name: "PreToolUse",
      session_id: "s1",
      tool_name: "Bash",
      tool_input: { command: "npx playwright test --ui" },
    };
    const r = await runHook(JSON.stringify(input), undefined, dir);
    srv.close();

    expect(r.code).toBe(0);
    expect(r.out).toBe("");
    expect(got).toHaveLength(1);
    expect(got[0].url).toBe("/events");
    expect(got[0].type).toBe("application/json");
    expect(got[0].body.bash.category).toBe("e2e");
  });

  it("exits 0 quickly and silently when the server is down or the input is bad", async () => {
    const down = http.createServer();
    await new Promise<void>((r) => down.listen(0, "127.0.0.1", () => r()));
    const port = (down.address() as any).port;
    await new Promise((r) => down.close(r));
    const a = await runHook(JSON.stringify({ hook_event_name: "Stop", session_id: "s" }), port);
    const b = await runHook("not json{", port);
    expect([a.code, b.code]).toEqual([0, 0]);
    expect(a.out + b.out).toBe("");
    expect(a.ms).toBeLessThan(2000);
  });

  it("handles Antigravity and Cursor hook processes end-to-end with JSON stdout", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "avw-hook-multi-"));
    dirs.push(dir);
    const got: any[] = [];
    const srv = http.createServer((req, res) => {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => {
        got.push(JSON.parse(b));
        res.writeHead(204).end();
      });
    });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
    const port = (srv.address() as any).port;

    const agyRes = await runHook(
      JSON.stringify({
        hookEventName: "PreToolUse",
        conversationId: "agy-1",
        workspacePaths: [dir],
        toolCall: { id: "t1", name: "write_to_file", args: { TargetFile: path.join(dir, "a.js") } },
      }),
      port,
      dir,
      ["--provider", "antigravity"],
    );
    const curRes = await runHook(
      JSON.stringify({
        hook_event_name: "postToolUse",
        conversation_id: "cur-1",
        workspace_roots: [dir],
        tool_name: "Read",
        tool_input: { file_path: path.join(dir, "b.js") },
      }),
      port,
      dir,
      ["--provider", "cursor"],
    );
    srv.close();

    expect(agyRes.code).toBe(0);
    expect(JSON.parse(agyRes.out)).toEqual({ decision: "allow" });
    expect(curRes.code).toBe(0);
    expect(JSON.parse(curRes.out)).toEqual({});
    expect(got).toHaveLength(2);
    expect(got[0]).toMatchObject({ provider: "antigravity", tool: "Write", path: "a.js" });
    expect(got[1]).toMatchObject({
      provider: "cursor",
      event: "PostToolUse",
      tool: "Read",
      path: "b.js",
    });
  });
});
