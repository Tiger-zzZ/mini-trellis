import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import chalk from "chalk";
import { AI_TOOLS, type AITool, type CliFlag } from "../types/ai-tools.js";
import {
  collectPlatformTemplates,
  getConfiguredPlatforms,
  resolvePlatformOptions,
} from "../configurators/index.js";
import {
  renderTemplateMap,
  settingsMerger,
  type PlatformConfigureOptions,
} from "../configurators/shared.js";
import {
  openCodeSwitchFiles,
  cleanupOpenCodeEntryDirectory,
} from "../utils/opencode-version.js";
import {
  assertSafeManagedPath,
  ManagedAssetConflict,
} from "../utils/managed-path-safety.js";
import { needsTrellisMigration, RETIRED_SCRIPT_MODULES } from "./migrate.js";
import { resolveSupportedPython } from "./init.js";
import {
  homedirBypassEnabled,
  homedirGuardMessage,
  isCwdHomedir,
} from "../utils/cwd-guard.js";
import { projectScriptTemplates } from "../configurators/workflow.js";
import { PATHS } from "../constants/paths.js";
import { agentsMdContent } from "../templates/markdown/index.js";
import {
  mergeJsonFile,
  mergeManagedBlock,
  mergeManagedBlockFile,
} from "../utils/managed-merge.js";
import {
  TRELLIS_BLOCK_END,
  TRELLIS_BLOCK_START,
} from "../utils/managed-paths.js";
import {
  hashContent,
  hashFile,
  readManifest,
  updateManifestForTemplates,
  MANIFEST_PATH,
  type MiniTrellisManifest,
} from "../utils/managed-manifest.js";
import { writeFileAtomic } from "../utils/atomic-write.js";
import { readCursorHooksConfigIssue } from "../utils/cursor-hooks-config.js";
import {
  MINIMAX_HOOKS_PATH,
  mergeMiniMaxHooks,
  writeMiniMaxHooks,
} from "../utils/minimax-hooks.js";
import {
  ANTIGRAVITY_HOOKS_PATH,
  mergeAntigravityHooks,
  writeAntigravityHooks,
} from "../utils/antigravity-hooks.js";
import { readZCodeConfigIssue } from "../utils/zcode-config.js";
import {
  DROID_CONFIG_PATHS,
  isDroidConfigPath,
  mergeDroidHooks,
  writeDroidHooks,
} from "../utils/droid-hooks.js";

export type RefreshAction =
  | "add"
  | "update"
  | "merge"
  | "remove"
  | "unchanged"
  | "conflict";

export interface RefreshItem {
  path: string;
  action: RefreshAction;
  detail: string;
  canOverwrite?: boolean;
}

export interface RefreshOptions extends Partial<Record<CliFlag, boolean>> {
  cwd?: string;
  dryRun?: boolean;
  json?: boolean;
  opencodeVersion?: string;
}

export interface RefreshReport {
  ok: boolean;
  platforms: AITool[];
  items: RefreshItem[];
  opencodeVersion?: "1" | "2";
}

const JSON_PATHS = new Set([
  ".claude/settings.json",
  ".codex/hooks.json",
  ".cursor/hooks.json",
  MINIMAX_HOOKS_PATH,
  ".trae/hooks.json",
  ".pi/settings.json",
  ".codebuddy/settings.json",
  ".zcode/config.json",
  ".opencode/package.json",
  ANTIGRAVITY_HOOKS_PATH,
  ...DROID_CONFIG_PATHS,
]);

// These obsolete helpers already have a removal step in the refresh plan.
const RETIRED_PATHS = RETIRED_SCRIPT_MODULES.map(
  (name) => `${PATHS.SCRIPTS}/common/${name}`,
);

function executableFor(relative: string): boolean {
  return relative.endsWith(".py") || relative.endsWith(".sh");
}

