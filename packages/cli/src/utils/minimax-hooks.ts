import fs from "node:fs";
import path from "node:path";
import { writeFileAtomic } from "./atomic-write.js";
import { hashContent, readManifest } from "./managed-manifest.js";
import { lstatIfPresent, ManagedAssetConflict } from "./managed-path-safety.js";
import {
  extractInvokedScriptPath,
  type ScrubResult,
} from "./uninstall-scrubbers.js";

export const MINIMAX_HOOKS_PATH = ".minimax/hooks.json";
export const MINIMAX_SESSION_START = ".minimax/hooks/session-start.py";
const HOOK_NAME = "mini-trellis-session-start";
export const MINIMAX_HOOK_HINT = `For automatic context, review and enable ${HOOK_NAME} in MiniMax Code's project hook settings where available. Start mcode from the project root.`;
const MAX_BYTES = 256 * 1024;
const MAX_HANDLERS = 64;

export function miniMaxHooksTemplate(python: string): string {
  // Project enablement belongs to the host, outside the repository.
  const handler = {
    type: "command",
    name: HOOK_NAME,
    command: `${python} ${MINIMAX_SESSION_START}`,
    timeout: 10,
  };
  return (
    JSON.stringify(
      { hooks: { SessionStart: [{ hooks: [handler] }] } },
      null,
      2,
    ) + "\n"
  );
}

