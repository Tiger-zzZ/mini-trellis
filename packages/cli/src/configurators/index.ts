/**
 * Platform Registry — mini-trellis v1: claude, codex, opencode, pi.
 */

import fs from "node:fs";
import path from "node:path";
import {
  AI_TOOLS,
  getManagedPaths,
  type AITool,
  type CliFlag,
} from "../types/ai-tools.js";

import { collectClaudeTemplates, configureClaude } from "./claude.js";
import { collectOpenCodeTemplates, configureOpenCode } from "./opencode.js";
import { collectCodexTemplates, configureCodex } from "./codex.js";
import { collectPiTemplates, collectOmpTemplates } from "./pi.js";
import { collectDshTemplates } from "./dsh.js";
import { checkMiniMaxProject, collectMiniMaxTemplates } from "./minimax.js";
import { MINIMAX_SESSION_START } from "../utils/minimax-hooks.js";
import { collectCursorTemplates } from "./cursor.js";
import { collectTraeTemplates } from "./trae.js";
import { readTraeHooksIssue } from "../utils/trae-hooks.js";
import { collectCodeBuddyTemplates } from "./codebuddy.js";
import { collectKiroTemplates } from "./kiro.js";
import { collectZCodeTemplates } from "./zcode.js";
import { collectAntigravityTemplates } from "./antigravity.js";
import { collectDroidTemplates } from "./droid.js";
import {
  DROID_SESSION_HOOK,
  resolveDroidHooksPath,
} from "../utils/droid-hooks.js";
import {
  ANTIGRAVITY_SESSION_HOOK,
  readAntigravityRegistration,
} from "../utils/antigravity-hooks.js";

import {
  writeTemplateMap,
  renderTemplateMap,
  assertProjectTemplatePaths,
  type PlatformConfigureOptions,
} from "./shared.js";
import {
  openCodeSwitchFiles,
  parseOpenCodeVersion,
  resolveOpenCodeVersion,
} from "../utils/opencode-version.js";
import { readKiroHooksIssue } from "../utils/kiro-hooks.js";
import {
  STARTUP_SETTINGS,
  checkStartupSettings,
  readStartupSettingsIssue,
} from "../utils/startup-settings.js";
import { readCursorHooksConfigIssue } from "../utils/cursor-hooks-config.js";
import { readManifest } from "../utils/managed-manifest.js";
import { hasMatchingHooksJson } from "../utils/uninstall-scrubbers.js";
import { readZCodeConfigIssue } from "../utils/zcode-config.js";
import { ManagedAssetConflict } from "../utils/managed-path-safety.js";

interface PlatformFunctions {
  configure: (cwd: string, options?: PlatformConfigureOptions) => Promise<void>;
  collectTemplates?: (
    options?: PlatformConfigureOptions,
  ) => Map<string, string>;
}

function fromTemplates(
  collectTemplates: () => Map<string, string>,
): PlatformFunctions {
  return {
    configure: (cwd) => writeTemplateMap(cwd, collectTemplates()),
    collectTemplates,
  };
}

const PLATFORM_FUNCTIONS: Record<AITool, PlatformFunctions> = {
  "claude-code": {
    configure: configureClaude,
    collectTemplates: collectClaudeTemplates,
  },
  opencode: {
    configure: configureOpenCode,
    collectTemplates: collectOpenCodeTemplates,
  },
  codex: { configure: configureCodex, collectTemplates: collectCodexTemplates },
  pi: fromTemplates(collectPiTemplates),
  omp: fromTemplates(collectOmpTemplates),
  dsh: fromTemplates(collectDshTemplates),
  minimax: fromTemplates(collectMiniMaxTemplates),
  cursor: fromTemplates(collectCursorTemplates),
  trae: fromTemplates(collectTraeTemplates),
  codebuddy: fromTemplates(collectCodeBuddyTemplates),
  zcode: fromTemplates(collectZCodeTemplates),
  kiro: fromTemplates(collectKiroTemplates),
  antigravity: fromTemplates(collectAntigravityTemplates),
  droid: {
    collectTemplates: collectDroidTemplates,
    configure: (cwd, options) =>
      writeTemplateMap(
        cwd,
        collectDroidTemplates({
          droidHooksPath: options?.droidHooksPath ?? resolveDroidHooksPath(cwd),
        }),
      ),
  },
};

export const PLATFORM_IDS = Object.keys(AI_TOOLS) as AITool[];