function renderedJsonMerge(
  relative: string,
  filePath: string,
  content: string,
  manifest: MiniTrellisManifest,
): "merge" | "unchanged" | "conflict" {
  if (!fs.existsSync(filePath)) return "merge";
  try {
    const current = fs.readFileSync(filePath, "utf8");
    if (relative === MINIMAX_HOOKS_PATH)
      return mergeMiniMaxHooks(current, content) === current
        ? "unchanged"
        : "merge";
    if (relative === ANTIGRAVITY_HOOKS_PATH)
      return mergeAntigravityHooks(current, content, manifest) === current
        ? "unchanged"
        : "merge";
    if (isDroidConfigPath(relative))
      return mergeDroidHooks(current, relative, content) === current
        ? "unchanged"
        : "merge";
    const existing = JSON.parse(current) as unknown;
    const desired = JSON.parse(content) as unknown;
    const merge = settingsMerger(relative);
    const merged = `${JSON.stringify(merge(existing, desired), null, 2)}\n`;
    return merged === current ? "unchanged" : "merge";
  } catch {
    return "conflict";
  }
}

function addPlatformTemplates(
  target: Map<string, string>,
  platforms: AITool[],
  options: PlatformConfigureOptions,
): void {
  for (const platform of platforms) {
    const templates = collectPlatformTemplates(platform, options);
    if (!templates) continue;
    for (const [relative, content] of renderTemplateMap(templates)) {
      target.set(relative, content);
    }
  }
}

export function resolveRefreshPlatforms(
  cwd: string,
  options: Partial<Record<CliFlag, boolean>>,
): AITool[] {
  const selected = (Object.keys(AI_TOOLS) as AITool[]).filter(
    (platform) => options[AI_TOOLS[platform].cliFlag],
  );
  return selected.length > 0 ? selected : [...getConfiguredPlatforms(cwd)];
}

