import fs from "node:fs";
import { mergeJsonValues } from "./managed-merge.js";
import { commandMatchesDeletedPath } from "./uninstall-scrubbers.js";

export const TRAE_SESSION_START = ".trae/hooks/session-start.py";

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasSessionStart(value: Record<string, unknown>): boolean {
  if (!isObject(value.hooks) || !Array.isArray(value.hooks.SessionStart))
    return false;
  return value.hooks.SessionStart.some(
    (group: unknown) =>
      isObject(group) &&
      Array.isArray(group.hooks) &&
      group.hooks.some(
        (hook: unknown) =>
          isObject(hook) &&
          (hook.type === undefined || hook.type === "command") &&
          typeof hook.command === "string" &&
          commandMatchesDeletedPath(hook.command, [TRAE_SESSION_START]),
      ),
  );
}

/** Validate the nested command-hook format Trae owns before merging user data. */
export function readTraeHooksIssue(
  filePath: string,
  requireRegistration = false,
): string | null {
  let value: unknown;
  try {
    value = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  } catch {
    return "Trae hooks config could not be read as JSON";
  }
  if (!isObject(value)) return "Trae hooks config must be a JSON object";
  if (value.version !== undefined && value.version !== 1)
    return "Trae hooks version must be 1";
  if (value.hooks !== undefined && !isObject(value.hooks))
    return "Trae hooks must be an object";
  for (const [event, groups] of Object.entries(value.hooks ?? {})) {
    if (!Array.isArray(groups)) return `Trae hooks.${event} must be an array`;
    for (const group of groups) {
      if (
        !isObject(group) ||
        !Array.isArray(group.hooks) ||
        (group.matcher !== undefined && typeof group.matcher !== "string")
      )
        return `Trae hooks.${event} requires groups with a hooks array`;
      for (const hook of group.hooks) {
        if (
          !isObject(hook) ||
          (hook.type !== undefined && hook.type !== "command") ||
          typeof hook.command !== "string" ||
          !hook.command.trim()
        )
          return `Trae hooks.${event} contains an invalid command hook`;
      }
    }
  }
  if (requireRegistration && !hasSessionStart(value))
    return "mini-trellis SessionStart is not registered; run mini-trellis init --trae";
  return null;
}

/** A user may add handlers to our group; retain it without adding a second copy. */
export function mergeTraeHooks(existing: unknown, desired: unknown): unknown {
  const merged = mergeJsonValues(existing, desired);
  if (
    isObject(existing) &&
    isObject(merged) &&
    hasSessionStart(existing) &&
    isObject(existing.hooks) &&
    isObject(merged.hooks)
  ) {
    return {
      ...merged,
      hooks: { ...merged.hooks, SessionStart: existing.hooks.SessionStart },
    };
  }
  return merged;
}
