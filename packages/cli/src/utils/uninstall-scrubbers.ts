/**
 * Scrubbers for structured config files during `trellis uninstall`.
 *
 * Each scrubber takes the file content (and any context it needs) and returns
 * `{ content, fullyEmpty }`:
 * - `content` is the post-scrub text to write back if the file should remain.
 * - `fullyEmpty` is true when, after stripping every trellis-managed value,
 *   nothing meaningful is left. The caller deletes the file in that case.
 *
 * Hook commands match their invoked script path. Compound shell commands and
 * commands that only mention a script are preserved for manual review.
 */

import { getConfigTemplate as getCodexConfigTemplate } from "../templates/codex/index.js";

export interface ScrubResult {
  content: string;
  fullyEmpty: boolean;
}

export type HookPathMatcher = string | ((normalizedPath: string) => boolean);

/** Split executable and arguments, keeping quoted Windows paths intact. */
export function splitCommandArgs(command: string): string[] {
  return (command.trim().match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? []).map(
    (token) => token.replace(/^(["'])(.*)\1$/s, "$2"),
  );
}

/**
 * Extract the normalized POSIX script path from a direct or Python-invoked
 * hook command, including ordinary script arguments. Returns null for compound
 * shell commands, non-Python commands, and unknown interpreter flags.
 */
export function extractInvokedScriptPath(command: string): string | null {
  const unquoted = command.replace(/"[^"]*"|'[^']*'/g, "");
  if (/[;&|<>\r\n]/.test(unquoted) || /\$\(|`/.test(command)) return null;
  const tokens = splitCommandArgs(command);
  if (tokens[0] === "/usr/bin/env" || tokens[0] === "env") tokens.shift();
  const normalize = (token: string | undefined): string | null =>
    token ? token.replaceAll("\\", "/") : null;
  if (tokens.length === 1) return normalize(tokens[0]);
  const executable = tokens[0]?.replaceAll("\\", "/").split("/").pop();
  if (
    !executable ||
    !/^(?:python(?:\d+(?:\.\d+)*)?|py)(?:\.exe)?$/i.test(executable)
  ) {
    return tokens[0]?.endsWith(".py") ? normalize(tokens[0]) : null;
  }
  let index = 1;
  while (index < tokens.length && tokens[index].startsWith("-")) {
    const flag = tokens[index];
    if (flag === "-X" || flag === "-W") index += 2;
    else if (/^-(?:[uIBEsS]+|[23](?:\.\d+)?|[XW].+)$/.test(flag)) index += 1;
    else return null;
  }
  return normalize(tokens[index]);
}

function pathMatchesMatcher(
  normalizedPath: string,
  matcher: HookPathMatcher,
): boolean {
  if (typeof matcher === "function") return matcher(normalizedPath);
  return normalizedPath === matcher || normalizedPath.endsWith("/" + matcher);
}

/**
 * Build a HookPathMatcher for direct children of `dir` (e.g. `.claude/hooks`)
 * using the same filename predicate as SCAN_RULES.
 */
export function matchHookInDir(
  dir: string,
  matchFileName: (name: string) => boolean,
): (normalizedPath: string) => boolean {
  const normalizedDir = dir.replaceAll("\\", "/").replace(/\/+$/, "");
  const prefix = `${normalizedDir}/`;
  const segment = `/${prefix}`;
  return (normalizedPath: string): boolean => {
    let rest: string;
    if (normalizedPath.startsWith(prefix)) {
      rest = normalizedPath.slice(prefix.length);
    } else {
      const idx = normalizedPath.lastIndexOf(segment);
      if (idx < 0) return false;
      rest = normalizedPath.slice(idx + segment.length);
    }
    return rest.length > 0 && !rest.includes("/") && matchFileName(rest);
  };
}

/** Match known script invocations, preserving commands that only mention a path.
 * Shell wrappers and unknown interpreter flags are left for manual review.
 */
export function commandMatchesDeletedPath(
  command: string,
  deletedPaths: readonly HookPathMatcher[],
): boolean {
  const scriptPath = extractInvokedScriptPath(command);
  return (
    scriptPath !== null &&
    deletedPaths.some((matcher) => pathMatchesMatcher(scriptPath, matcher))
  );
}

/**
 * Read the `command` (or fallback `bash` / `powershell`) string out of an
 * arbitrary hook entry. Copilot's flat schema uses `bash` + `powershell`
 * instead of `command` for some events.
 */
function getEntryCommand(entry: unknown): string | null {
  if (entry === null || typeof entry !== "object") {
    return null;
  }
  const obj = entry as Record<string, unknown>;
  if (typeof obj.command === "string") return obj.command;
  if (typeof obj.bash === "string") return obj.bash;
  if (typeof obj.powershell === "string") return obj.powershell;
  return null;
}

const CLAUDE_TRELLIS_STATUSLINE = ".claude/hooks/statusline.py";

function isTrellisClaudeStatusLine(
  value: unknown,
  deletedPaths: readonly HookPathMatcher[],
): boolean {
  if (
    !deletedPaths.some((matcher) =>
      pathMatchesMatcher(CLAUDE_TRELLIS_STATUSLINE, matcher),
    )
  )
    return false;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const command = getEntryCommand(value);
  return (
    command !== null &&
    commandMatchesDeletedPath(command, [CLAUDE_TRELLIS_STATUSLINE])
  );
}

/**
 * Scrub a hooks-shaped settings JSON file.
 *
 * `mode = "nested"` → `hooks.{Event}.[ {matcher?, hooks: [ {command,...} ]} ]`
 * `mode = "flat"`   → `hooks.{Event}.[ {command,...} ]`
 *
 * Strips every entry whose command references a path in `deletedPaths`,
 * then bottom-up cleans empty containers (matcher block, event array, hooks
 * object). The exact opt-in Trellis Claude statusLine command is also removed;
 * other keys outside `hooks` (e.g. `env`, `model`, `permissions`, `version`)
 * are preserved.
 */
export function scrubHooksJson(
  content: string,
  deletedPaths: readonly HookPathMatcher[],
  mode: "nested" | "flat",
): ScrubResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    // Malformed JSON — leave it untouched, caller will skip.
    return { content, fullyEmpty: false };
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { content, fullyEmpty: false };
  }

  const root = parsed as Record<string, unknown>;
  if (isTrellisClaudeStatusLine(root.statusLine, deletedPaths)) {
    delete root.statusLine;
  }
  const hooks = root.hooks;

  if (hooks === undefined) {
    // No hooks block — nothing to scrub. Treat as fully empty only if the
    // entire file has no other keys.
    const fullyEmpty = Object.keys(root).length === 0;
    return { content: JSON.stringify(root, null, 2) + "\n", fullyEmpty };
  }

  if (hooks === null || typeof hooks !== "object" || Array.isArray(hooks)) {
    // hooks is some unexpected shape — leave it alone.
    return { content, fullyEmpty: false };
  }

  const hooksObj = hooks as Record<string, unknown>;

  for (const eventName of Object.keys(hooksObj)) {
    const eventArr = hooksObj[eventName];
    if (!Array.isArray(eventArr)) continue;

    const filteredEvent: unknown[] = [];

    for (const entry of eventArr) {
      if (mode === "flat") {
        const cmd = getEntryCommand(entry);
        if (cmd !== null && commandMatchesDeletedPath(cmd, deletedPaths)) {
          continue; // drop trellis entry
        }
        filteredEvent.push(entry);
      } else {
        // nested: entry is { matcher?, hooks: [...] }
        if (entry === null || typeof entry !== "object") {
          filteredEvent.push(entry);
          continue;
        }
        const matcherBlock = entry as Record<string, unknown>;
        const inner = matcherBlock.hooks;
        if (!Array.isArray(inner)) {
          filteredEvent.push(entry);
          continue;
        }

        const filteredInner = inner.filter((sub) => {
          const cmd = getEntryCommand(sub);
          return !(
            cmd !== null && commandMatchesDeletedPath(cmd, deletedPaths)
          );
        });

        if (filteredInner.length === 0) {
          // Whole matcher block is now empty → drop the block.
          continue;
        }

        // Reconstruct the block with the filtered inner list.
        const rebuilt: Record<string, unknown> = { ...matcherBlock };
        rebuilt.hooks = filteredInner;
        filteredEvent.push(rebuilt);
      }
    }

    if (filteredEvent.length === 0) {
      // Drop the whole event array.
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete hooksObj[eventName];
    } else {
      hooksObj[eventName] = filteredEvent;
    }
  }

  // If hooks is empty → drop the key.
  if (Object.keys(hooksObj).length === 0) {
    delete root.hooks;
  } else {
    root.hooks = hooksObj;
  }

  const fullyEmpty = Object.keys(root).length === 0;
  return {
    content: JSON.stringify(root, null, 2) + "\n",
    fullyEmpty,
  };
}

/**
 * Report whether `scrubHooksJson` would remove at least one hook entry or
 * Trellis Claude statusLine from `content` using the same matching rules.
 */
export function hasMatchingHooksJson(
  content: string,
  deletedPaths: readonly HookPathMatcher[],
  mode: "nested" | "flat",
): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return false;
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return false;
  }

  const root = parsed as Record<string, unknown>;
  if (isTrellisClaudeStatusLine(root.statusLine, deletedPaths)) {
    return true;
  }

  const hooks = root.hooks;
  if (hooks === null || typeof hooks !== "object" || Array.isArray(hooks)) {
    return false;
  }

  for (const eventArr of Object.values(hooks as Record<string, unknown>)) {
    if (!Array.isArray(eventArr)) continue;
    for (const entry of eventArr) {
      if (mode === "flat") {
        const cmd = getEntryCommand(entry);
        if (cmd !== null && commandMatchesDeletedPath(cmd, deletedPaths)) {
          return true;
        }
        continue;
      }
      if (entry === null || typeof entry !== "object") continue;
      const inner = (entry as Record<string, unknown>).hooks;
      if (!Array.isArray(inner)) continue;
      if (
        inner.some((sub) => {
          const cmd = getEntryCommand(sub);
          return cmd !== null && commandMatchesDeletedPath(cmd, deletedPaths);
        })
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Trellis-specific values written by the Pi configurator.
 *
 * The `extensions`/`skills`/`prompts` arrays are paths relative to `.pi/`. We
 * remove the exact entries that the Pi configurator emits.
 */
const PI_TRELLIS_EXTENSION = "./extensions/mini-trellis/index.ts";
const LEGACY_PI_EXTENSION = "./extensions/trellis/index.ts";
const PI_TRELLIS_SKILLS = "./skills";
const PI_TRELLIS_PROMPTS = "./prompts";
const PI_SUBAGENTS_PACKAGE = "npm:pi-subagents";

function isTrellisPiEntry(value: unknown, target: string): boolean {
  return typeof value === "string" && value === target;
}

function isTrellisPiExtension(value: unknown): boolean {
  return value === PI_TRELLIS_EXTENSION || value === LEGACY_PI_EXTENSION;
}

function withoutPiSubagents(packagesValue: unknown): unknown[] | null {
  if (!Array.isArray(packagesValue)) return null;
  return packagesValue.filter((entry) => {
    if (entry !== null && typeof entry === "object" && !Array.isArray(entry)) {
      return (entry as Record<string, unknown>).source !== PI_SUBAGENTS_PACKAGE;
    }
    return entry !== PI_SUBAGENTS_PACKAGE;
  });
}

/**
 * Scrub `.pi/settings.json`:
 * - drop `enableSkillCommands` (trellis-flagged)
 * - remove trellis entries from `extensions`/`skills`/`prompts` arrays
 * - remove trellis-managed `packages["npm:pi-subagents"]` isolation override
 * - drop arrays that become empty
 */
export function scrubPiSettings(content: string): ScrubResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return { content, fullyEmpty: false };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { content, fullyEmpty: false };
  }

  const root = parsed as Record<string, unknown>;

  if ("enableSkillCommands" in root) {
    delete root.enableSkillCommands;
  }

  const extensions = root.extensions;
  if (Array.isArray(extensions)) {
    const filtered = extensions.filter((value) => !isTrellisPiExtension(value));
    if (filtered.length === 0) delete root.extensions;
    else root.extensions = filtered;
  }

  const arrayCleanups: [string, string][] = [
    ["skills", PI_TRELLIS_SKILLS],
    ["prompts", PI_TRELLIS_PROMPTS],
  ];
  for (const [key, target] of arrayCleanups) {
    const arr = root[key];
    if (!Array.isArray(arr)) continue;
    const filtered = arr.filter((v) => !isTrellisPiEntry(v, target));
    if (filtered.length === 0) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete root[key];
    } else {
      root[key] = filtered;
    }
  }

  const filteredPackages = withoutPiSubagents(root.packages);
  if (filteredPackages) {
    if (filteredPackages.length === 0) delete root.packages;
    else root.packages = filteredPackages;
  }

  const fullyEmpty = Object.keys(root).length === 0;
  return {
    content: JSON.stringify(root, null, 2) + "\n",
    fullyEmpty,
  };
}

/**
 * Remove Trellis-only Pi entries while keeping mini-trellis and user config.
 *
 * `migrate` uses this before rewriting Pi settings. It drops the upstream
 * extension path and the `pi-subagents` package Trellis installed, and leaves
 * `enableSkillCommands`, `./skills`, prompts, and any other user entries.
 */
export function scrubLegacyTrellisPiSettings(content: string): ScrubResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return { content, fullyEmpty: false };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { content, fullyEmpty: false };
  }

  const root = parsed as Record<string, unknown>;
  if (Array.isArray(root.extensions)) {
    const filtered = root.extensions.filter(
      (value) => value !== LEGACY_PI_EXTENSION,
    );
    if (filtered.length === 0) delete root.extensions;
    else root.extensions = filtered;
  }

  const filteredPackages = withoutPiSubagents(root.packages);
  if (filteredPackages) {
    if (filteredPackages.length === 0) delete root.packages;
    else root.packages = filteredPackages;
  }

  const fullyEmpty = Object.keys(root).length === 0;
  return {
    content: JSON.stringify(root, null, 2) + "\n",
    fullyEmpty,
  };
}

/**
 * Scrub `.codex/config.toml`.
 *
 * The current Trellis-emitted file has three owned chunks:
 * 1. The line `project_doc_fallback_filenames = ["AGENTS.md"]`.
 * 2. Comment lines derived from the current shipped Codex config template,
 *    plus an allowlist of legacy template comments.
 * 3. The exact `[agents].max_depth = 1` setting.
 *
 * Strategy: line-based removal. We strip:
 *  - the `project_doc_fallback_filenames = ...` line
 *  - any line that is *only* a known Trellis template comment
 *  - Trellis's exact `max_depth = 1`, retaining `[agents]` when user keys remain
 *  - blank lines that surrounded those removals
 *
 * If the user added their own non-trellis lines, they are preserved as-is.
 * "Fully empty" = post-scrub content has no non-whitespace characters.
 */
export function scrubCodexConfigToml(content: string): ScrubResult {
  const legacyCommentMarkers = [
    "Project-scoped Codex defaults for Trellis workflows.",
    "Codex loads this after ~/.codex/config.toml when you work in this project.",
    "Keep AGENTS.md as the primary project instruction file.",
    "NOTE: Trellis's SessionStart + UserPromptSubmit hooks require opt-in.",
    "Add the following to your USER-level config at ~/.codex/config.toml",
    "(not this project file — features.* must be enabled globally):",
    "[features]",
    "hooks = true",
    "codex_hooks = true",
    "Without this flag, hooks.json is ignored and Trellis context won't",
    "be injected into Codex sessions.",
  ];

  const currentTemplateCommentMarkers = getCodexConfigTemplate()
    .content.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("#"))
    .map((line) => line.replace(/^#+\s?/, "").trim())
    .filter((line) => line.length > 0);
  const trellisCommentMarkers = new Set([
    ...legacyCommentMarkers,
    ...currentTemplateCommentMarkers,
  ]);

  // A comment line is "trellis-known" if its content (after `#` and spaces)
  // matches one of the known marker strings exactly OR is an empty `#` line.
  function isTrellisCommentLine(line: string): boolean {
    const trimmed = line.trim();
    if (!trimmed.startsWith("#")) return false;
    const inner = trimmed.replace(/^#+\s?/, "").trim();
    if (inner.length === 0) return true; // bare `#` line inside trellis block
    return trellisCommentMarkers.has(inner);
  }

  function isTrellisAssignment(line: string): boolean {
    return /^\s*project_doc_fallback_filenames\s*=/.test(line);
  }

  const filteredLines = content
    .split(/\r?\n/)
    .filter(
      (line) => !isTrellisAssignment(line) && !isTrellisCommentLine(line),
    );

  // Trellis currently owns `[agents].max_depth = 1`. Remove the assignment,
  // but retain the table header if user-owned keys remain in that table.
  const withoutAgentDepth: string[] = [];
  for (let index = 0; index < filteredLines.length; index += 1) {
    const line = filteredLines[index] ?? "";
    if (!/^\s*\[agents\]\s*$/.test(line)) {
      withoutAgentDepth.push(line);
      continue;
    }

    const tableLines: string[] = [];
    let cursor = index + 1;
    const tableHeader = /^\s*\[\[?[^\]]+\]\]?\s*$/;
    while (
      cursor < filteredLines.length &&
      !tableHeader.test(filteredLines[cursor] ?? "")
    ) {
      const candidate = filteredLines[cursor] ?? "";
      if (!/^\s*max_depth\s*=\s*1\s*(?:#.*)?$/.test(candidate)) {
        tableLines.push(candidate);
      }
      cursor += 1;
    }
    const hasUserTableContent = tableLines.some((candidate) => {
      const trimmed = candidate.trim();
      return trimmed.length > 0 && !trimmed.startsWith("#");
    });
    if (hasUserTableContent) {
      withoutAgentDepth.push(line, ...tableLines);
    } else {
      withoutAgentDepth.push(
        ...tableLines.filter((candidate) => candidate.trim().length > 0),
      );
    }
    index = cursor - 1;
  }

  const out: string[] = [];
  let prevWasBlank = true; // start-of-file counts as blank for collapsing

  for (const rawLine of withoutAgentDepth) {
    const isBlank = rawLine.trim().length === 0;
    if (isBlank && prevWasBlank) {
      continue; // collapse runs of blanks created by removals
    }
    out.push(rawLine);
    prevWasBlank = isBlank;
  }

  // Trim trailing blank lines.
  while (out.length > 0 && out[out.length - 1].trim().length === 0) {
    out.pop();
  }

  const result = out.length > 0 ? out.join("\n") + "\n" : "";
  const fullyEmpty = result.trim().length === 0;
  return { content: result, fullyEmpty };
}

export function scrubManagedMarkdownBlock(
  content: string,
  startMarker: string,
  endMarker: string,
): ScrubResult {
  const start = content.indexOf(startMarker);
  if (start === -1) {
    return { content, fullyEmpty: false };
  }

  const end = content.indexOf(endMarker, start);
  if (end === -1) {
    return { content, fullyEmpty: false };
  }

  const blockEnd = end + endMarker.length;
  const result = (content.slice(0, start) + content.slice(blockEnd))
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd();
  const normalized = result.length > 0 ? `${result}\n` : "";

  return {
    content: normalized,
    fullyEmpty: normalized.trim().length === 0,
  };
}