export function buildRefreshPlan(
  cwd: string,
  platforms: AITool[],
  options: { opencodeVersion?: unknown } = {},
): RefreshReport {
  let context: PlatformConfigureOptions;
  try {
    if (isCwdHomedir(cwd) && !homedirBypassEnabled())
      throw new ManagedAssetConflict(
        PATHS.WORKFLOW,
        homedirGuardMessage("refresh"),
      );
    if (needsTrellisMigration(cwd, RETIRED_PATHS))
      throw new ManagedAssetConflict(
        PATHS.WORKFLOW,
        "Trellis workflow detected. Review mini-trellis migrate --dry-run before refreshing.",
      );
    context = resolvePlatformOptions(cwd, platforms, options);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      platforms,
      items: [
        {
          path:
            error instanceof ManagedAssetConflict
              ? error.relativePath
              : ".opencode",
          action: "conflict",
          detail,
        },
      ],
    };
  }
  const templates = projectScriptTemplates(cwd, platforms.includes("opencode"));
  addPlatformTemplates(templates, platforms, context);
  const root = fs.realpathSync(cwd);
  for (const relative of [
    ...templates.keys(),
    "AGENTS.md",
    MANIFEST_PATH,
    ...RETIRED_PATHS,
  ]) {
    try {
      assertSafeManagedPath(root, relative, { followLeaf: true });
    } catch (error) {
      return {
        ok: false,
        platforms,
        items: [
          {
            path: relative,
            action: "conflict",
            detail: error instanceof Error ? error.message : String(error),
          },
        ],
      };
    }
  }
  const manifest = readManifest(cwd);
  const items: RefreshItem[] = [];

  for (const [relative, content] of templates) {
    const filePath = path.join(cwd, ...relative.split("/"));
    if (!fs.existsSync(filePath)) {
      items.push({
        path: relative,
        action: "add",
        detail: "missing managed asset",
      });
      continue;
    }
    if (JSON_PATHS.has(relative)) {
      if (relative === ".cursor/hooks.json") {
        const issue = readCursorHooksConfigIssue(filePath);
        if (issue) {
          items.push({ path: relative, action: "conflict", detail: issue });
          continue;
        }
      }
      if (relative === ".zcode/config.json") {
        const issue = readZCodeConfigIssue(filePath);
        if (issue) {
          items.push({ path: relative, action: "conflict", detail: issue });
          continue;
        }
      }
      const action = renderedJsonMerge(relative, filePath, content, manifest);
      items.push({
        path: relative,
        action,
        detail:
          action === "conflict"
            ? "existing file is not valid JSON"
            : "merge mini-trellis entries",
      });
      continue;
    }
    const actual = hashFile(filePath);
    if (actual === hashContent(content)) {
      items.push({
        path: relative,
        action: "unchanged",
        detail: "already current",
      });
    } else if (actual && manifest.files[relative] === actual) {
      items.push({
        path: relative,
        action: "update",
        detail: "managed file changed in the new template",
      });
    } else {
      items.push({
        path: relative,
        action: "conflict",
        detail:
          actual === null
            ? "could not read the existing file"
            : "content differs from the new template; overwrite confirmation required",
        canOverwrite: actual !== null,
      });
    }
  }

  if (context.opencodeVersion) {
    for (const relative of openCodeSwitchFiles(
      cwd,
      context.opencodeVersion,
      renderTemplateMap(
        collectPlatformTemplates("opencode", context) ?? new Map(),
      ),
    )) {
      items.push({
        path: relative,
        action: "remove",
        detail: `retire managed entry when switching to OpenCode V${context.opencodeVersion}`,
      });
    }
  }

  for (const relative of RETIRED_PATHS) {
    const filePath = path.join(cwd, relative);
    if (!fs.existsSync(filePath)) continue;
    const recorded = manifest.files[relative];
    if (recorded && hashFile(filePath) === recorded) {
      items.push({
        path: relative,
        action: "remove",
        detail: "unchanged managed task-engine module",
      });
    } else {
      items.push({
        path: relative,
        action: "conflict",
        detail:
          "cannot verify this retired module as unchanged and managed. Move it outside .trellis/scripts before retrying refresh",
      });
    }
  }

  const agentsPath = path.join(cwd, "AGENTS.md");
  const existingAgents = fs.existsSync(agentsPath)
    ? fs.readFileSync(agentsPath, "utf8")
    : "";
  const mergedAgents = mergeManagedBlock(
    existingAgents,
    agentsMdContent,
    TRELLIS_BLOCK_START,
    TRELLIS_BLOCK_END,
  );
  items.push({
    path: "AGENTS.md",
    action: mergedAgents === existingAgents ? "unchanged" : "merge",
    detail: "update only the mini-trellis managed block",
  });

  return {
    ok: items.every((item) => item.action !== "conflict"),
    platforms,
    items,
    ...(context.opencodeVersion
      ? { opencodeVersion: context.opencodeVersion }
      : {}),
  };
}

function applyRefresh(cwd: string, report: RefreshReport): void {
  const templates = projectScriptTemplates(
    cwd,
    report.platforms.includes("opencode"),
  );
  addPlatformTemplates(templates, report.platforms, {
    opencodeVersion: report.opencodeVersion,
    droidHooksPath: report.items
      .map((item) => item.path)
      .find(isDroidConfigPath),
  });
  for (const item of report.items) {
    const filePath = path.join(cwd, ...item.path.split("/"));
    const content = templates.get(item.path);
    if (item.path === "AGENTS.md") {
      mergeManagedBlockFile(
        filePath,
        agentsMdContent,
        TRELLIS_BLOCK_START,
        TRELLIS_BLOCK_END,
      );
      continue;
    }
    if (item.action === "remove") {
      fs.rmSync(filePath, { force: true });
      cleanupOpenCodeEntryDirectory(cwd, item.path);
      continue;
    }
    if (!content || item.action === "unchanged" || item.action === "conflict")
      continue;
    if (item.path === MINIMAX_HOOKS_PATH) {
      writeMiniMaxHooks(filePath, content);
      continue;
    }
    if (item.path === ANTIGRAVITY_HOOKS_PATH) {
      writeAntigravityHooks(filePath, content);
      continue;
    }
    if (isDroidConfigPath(item.path)) {
      writeDroidHooks(cwd, item.path, content);
      continue;
    }
    if (JSON_PATHS.has(item.path)) {
      mergeJsonFile(filePath, content, settingsMerger(item.path));
      continue;
    }
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileAtomic(filePath, content);
    if (executableFor(item.path)) fs.chmodSync(filePath, 0o755);
  }
  updateManifestForTemplates(
    cwd,
    templates,
    report.items
      .filter((item) => item.action === "remove")
      .map((item) => item.path),
  );
}

