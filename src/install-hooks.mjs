// Adds or removes UltronView hooks in the watched project's IDE/CLI hook files:
//   - Claude Code: .claude/settings.local.json (never touches .claude/settings.json)
//   - Cursor:      .cursor/hooks.json
//   - Antigravity: .agents/hooks.json
//   - Codex:       .codex/hooks.json
// Keeps existing settings/hooks, and points at this tool's absolute hook path.
// Default hooks are fast/async (never slow agents down). `guard: true` makes only PreToolUse
// wait so the village can hold a tool call until you press Approve or Block.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GUARD_TIMEOUT } from "./contract.mjs";
import { HOOK_EVENTS } from "./hook.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const HOOK_FILE = path.resolve(HERE, "hook.mjs").split(path.sep).join("/");
export const HOOK_COMMAND = `node "${HOOK_FILE}"`;
export const HOOK_COMMAND_AUTOSTART = `node "${HOOK_FILE}" --autostart`;
// Hooks written by this install, by an npm or npx install anywhere else, or by an older name of the
// tool: reinstalling replaces them and removing takes them out.
const LEGACY_MARKERS = [
  HOOK_FILE,
  "ultronview/src/hook.mjs",
  "ultronsworld/src/hook.mjs",
  "agents-virtual-world/src/hook.mjs",
  "agent-village/hook.mjs",
];
const TOOL_EVENTS = new Set(["PreToolUse", "PostToolUse", "PostToolUseFailure"]);
const ANTIGRAVITY_TOOL_EVENTS = new Set(["PreToolUse", "PostToolUse"]);

export const HOOK_PROVIDERS = Object.freeze(["claude", "cursor", "antigravity", "codex"]);
export const PROVIDER_LABELS = Object.freeze({
  claude: "Claude Code",
  cursor: "Cursor",
  antigravity: "Antigravity",
  codex: "Codex",
});
export const CURSOR_EVENTS = Object.freeze([
  "sessionStart",
  "preToolUse",
  "postToolUse",
  "postToolUseFailure",
  "subagentStart",
  "subagentStop",
  "stop",
  "sessionEnd",
]);
export const ANTIGRAVITY_EVENTS = Object.freeze([
  "SessionStart",
  "PreToolUse",
  "PostToolUse",
  "Stop",
]);
export const CODEX_EVENTS = Object.freeze([
  "SessionStart",
  "UserPromptSubmit",
  "PreToolUse",
  "PostToolUse",
  "Stop",
]);

const PROVIDER_ALIASES = {
  claude: "claude",
  "claude-code": "claude",
  cursor: "cursor",
  antigravity: "antigravity",
  agy: "antigravity",
  codex: "codex",
  chatgpt: "codex",
};

/**
 * True when `file` sits in npx's download cache (`.../_npx/<hash>/node_modules/...`). npm may clear
 * that cache, and hooks pointing into it would then stop working.
 * @param {string} [file]
 */
export function inNpxCache(file = HOOK_FILE) {
  return /\/_npx\/[^/]+\/node_modules\//.test(String(file ?? "").replace(/\\/g, "/"));
}

function isOurs(h) {
  if (typeof h?.command !== "string") return false;
  const cmd = h.command.replace(/\\/g, "/");
  return LEGACY_MARKERS.some((marker) => cmd.includes(marker));
}

function isCurrentOurs(h) {
  if (typeof h?.command !== "string") return false;
  return h.command.replace(/\\/g, "/").includes(HOOK_FILE);
}

/**
 * Normalize `--provider` selection(s) into canonical provider IDs.
 * @param {string | string[] | undefined} raw
 * @returns {string[]}
 */
export function normalizeHookProviders(raw) {
  if (!raw || (Array.isArray(raw) && raw.length === 0)) return [...HOOK_PROVIDERS];
  const tokens = (Array.isArray(raw) ? raw : [raw])
    .flatMap((v) => String(v).split(","))
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0 || tokens.includes("all")) return [...HOOK_PROVIDERS];
  const out = [];
  for (const t of tokens) {
    const mapped = PROVIDER_ALIASES[t];
    if (!mapped) {
      throw new Error(
        `Unknown hook provider "${t}". Use "all", "claude", "cursor", "antigravity", or "codex".`,
      );
    }
    if (!out.includes(mapped)) out.push(mapped);
  }
  return out;
}