interface HookGroup extends Record<string, unknown> {
  hooks: unknown[];
}
interface HookDocument extends Record<string, unknown> {
  hooks: Record<string, HookGroup[]>;
}
interface HookInspection {
  document: HookDocument;
  registration?: { group: HookGroup; index: number };
  count: number;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function conflict(detail: string): never {
  throw new ManagedAssetConflict(MINIMAX_HOOKS_PATH, detail);
}

// MiniMax skips asynchronous commands and invalid timeouts. A matching
// script path alone is insufficient to claim a working registration.
function isSynchronousCommand(handler: Record<string, unknown>): boolean {
  const { timeout } = handler;
  return (
    handler.type === "command" &&
    handler.commandWindows === undefined &&
    handler.async !== true &&
    handler.asyncRewake !== true &&
    (handler.enabled === undefined || typeof handler.enabled === "boolean") &&
    (timeout === undefined ||
      (typeof timeout === "number" &&
        Number.isInteger(timeout) &&
        timeout >= 1 &&
        timeout <= 10))
  );
}

function inspect(content: string): HookInspection {
  if (Buffer.byteLength(content) > MAX_BYTES)
    conflict("MiniMax Code hooks exceed 256 KiB");
  let value: unknown;
  try {
    value = JSON.parse(content) as unknown;
  } catch {
    conflict("MiniMax Code hooks must be valid JSON");
  }
  if (!isObject(value) || !isObject(value.hooks))
    conflict("MiniMax Code requires a JSON object with a hooks object");
  if (value.enabled !== undefined && typeof value.enabled !== "boolean")
    conflict("MiniMax Code enabled must be a boolean");

  let count = 0;
  let registration: HookInspection["registration"];
  for (const [event, groups] of Object.entries(value.hooks)) {
    if (!Array.isArray(groups)) conflict(`hooks.${event} must be an array`);
    for (const group of groups) {
      if (!isObject(group) || !Array.isArray(group.hooks))
        conflict(`hooks.${event} requires groups with a hooks array`);
      for (const [index, handler] of group.hooks.entries()) {
        count++;
        if (!isObject(handler)) conflict(`Invalid handler in hooks.${event}`);
        const invokesScript =
          typeof handler.command === "string" &&
          extractInvokedScriptPath(handler.command)?.replace(/^\.\//, "") ===
            MINIMAX_SESSION_START;
        if (handler.name !== HOOK_NAME && !invokesScript) continue;
        if (
          registration ||
          event !== "SessionStart" ||
          group.matcher !== undefined ||
          handler.name !== HOOK_NAME ||
          !invokesScript ||
          !isSynchronousCommand(handler)
        )
          conflict(
            `Conflicting or duplicate ${HOOK_NAME} registration. Review the existing command before retrying`,
          );
        registration = { group: group as HookGroup, index };
      }
    }
  }
  return { document: value as HookDocument, registration, count };
}

/** Keep other handlers, including those added to the same group, byte-for-byte on refresh. */
export function mergeMiniMaxHooks(current: string, desired: string): string {
  const { document, registration, count } = inspect(current);
  if (count + (registration ? 0 : 1) > MAX_HANDLERS)
    conflict("MiniMax Code supports at most 64 active hook handlers");
  if (registration) return current;
  const template = JSON.parse(desired) as HookDocument;
  (document.hooks.SessionStart ??= []).push(...template.hooks.SessionStart);
  const result = JSON.stringify(document, null, 2) + "\n";
  if (Buffer.byteLength(result) > MAX_BYTES)
    conflict("Adding SessionStart would exceed the 256 KiB MiniMax Code limit");
  return result;
}

function isKnownHook(
  cwd: string,
  content: string,
  template: string | undefined,
): boolean {
  // Git may check out a managed Python file as CRLF. Refresh still owns overwrite confirmation.
  const lf = content.replaceAll("\r\n", "\n");
  if (content === template || lf === template) return true;
  const recorded = readManifest(cwd).files[MINIMAX_SESSION_START];
  if (!recorded) return false;
  return (
    hashContent(content) === recorded ||
    (lf !== content && hashContent(lf) === recorded)
  );
}

/** An init that skips an existing script must never register it as our command. */
export function checkMiniMaxHooks(
  cwd: string,
  files: Map<string, string>,
): boolean {
  const script = path.join(cwd, MINIMAX_SESSION_START);
  const file = path.join(cwd, MINIMAX_HOOKS_PATH);
  for (const relative of [MINIMAX_SESSION_START, MINIMAX_HOOKS_PATH]) {
    if (lstatIfPresent(path.join(cwd, relative))?.isSymbolicLink())
      throw new ManagedAssetConflict(
        relative,
        "MiniMax Code hook files must be regular project files",
      );
  }
  if (
    fs.existsSync(script) &&
    !isKnownHook(
      cwd,
      fs.readFileSync(script, "utf8"),
      files.get(MINIMAX_SESSION_START),
    )
  ) {
    throw new ManagedAssetConflict(
      MINIMAX_SESSION_START,
      "Review the existing script before registering the MiniMax Code hook",
    );
  }
  if (!fs.existsSync(file)) return false;
  if (fs.statSync(file).size > MAX_BYTES)
    conflict("MiniMax Code hooks exceed 256 KiB");
  const current = fs.readFileSync(file, "utf8");
  const desired = files.get(MINIMAX_HOOKS_PATH);
  if (!desired) throw new Error("Missing MiniMax Code hook template");
  return mergeMiniMaxHooks(current, desired) === current;
}

export function writeMiniMaxHooks(file: string, desired: string): void {
  const current = fs.existsSync(file)
    ? fs.readFileSync(file, "utf8")
    : undefined;
  const result =
    current === undefined ? desired : mergeMiniMaxHooks(current, desired);
  if (current === undefined)
    fs.mkdirSync(path.dirname(file), { recursive: true });
  if (result !== current) writeFileAtomic(file, result);
}

export function scrubMiniMaxHooks(
  content: string,
  deletedPaths: readonly string[],
): ScrubResult {
  if (!deletedPaths.includes(MINIMAX_SESSION_START))
    return { content, fullyEmpty: false };
  const { document, registration } = inspect(content);
  if (!registration) return { content, fullyEmpty: false };
  const { group, index } = registration;
  group.hooks.splice(index, 1);
  const groups = document.hooks.SessionStart;
  if (!group.hooks.length) groups.splice(groups.indexOf(group), 1);
  if (!groups.length) delete document.hooks.SessionStart;
  return {
    content: JSON.stringify(document, null, 2) + "\n",
    fullyEmpty:
      Object.keys(document).length === 1 && !Object.keys(document.hooks).length,
  };
}