function finishRefresh(
  cwd: string,
  report: RefreshReport,
  options: RefreshOptions,
): RefreshReport {
  if (!options.dryRun && report.ok) applyRefresh(cwd, report);

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(chalk.bold("mini-trellis refresh\n"));
    if (report.platforms.length === 0)
      console.log(chalk.yellow("No configured platforms found."));
    let unchanged = 0;
    for (const item of report.items) {
      if (item.action === "unchanged") {
        unchanged++;
        continue;
      }
      const symbol =
        item.action === "conflict"
          ? chalk.yellow("!")
          : item.action === "remove"
            ? chalk.yellow("-")
            : chalk.green(item.action === "add" ? "+" : "~");
      console.log(`${symbol} ${item.path} — ${item.detail}`);
    }
    if (unchanged)
      console.log(
        chalk.gray(`${unchanged} unchanged. Use --json for all paths.`),
      );
    console.log();
    if (options.dryRun) console.log(chalk.gray("Dry run: no files changed."));
    else if (report.ok) console.log(chalk.green("Refresh complete."));
    else console.log(chalk.yellow("Refresh not applied; no files changed."));
  }
  return report;
}

/** Non-interactive refresh, also used by integrations and previews. */
export function runRefresh(options: RefreshOptions = {}): RefreshReport {
  const cwd = options.cwd ?? process.cwd();
  const report = buildRefreshPlan(
    cwd,
    resolveRefreshPlatforms(cwd, options),
    options,
  );
  return finishRefresh(cwd, report, options);
}

function confirmOverwrite(): Promise<boolean> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.once("close", () => resolve(false));
    rl.once("SIGINT", () => rl.close());
    rl.question(
      "Overwrite these files with the new templates? [y/N] ",
      (answer) => {
        resolve(/^y$/i.test(answer.trim()));
        rl.close();
      },
    );
  });
}

/** One confirmation for content conflicts, shared by manual and upgrade refresh. */
export async function refresh(
  options: RefreshOptions = {},
): Promise<RefreshReport> {
  const cwd = options.cwd ?? process.cwd();
  // Upgrades launch refresh in a fresh process, without init's Python choice.
  const platforms = resolveRefreshPlatforms(cwd, options);
  try {
    if (
      !platforms.length &&
      !fs.existsSync(path.join(cwd, PATHS.WORKFLOW)) &&
      !isCwdHomedir(cwd)
    )
      throw new Error(
        "No project installation found. Run mini-trellis init first.",
      );
    resolveSupportedPython();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return finishRefresh(
      cwd,
      {
        ok: false,
        platforms,
        items: [{ path: PATHS.SCRIPTS, action: "conflict", detail }],
      },
      options,
    );
  }
  const report = buildRefreshPlan(cwd, platforms, options);
  const conflicts = report.items.filter((item) => item.action === "conflict");
  if (
    !options.dryRun &&
    !options.json &&
    conflicts.length > 0 &&
    conflicts.every((item) => item.canOverwrite) &&
    process.stdin.isTTY &&
    process.stdout.isTTY
  ) {
    console.log("The following files will be replaced with the new templates:");
    for (const item of conflicts) console.log(`  ${item.path}`);
    if (await confirmOverwrite()) {
      for (const item of conflicts) {
        item.action = "update";
        item.detail = "replace with the new template (confirmed)";
      }
      report.ok = true;
    }
  }
  return finishRefresh(cwd, report, options);
}