export const CONFIG_DIRS = PLATFORM_IDS.map((id) => AI_TOOLS[id].configDir);

export const PLATFORM_MANAGED_DIRS = PLATFORM_IDS.flatMap((id) =>
  getManagedPaths(id),
);

export const ALL_MANAGED_DIRS = [".trellis", ...new Set(PLATFORM_MANAGED_DIRS)];

const DETECT_FILES: Record<AITool, string[]> = {
  antigravity: [ANTIGRAVITY_SESSION_HOOK],
  // `.factory/hooks.json` alone can be user-owned; it does not identify the host.
  droid: [DROID_SESSION_HOOK, ".factory/skills/mini-trellis-remember/SKILL.md"],
  "claude-code": [
    ".claude/hooks/session-start.py",
    ".claude/commands/mini-trellis/remember.md",
  ],
  codex: [".codex/hooks/session-start.py"],
  opencode: [
    ".opencode/plugins/session-start.js",
    ".opencode/plugins/mini-trellis/index.js",
  ],
  pi: [
    ".pi/extensions/mini-trellis/index.ts",
    ".pi/prompts/mini-trellis-remember.md",
  ],
  omp: [
    ".omp/extensions/mini-trellis/index.ts",
    ".omp/prompts/mini-trellis-remember.md",
    ".omp/skills/mini-trellis-session-insight/SKILL.md",
  ],
  dsh: [".dsh/skills/mini-trellis-remember/SKILL.md"],
  // Both hooks.json and hooks/session-start.py can belong to the user.
  minimax: [
    ".minimax/skills/mini-trellis-remember/SKILL.md",
    ".minimax/skills/mini-trellis-session-insight/SKILL.md",
    ".minimax/skills/mini-trellis-update-spec/SKILL.md",
    ".minimax/skills/mini-trellis-plan/SKILL.md",
    ".minimax/skills/mini-trellis-task/SKILL.md",
  ],
  cursor: [
    ".cursor/hooks/session-start.py",
    ".cursor/skills/mini-trellis-remember/SKILL.md",
  ],
  trae: [
    ".trae/hooks/session-start.py",
    ".trae/skills/mini-trellis-remember/SKILL.md",
  ],
  codebuddy: [
    ".codebuddy/hooks/session-start.py",
    ".codebuddy/commands/mini-trellis/remember.md",
  ],
  kiro: [
    ".kiro/hooks/mini-trellis.json",
    ".kiro/hooks/session-start.py",
    ".kiro/skills/mini-trellis-remember/SKILL.md",
  ],
  zcode: [
    ".zcode/hooks/session-start.py",
    // Shared .agents skills alone cannot identify the host; detect local conflicts too.
    ".zcode/skills/mini-trellis-remember/SKILL.md",
  ],
};

// A shared config alone belongs to the user. A surviving registration can
// still identify an incomplete installation without a manifest.
function hasRegistration(cwd: string, id: AITool): boolean {
  switch (id) {
    case "antigravity": {
      const { state } = readAntigravityRegistration(cwd);
      return state !== "missing" && state !== "invalid";
    }
    case "cursor":
      return !readCursorHooksConfigIssue(
        path.join(cwd, ".cursor/hooks.json"),
        true,
      );
    case "codebuddy":
    case "claude-code":
    case "pi":
      return !readStartupSettingsIssue(
        path.join(cwd, STARTUP_SETTINGS[id]),
        id,
        true,
      );
    case "zcode":
      return !readZCodeConfigIssue(path.join(cwd, ".zcode/config.json"), true);
    case "codex":
      try {
        const text = fs.readFileSync(
          path.join(cwd, STARTUP_SETTINGS.codex),
          "utf8",
        );
        return hasMatchingHooksJson(text, DETECT_FILES.codex, "nested");
      } catch {
        return false;
      }
    default:
      return false;
  }
}

export function getConfiguredPlatforms(cwd: string): Set<AITool> {
  const platforms = new Set<AITool>();
  const managed = readManifest(cwd).files;
  for (const id of PLATFORM_IDS) {
    const hits = DETECT_FILES[id];
    if (
      hits.some(
        (rel) => rel in managed || fs.existsSync(path.join(cwd, rel)),
      ) ||
      (id === "minimax" && MINIMAX_SESSION_START in managed) ||
      hasRegistration(cwd, id)
    )
      platforms.add(id);
  }
  return platforms;
}

export function getPlatformsWithPythonHooks(): AITool[] {
  return PLATFORM_IDS.filter((id) => AI_TOOLS[id].hasPythonHooks);
}

