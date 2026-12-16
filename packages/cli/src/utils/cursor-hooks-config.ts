import fs from "node:fs";
import { mergeJsonValues } from "./managed-merge.js";
import { commandMatchesDeletedPath } from "./uninstall-scrubbers.js";

export const CURSOR_SESSION_START = ".cursor/hooks/session-start.py";
export const CURSOR_LEGACY_INJECTORS = [
  ".cursor/hooks/inject-shell-session-context.py",
  ".cursor/hooks/inject-subagent-context.py",
  ".cursor/hooks/inject-workflow-state.py",
];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasStartup(entries: unknown): boolean {
  return (
    Array.isArray(entries) &&
    entries.some(
      (entry: unknown) =>
        isObject(entry) &&
        (entry.type === undefined || entry.type === "command") &&
        typeof entry.command === "string" &&
        commandMatchesDeletedPath(entry.command, [CURSOR_SESSION_START]),
    )
  );
}

/** Cursor stores a flat list. Extra options on a registered hook are user-owned. */
export function mergeCursorHooks(existing: unknown, desired: unknown): unknown {
  const merged = mergeJsonValues(existing, desired);
  if (
    isObject(existing) &&
    isObject(existing.hooks) &&
    hasStartup(existing.hooks.sessionStart) &&
    isObject(merged) &&
    isObject(merged.hooks)
  ) {
    merged.hooks.sessionStart = existing.hooks.sessionStart;
  }
  return merged;
}

/** Identify stale registrations even if no Trellis files remain. */
export function cursorHooksNeedMigration(content: string): boolean {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return false;
  }
  if (!isObject(value) || !isObject(value.hooks)) return false;

  for (const [event, entries] of Object.entries(value.hooks)) {
    if (!Array.isArray(entries)) continue;
    let startupCount = 0;
    for (const entry of entries as unknown[]) {
      if (!isObject(entry) || typeof entry.command !== "string") continue;
      if (commandMatchesDeletedPath(entry.command, CURSOR_LEGACY_INJECTORS)) {
        return true;
      }
      if (
        event === "sessionStart" &&
        commandMatchesDeletedPath(entry.command, [CURSOR_SESSION_START])
      ) {
        startupCount += 1;
        if (startupCount > 1) return true;
      }
    }
  }
  return false;
}

/** Check the shape needed to merge Cursor hooks without replacing user data. */
export function readCursorHooksConfigIssue(
  filePath: string,
  requireSessionStart = false,
): string | null {
  let value: unknown;
  try {
    value = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  } catch (error) {
    return error instanceof SyntaxError
      ? "existing file is not valid JSON"
      : "Cursor hooks config could not be read";
  }
  if (!isObject(value)) return "Cursor hooks config must be a JSON object";
  if (
    value.version !== undefined &&
    (typeof value.version !== "number" ||
      !Number.isInteger(value.version) ||
      value.version < 1)
  ) {
    return "Cursor hooks version must be a positive integer";
  }
  if (value.hooks !== undefined && !isObject(value.hooks)) {
    return "Cursor hooks must be an object";
  }
  const hooks = value.hooks as Record<string, unknown> | undefined;
  const startup = hooks?.sessionStart;
  if (
    startup !== undefined &&
    (!Array.isArray(startup) ||
      startup.some((entry: unknown) => {
        if (!isObject(entry)) return true;
        const text = entry.type === "prompt" ? entry.prompt : entry.command;
        return typeof text !== "string" || !text.trim();
      }))
  ) {
    return "Cursor sessionStart must be an array of command or prompt hooks";
  }
  if (requireSessionStart && !hasStartup(startup)) {
    return "mini-trellis sessionStart is not registered; run mini-trellis init --cursor";
  }
  return null;
}