async function readJsonObject(file) {
  let parsed = {};
  let exists = false;
  try {
    const raw = await readFile(file, "utf8");
    exists = true;
    parsed = JSON.parse(raw);
  } catch (err) {
    if (err?.code !== "ENOENT") {
      throw new Error(
        `Could not read ${file}: it is not valid JSON. Fix or delete it, then run again.`,
      );
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${file} must contain a JSON object.`);
  }
  return { data: parsed, exists };
}

async function writeJsonObject(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function commandFor(
  provider,
  { hookCommand, autostart, guard, guardTimeout, readUsage, isPreTool },
) {
  let command =
    provider === "claude"
      ? hookCommand
      : `${HOOK_COMMAND} --provider ${provider}${autostart ? " --autostart" : ""}`;
  if (provider === "claude" && readUsage) command += " --read-usage";
  if (guard && isPreTool) command += ` --guard --guard-timeout ${guardTimeout}`;
  return command;
}

function sameFields(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function cleanGroupedArray(groups) {
  return groups
    .map((g) => ({
      ...g,
      hooks: Array.isArray(g?.hooks) ? g.hooks.filter((h) => !isOurs(h)) : [],
    }))
    .filter((g) => g.hooks.length > 0);
}

function groupedHasCurrent(hooksObj, events) {
  return events.some((event) => {
    const groups = Array.isArray(hooksObj?.[event]) ? hooksObj[event] : [];
    return groups.some((g) => Array.isArray(g?.hooks) && g.hooks.some(isCurrentOurs));
  });
}

/**
 * Validate a guard timeout in seconds (how long a held tool call may wait for Approve / Block).
 * @param {unknown} value
 * @returns {number}
 */
export function checkGuardTimeout(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < GUARD_TIMEOUT.min || n > GUARD_TIMEOUT.max) {
    throw new Error(
      `--guard-timeout must be a whole number of seconds from ${GUARD_TIMEOUT.min} to ${GUARD_TIMEOUT.max}.`,
    );
  }
  return n;
}

/**
 * The hook entry for one event.
 * @param {string} event
 * @param {{ hookCommand: string, guard: boolean, guardTimeout: number, readUsage: boolean }} opts
 */
export function hookEntryFor(event, { hookCommand, guard, guardTimeout, readUsage }) {
  let command = hookCommand;
  if (readUsage) command += " --read-usage";
  if (guard && event === "PreToolUse") {
    return {
      type: "command",
      command: `${command} --guard --guard-timeout ${guardTimeout}`,
      async: false,
      timeout: guardTimeout,
    };
  }
  return { type: "command", command, async: true, timeout: 5 };
}

async function syncGroupedHooks({
  provider,
  file,
  events,
  toolMatcher,
  includeAsync,
  remove,
  ifMissing,
  autostart,
  hookCommand,
  guard,
  guardTimeout,
  readUsage,
}) {
  const { data: settings } = await readJsonObject(file);
  const hooks = settings.hooks && typeof settings.hooks === "object" ? { ...settings.hooks } : {};

  if (!remove && ifMissing && groupedHasCurrent(hooks, events)) {
    return {
      provider,
      label: PROVIDER_LABELS[provider],
      file,
      hookCommand,
      added: [],
      removed: [],
      unchanged: [...events],
      skipped: true,
      guard,
      guardTimeout,
      readUsage: provider === "claude" ? readUsage : false,
    };
  }

  const added = [];
  const removed = [];
  const unchanged = [];

  for (const event of events) {
    const groups = Array.isArray(hooks[event]) ? hooks[event] : [];
    const isPreTool = event === "PreToolUse";
    const command = commandFor(provider, {
      hookCommand,
      autostart,
      guard,
      guardTimeout,
      readUsage,
      isPreTool,
    });
    const entry = {
      type: "command",
      command,
      ...(includeAsync ? { async: !(guard && isPreTool) } : {}),
      timeout: guard && isPreTool ? guardTimeout : 5,
    };
    const hasExact = groups.some(
      (g) => Array.isArray(g?.hooks) && g.hooks.some((h) => sameFields(h, entry)),
    );
    const hasOurs = groups.some((g) => Array.isArray(g?.hooks) && g.hooks.some(isOurs));

    if (remove) {
      if (!hasOurs) continue;
      const kept = cleanGroupedArray(groups);
      if (kept.length) hooks[event] = kept;
      else delete hooks[event];
      removed.push(event);
    } else if (hasExact) {
      unchanged.push(event);
    } else {
      const cleaned = hasOurs ? cleanGroupedArray(groups) : groups;
      const group = { hooks: [entry] };
      if (TOOL_EVENTS.has(event)) group.matcher = toolMatcher;
      hooks[event] = [...cleaned, group];
      added.push(event);
    }
  }

  if (Object.keys(hooks).length) settings.hooks = hooks;
  else delete settings.hooks;

  if (added.length || removed.length) {
    await writeJsonObject(file, settings);
  }
  return {
    provider,
    label: PROVIDER_LABELS[provider],
    file,
    hookCommand,
    added,
    removed,
    unchanged,
    skipped: false,
    guard,
    guardTimeout,
    readUsage: provider === "claude" ? readUsage : false,
  };
}

async function syncCursorHooks({
  projectRoot,
  remove,
  ifMissing,
  autostart,
  hookCommand,
  guard,
  guardTimeout,
}) {
  const file = path.join(path.resolve(projectRoot), ".cursor", "hooks.json");
  const { data: doc } = await readJsonObject(file);
  const hooks =
    doc.hooks && typeof doc.hooks === "object" && !Array.isArray(doc.hooks) ? { ...doc.hooks } : {};

  if (
    !remove &&
    ifMissing &&
    CURSOR_EVENTS.some((ev) => Array.isArray(hooks[ev]) && hooks[ev].some(isCurrentOurs))
  ) {
    return {
      provider: "cursor",
      label: PROVIDER_LABELS.cursor,
      file,
      hookCommand,
      added: [],
      removed: [],
      unchanged: [...CURSOR_EVENTS],
      skipped: true,
      guard,
      guardTimeout,
      readUsage: false,
    };
  }

  const added = [];
  const removed = [];
  const unchanged = [];

  for (const event of CURSOR_EVENTS) {
    const list = Array.isArray(hooks[event]) ? hooks[event] : [];
    const isPreTool = event === "preToolUse";
    const entry = {
      command: commandFor("cursor", {
        hookCommand,
        autostart,
        guard,
        guardTimeout,
        readUsage: false,
        isPreTool,
      }),
      timeout: guard && isPreTool ? guardTimeout : 5,
      ...(guard && isPreTool ? { failClosed: false } : {}),
    };
    const hasExact = list.some((h) => sameFields(h, entry));
    const hasOurs = list.some(isOurs);

    if (remove) {
      if (!hasOurs) continue;
      const kept = list.filter((h) => !isOurs(h));
      if (kept.length) hooks[event] = kept;
      else delete hooks[event];
      removed.push(event);
    } else if (hasExact) {
      unchanged.push(event);
    } else {
      const cleaned = hasOurs ? list.filter((h) => !isOurs(h)) : list;
      hooks[event] = [...cleaned, entry];
      added.push(event);
    }
  }

  if (doc.version === undefined && !remove) doc.version = 1;
  if (Object.keys(hooks).length) doc.hooks = hooks;
  else delete doc.hooks;

  if (added.length || removed.length) {
    await writeJsonObject(file, doc);
  }
  return {
    provider: "cursor",
    label: PROVIDER_LABELS.cursor,
    file,
    hookCommand,
    added,
    removed,
    unchanged,
    skipped: false,
    guard,
    guardTimeout,
    readUsage: false,
  };
}

function antigravityHasCurrent(block) {
  if (!block || typeof block !== "object") return false;
  return ANTIGRAVITY_EVENTS.some((event) => {
    const items = Array.isArray(block[event]) ? block[event] : [];
    if (ANTIGRAVITY_TOOL_EVENTS.has(event)) {
      return items.some((g) => Array.isArray(g?.hooks) && g.hooks.some(isCurrentOurs));
    }
    return items.some(isCurrentOurs);
  });
}

async function syncAntigravityHooks({
  projectRoot,
  remove,
  ifMissing,
  autostart,
  hookCommand,
  guard,
  guardTimeout,
}) {
  const file = path.join(path.resolve(projectRoot), ".agents", "hooks.json");
  const { data: doc } = await readJsonObject(file);
  const existing = doc.ultronview;

  if (!remove && ifMissing && antigravityHasCurrent(existing)) {
    return {
      provider: "antigravity",
      label: PROVIDER_LABELS.antigravity,
      file,
      hookCommand,
      added: [],
      removed: [],
      unchanged: [...ANTIGRAVITY_EVENTS],
      skipped: true,
      guard,
      guardTimeout,
      readUsage: false,
    };
  }

  const added = [];
  const removed = [];
  const unchanged = [];

  if (remove) {
    if (existing && typeof existing === "object") {
      for (const event of ANTIGRAVITY_EVENTS) {
        if (Array.isArray(existing[event]) && existing[event].length > 0) removed.push(event);
      }
      delete doc.ultronview;
    }
    if (removed.length) await writeJsonObject(file, doc);
    return {
      provider: "antigravity",
      label: PROVIDER_LABELS.antigravity,
      file,
      hookCommand,
      added,
      removed,
      unchanged,
      skipped: false,
      guard,
      guardTimeout,
      readUsage: false,
    };
  }

  const nextBlock = {};
  for (const event of ANTIGRAVITY_EVENTS) {
    const isPreTool = event === "PreToolUse";
    const entry = {
      type: "command",
      command: commandFor("antigravity", {
        hookCommand,
        autostart,
        guard,
        guardTimeout,
        readUsage: false,
        isPreTool,
      }),
      timeout: guard && isPreTool ? guardTimeout : 5,
    };
    const desired = ANTIGRAVITY_TOOL_EVENTS.has(event)
      ? [{ matcher: "*", hooks: [entry] }]
      : [entry];
    nextBlock[event] = desired;
    if (sameFields(existing?.[event], desired)) unchanged.push(event);
    else added.push(event);
  }

  if (added.length) {
    doc.ultronview = nextBlock;
    await writeJsonObject(file, doc);
  }
  return {
    provider: "antigravity",
    label: PROVIDER_LABELS.antigravity,
    file,
    hookCommand,
    added,
    removed,
    unchanged,
    skipped: false,
    guard,
    guardTimeout,
    readUsage: false,
  };
}

/**
 * Install or remove hooks in `<projectRoot>/.claude/settings.local.json`.
 * @param {string} projectRoot
 * @param {{ remove?: boolean, autostart?: boolean, hookCommand?: string, guard?: boolean, guardTimeout?: number, readUsage?: boolean, ifMissing?: boolean }} [opts]
 */
export async function installHooks(
  projectRoot,
  {
    remove = false,
    autostart = false,
    hookCommand = autostart ? HOOK_COMMAND_AUTOSTART : HOOK_COMMAND,
    guard = false,
    guardTimeout = GUARD_TIMEOUT.default,
    readUsage = false,
    ifMissing = false,
  } = {},
) {
  const timeout = guard ? checkGuardTimeout(guardTimeout) : GUARD_TIMEOUT.default;
  const file = path.join(path.resolve(projectRoot), ".claude", "settings.local.json");
  return syncGroupedHooks({
    provider: "claude",
    file,
    events: HOOK_EVENTS,
    toolMatcher: "*",
    includeAsync: true,
    remove,
    ifMissing,
    autostart,
    hookCommand,
    guard,
    guardTimeout: timeout,
    readUsage,
  });
}

/** Where each provider keeps its project hooks, relative to the project root. */
export const HOOK_FILES = Object.freeze({
  claude: [".claude", "settings.local.json"],
  cursor: [".cursor", "hooks.json"],
  antigravity: [".agents", "hooks.json"],
  codex: [".codex", "hooks.json"],
});

/** Every `command` string anywhere in a parsed hooks file. */
function hookCommands(node, out = []) {
  if (Array.isArray(node)) for (const item of node) hookCommands(item, out);
  else if (node && typeof node === "object") {
    if (typeof node.command === "string") out.push(node.command);
    for (const value of Object.values(node)) hookCommands(value, out);
  }
  return out;
}

/**
 * Which providers already have UltronView hooks in this project. Reads only; never writes.
 * A missing or unreadable file counts as no hooks.
 * @param {string} projectRoot
 * @returns {Promise<string[]>}
 */
export async function installedHookProviders(projectRoot) {
  const found = [];
  for (const provider of HOOK_PROVIDERS) {
    try {
      const raw = await readFile(
        path.join(path.resolve(projectRoot), ...HOOK_FILES[provider]),
        "utf8",
      );
      if (hookCommands(JSON.parse(raw)).some((command) => isOurs({ command })))
        found.push(provider);
    } catch {
      /* no file, or not JSON: no hooks there */
    }
  }
  return found;
}

/**
 * Install or remove UltronView hooks for one or more providers (Claude Code, Cursor, Antigravity, Codex).
 * @param {string} projectRoot
 * @param {{ providers?: string[] | string, remove?: boolean, autostart?: boolean, hookCommand?: string, guard?: boolean, guardTimeout?: number, readUsage?: boolean, ifMissing?: boolean, continueOnError?: boolean }} [opts]
 */
export async function installAllHooks(
  projectRoot,
  {
    providers = HOOK_PROVIDERS,
    remove = false,
    autostart = false,
    hookCommand = autostart ? HOOK_COMMAND_AUTOSTART : HOOK_COMMAND,
    guard = false,
    guardTimeout = GUARD_TIMEOUT.default,
    readUsage = false,
    ifMissing = false,
    continueOnError = false,
  } = {},
) {
  const timeout = guard ? checkGuardTimeout(guardTimeout) : GUARD_TIMEOUT.default;
  const targets = normalizeHookProviders(providers);
  const results = [];
  const errors = [];

  for (const provider of targets) {
    try {
      let res;
      if (provider === "claude") {
        res = await installHooks(projectRoot, {
          remove,
          autostart,
          hookCommand,
          guard,
          guardTimeout: timeout,
          readUsage,
          ifMissing,
        });
      } else if (provider === "codex") {
        res = await syncGroupedHooks({
          provider: "codex",
          file: path.join(path.resolve(projectRoot), ".codex", "hooks.json"),
          events: CODEX_EVENTS,
          toolMatcher: ".*",
          includeAsync: false,
          remove,
          ifMissing,
          autostart,
          hookCommand,
          guard,
          guardTimeout: timeout,
          readUsage: false,
        });
      } else if (provider === "cursor") {
        res = await syncCursorHooks({
          projectRoot,
          remove,
          ifMissing,
          autostart,
          hookCommand,
          guard,
          guardTimeout: timeout,
        });
      } else if (provider === "antigravity") {
        res = await syncAntigravityHooks({
          projectRoot,
          remove,
          ifMissing,
          autostart,
          hookCommand,
          guard,
          guardTimeout: timeout,
        });
      }
      if (res) results.push(res);
    } catch (err) {
      if (!continueOnError) throw err;
      errors.push({
        provider,
        label: PROVIDER_LABELS[provider],
        message: err?.message ?? String(err),
      });
    }
  }

  return {
    projectRoot: path.resolve(projectRoot),
    providers: targets,
    results,
    errors,
    addedProviders: results.filter((r) => r.added.length > 0).map((r) => r.label),
    removedProviders: results.filter((r) => r.removed.length > 0).map((r) => r.label),
    guard,
    guardTimeout: timeout,
    readUsage,
  };
}