export function isManagedPath(dirPath: string): boolean {
  const normalized = dirPath.replace(/\\/g, "/");
  return ALL_MANAGED_DIRS.some(
    (d) => normalized.startsWith(d + "/") || normalized === d,
  );
}

export function isManagedRootDir(dirName: string): boolean {
  return ALL_MANAGED_DIRS.includes(dirName);
}

export function getPlatformManagedPaths(platformId: AITool): string[] {
  return getManagedPaths(platformId);
}

export function configurePlatform(
  platformId: AITool,
  cwd: string,
  options?: PlatformConfigureOptions,
): Promise<void> {
  return PLATFORM_FUNCTIONS[platformId].configure(cwd, options);
}

export function collectPlatformTemplates(
  platformId: AITool,
  options?: PlatformConfigureOptions,
): Map<string, string> | undefined {
  return PLATFORM_FUNCTIONS[platformId].collectTemplates?.(options);
}

/** Resolve once before any project writes; reuse for preview, install and manifest. */
export function resolvePlatformOptions(
  cwd: string,
  platforms: readonly AITool[],
  options: { opencodeVersion?: unknown } = {},
): PlatformConfigureOptions {
  const explicit = parseOpenCodeVersion(options.opencodeVersion);
  if (explicit && !platforms.includes("opencode"))
    throw new Error("--opencode-version requires selecting OpenCode");
  const resolved: PlatformConfigureOptions = {};
  if (platforms.includes("opencode")) {
    resolved.opencodeVersion = resolveOpenCodeVersion(cwd, explicit);
    const templates = renderTemplateMap(collectOpenCodeTemplates(resolved));
    assertProjectTemplatePaths(cwd, templates);
    openCodeSwitchFiles(cwd, resolved.opencodeVersion, templates);
  }
  if (platforms.includes("codebuddy"))
    assertProjectTemplatePaths(cwd, collectCodeBuddyTemplates());
  for (const host of Object.keys(
    STARTUP_SETTINGS,
  ) as (keyof typeof STARTUP_SETTINGS)[]) {
    if (platforms.includes(host)) checkStartupSettings(cwd, host);
  }
  if (platforms.includes("zcode")) {
    assertProjectTemplatePaths(cwd, collectZCodeTemplates());
    const config = path.join(cwd, ".zcode/config.json");
    const issue = fs.existsSync(config) ? readZCodeConfigIssue(config) : null;
    if (issue) throw new ManagedAssetConflict(".zcode/config.json", issue);
  }
  if (platforms.includes("trae")) {
    assertProjectTemplatePaths(cwd, collectTraeTemplates());
    const config = path.join(cwd, ".trae/hooks.json");
    const issue = fs.existsSync(config) ? readTraeHooksIssue(config) : null;
    if (issue) throw new ManagedAssetConflict(".trae/hooks.json", issue);
  }
  if (platforms.includes("kiro")) {
    assertProjectTemplatePaths(cwd, collectKiroTemplates());
    const config = path.join(cwd, ".kiro/hooks/mini-trellis.json");
    const issue = fs.existsSync(config) ? readKiroHooksIssue(config) : null;
    if (issue)
      throw new ManagedAssetConflict(".kiro/hooks/mini-trellis.json", issue);
  }
  if (platforms.includes("omp")) {
    assertProjectTemplatePaths(cwd, collectOmpTemplates());
  }
  if (platforms.includes("minimax")) {
    checkMiniMaxProject(cwd);
  }
  if (platforms.includes("antigravity")) {
    assertProjectTemplatePaths(cwd, collectAntigravityTemplates());
  }
  if (platforms.includes("droid")) {
    resolved.droidHooksPath = resolveDroidHooksPath(cwd);
    assertProjectTemplatePaths(cwd, collectDroidTemplates(resolved));
  }
  return resolved;
}

export function getInitToolChoices(): {
  key: CliFlag;
  name: string;
  defaultChecked: boolean;
  platformId: AITool;
}[] {
  return PLATFORM_IDS.map((id) => ({
    key: AI_TOOLS[id].cliFlag,
    name: AI_TOOLS[id].name,
    defaultChecked: AI_TOOLS[id].defaultChecked,
    platformId: id,
  }));
}

export function resolveCliFlag(flag: string): AITool | undefined {
  return PLATFORM_IDS.find((id) => AI_TOOLS[id].cliFlag === flag);
}
