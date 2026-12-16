import fs from "node:fs";
import {
  ManagedAssetConflict,
  assertSafeManagedPath,
} from "./managed-path-safety.js";
import { mergeJsonValues } from "./managed-merge.js";
import {
  commandMatchesDeletedPath,
  splitCommandArgs,
} from "./uninstall-scrubbers.js";

export const STARTUP_SETTINGS = {
  "claude-code": ".claude/settings.json",
  codex: ".codex/hooks.json",
  codebuddy: ".codebuddy/settings.json",
  pi: ".pi/settings.json",
} as const;
type Host = keyof typeof STARTUP_SETTINGS;

export function checkStartupSettings(cwd: string, host: Host): void {
  const relative = STARTUP_SETTINGS[host];
  const file = assertSafeManagedPath(fs.realpathSync(cwd), relative, {
    followLeaf: true,
  });
  if (!fs.existsSync(file)) return;
  const issue = readStartupSettingsIssue(file, host);
  if (issue) throw new ManagedAssetConflict(relative, issue);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * RC.2 substituted "python3" in already rendered templates. Repair only the
 * exact old invocation for this launcher, even in a user-edited hook group.
 * The input is a fresh parse of the settings being merged.
 */
export function repairLegacyLauncher(
  relative: string,
  settings: unknown,
  launcher: string,
): void {
  if (!isObject(settings) || !isObject(settings.hooks)) return;
  const hooks = settings.hooks;
  const host = relative.split("/")[0];
  const twice = launcher.replaceAll("python3", () => launcher);
  if (host === ".zcode" && isObject(hooks.events)) {
    const groups = hooks.events.SessionStart;
    if (!Array.isArray(groups)) return;
    const [command, ...args] = splitCommandArgs(launcher);
    for (const group of groups as unknown[]) {
      if (!isObject(group) || !Array.isArray(group.hooks)) continue;
      for (const hook of group.hooks as unknown[]) {
        if (
          isObject(hook) &&
          hook.type === "process" &&
          hook.command === twice &&
          Array.isArray(hook.args) &&
          hook.args.length === 1 &&
          hook.args[0] === "${ZCODE_PROJECT_DIR}/.zcode/hooks/session-start.py"
        ) {
          hook.command = command;
          hook.args = [...args, hook.args[0]];
        }
      }
    }
    return;
  }
  if (twice === launcher) return;
  const startup = host === ".cursor" ? hooks.sessionStart : hooks.SessionStart;
  if (!Array.isArray(startup)) return;
  const utf8 = host === ".codex" || host === ".cursor" ? " -X utf8" : "";
  const script = " " + host + "/hooks/session-start.py";
  const old = twice.replaceAll("python3", () => launcher) + utf8 + script;
  const next = launcher + (launcher.endsWith(utf8) ? "" : utf8) + script;
  for (const group of startup as unknown[]) {
    if (!isObject(group)) continue;
    const entries = host === ".cursor" ? [group] : group.hooks;
    if (!Array.isArray(entries)) continue;
    for (const hook of entries as unknown[]) {
      if (
        isObject(hook) &&
        (hook.type === undefined || hook.type === "command") &&
        hook.command === old
      )
        hook.command = next;
    }
  }
}

/** Validate the structure we merge, while allowing unrelated settings/hook types. */
export function readStartupSettingsIssue(
  filePath: string,
  host: Host,
  requireRegistration = false,
): string | null {
  const name = {
    "claude-code": "Claude Code",
    codex: "Codex",
    codebuddy: "CodeBuddy",
    pi: "Pi",
  }[host];
  let value: unknown;
  try {
    value = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  } catch {
    return `${name} settings could not be read as JSON`;
  }
  if (!isObject(value)) return `${name} settings must be a JSON object`;
  if (host === "pi") {
    for (const key of ["extensions", "prompts"]) {
      if (value[key] !== undefined && !Array.isArray(value[key]))
        return `Pi ${key} must be an array`;
    }
    if (
      requireRegistration &&
      !(
        Array.isArray(value.extensions) &&
        value.extensions.includes("./extensions/mini-trellis/index.ts")
      )
    )
      return "mini-trellis Pi extension is not registered";
    return null;
  }
  if (value.hooks !== undefined && !isObject(value.hooks))
    return `${name} hooks must be an object`;
  const hooks = value.hooks as Record<string, unknown> | undefined;
  for (const [event, groups] of Object.entries(hooks ?? {})) {
    if (host !== "codebuddy" && event !== "SessionStart") continue;
    if (!Array.isArray(groups))
      return `${name} hooks.${event} must be an array`;
    for (const group of groups) {
      if (
        !isObject(group) ||
        !Array.isArray(group.hooks) ||
        (group.matcher !== undefined && typeof group.matcher !== "string")
      ) {
        return `${name} hooks.${event} requires matcher groups with a hooks array`;
      }
      if (typeof group.matcher === "string" && group.matcher !== "*") {
        try {
          new RegExp(group.matcher);
        } catch {
          return `${name} hooks.${event} contains an invalid matcher`;
        }
      }
      for (const hook of group.hooks) {
        if (
          !isObject(hook) ||
          typeof hook.type !== "string" ||
          !hook.type.trim() ||
          (hook.type === "command" &&
            (typeof hook.command !== "string" || !hook.command.trim()))
        ) {
          return `${name} hooks.${event} contains an invalid hook definition`;
        }
      }
    }
  }
  if (requireRegistration) {
    const groups = (hooks?.SessionStart ?? []) as Record<string, unknown>[];
    const script =
      host === "claude-code"
        ? ".claude/hooks/session-start.py"
        : `.${host}/hooks/session-start.py`;
    const sources =
      host === "codebuddy"
        ? ["startup"]
        : ["startup", "resume", "clear", "compact"];
    const missing = sources.filter(
      (source) =>
        !groups.some(
          (group) =>
            matches(group.matcher, source) &&
            (group.hooks as Record<string, unknown>[]).some(
              (hook) =>
                hook.type === "command" &&
                typeof hook.command === "string" &&
                commandMatchesDeletedPath(hook.command, [script]),
            ),
        ),
    );
    if (missing.length)
      return `mini-trellis SessionStart is not registered for ${missing.join(", ")}`;
  }
  return null;
}

function matches(matcher: unknown, source: unknown): boolean {
  if (matcher === undefined || matcher === "" || matcher === "*") return true;
  if (typeof matcher !== "string" || typeof source !== "string") return false;
  try {
    return new RegExp(`^(?:${matcher})$`).test(source);
  } catch {
    return false;
  }
}

/** Avoid repeating a managed command when a user adds hooks to its matcher group. */
export function mergeSessionSettings(
  existing: unknown,
  desired: unknown,
): unknown {
  if (!isObject(existing) || !isObject(desired))
    return mergeJsonValues(existing, desired);
  const merged = mergeJsonValues(existing, desired) as Record<string, unknown>;
  const hooks = isObject(existing.hooks) ? { ...existing.hooks } : {};
  for (const [event, wanted] of Object.entries(
    isObject(desired.hooks) ? desired.hooks : {},
  )) {
    if (!Array.isArray(wanted)) continue;
    const groups = Array.isArray(hooks[event])
      ? ([...hooks[event]] as Record<string, unknown>[])
      : [];
    for (const group of wanted as Record<string, unknown>[]) {
      const missing = (group.hooks as Record<string, unknown>[]).filter(
        (hook) =>
          !groups.some(
            (candidate) =>
              matches(candidate.matcher, group.matcher) &&
              Array.isArray(candidate.hooks) &&
              candidate.hooks.some(
                (present: unknown) =>
                  isObject(present) &&
                  present.type === hook.type &&
                  present.command === hook.command,
              ),
          ),
      );
      if (missing.length) groups.push({ ...group, hooks: missing });
    }
    hooks[event] = groups;
  }
  return { ...merged, hooks };
}
