/**
 * Switch a project that was set up by Trellis over to mini-trellis.
 *
 * Trellis and mini-trellis share the `.trellis/` data directory, so installing
 * mini-trellis on top of a Trellis project leaves both instruction surfaces
 * discoverable: Trellis's skills, commands, and agents sit next to
 * mini-trellis's, and OpenCode keeps loading `.opencode/plugins/inject-*.js`
 * from the directory scan. This command overwrites the host surfaces with
 * mini-trellis's versions, deletes the Trellis-only instruction files,
 * replaces the Trellis block in AGENTS.md, and drops `.trellis/.version` so
 * the Trellis CLI stops offering to "update" the project back to the
 * four-phase workflow. It then converges `.trellis/tasks/` into the memory
 * layer — see migrate-tasks.ts — because with `task.py` gone nothing reads
 * that tree any more.
 *
 * Memory data is never touched: `.trellis/spec/`, `research/`, and
 * `workspace/` survive as-is. `.trellis/scripts/` IS overwritten, because the
 * SessionStart hook and `add_session.py` are read from there.
 */

import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";
import inquirer from "inquirer";

import { DIR_NAMES, FILE_NAMES, PATHS } from "../constants/paths.js";
import { copyTrellisDir } from "../templates/extract.js";
import { ensureTrellisGitignore } from "../configurators/workflow.js";
import { configYamlTemplate } from "../templates/trellis/index.js";
import {
  agentsMdContent,
  guidesIndexContent,
  miniMemoryGuideContent,
  researchReadmeContent,
} from "../templates/markdown/index.js";
import { ensureDir, setWriteMode, writeFile } from "../utils/file-writer.js";
import {
  isCwdHomedir,
  homedirGuardMessage,
  homedirBypassEnabled,
} from "../utils/cwd-guard.js";
import {
  configurePlatform,
  getConfiguredPlatforms,
  collectPlatformTemplates,
  resolvePlatformOptions,
} from "../configurators/index.js";
import {
  scrubCodexConfigToml,
  scrubHooksJson,
  scrubLegacyTrellisPiSettings,
  scrubManagedMarkdownBlock,
  type ScrubResult,
  commandMatchesDeletedPath,
} from "../utils/uninstall-scrubbers.js";
import {
  TRELLIS_BLOCK_END,
  TRELLIS_BLOCK_START,
} from "../utils/managed-paths.js";
import { AI_TOOLS, type AITool } from "../types/ai-tools.js";
import {
  hashContent,
  MANIFEST_PATH,
  updateManifestForTemplates,
} from "../utils/managed-manifest.js";
import { collectTrellisScriptTemplates } from "../templates/extract.js";
import { renderTemplateMap } from "../configurators/shared.js";
import { parseOpenCodeVersion } from "../utils/opencode-version.js";
import {
  assertSafeManagedPath,
  lstatIfPresent,
  ManagedAssetConflict,
} from "../utils/managed-path-safety.js";
import {
  CURSOR_LEGACY_INJECTORS,
  CURSOR_SESSION_START,
  cursorHooksNeedMigration,
  readCursorHooksConfigIssue,
} from "../utils/cursor-hooks-config.js";
import {
  DROID_LEGACY_INJECTORS,
  hasLegacyDroidHooks,
  migrateDroidHooks,
} from "../utils/droid-hooks.js";
import {
  scrubZCodeConfig,
  zcodeHookReferencesPaths,
} from "../utils/zcode-config.js";
import {
  RESEARCH_REL,
  buildTasksConvergePlan,
  convergeTasks,
  renderTasksConvergePlan,
  type TasksConvergePlan,
  type TasksDisposition,
} from "./migrate-tasks.js";

export interface MigrateOptions {
  yes?: boolean;
  dryRun?: boolean;
  opencodeVersion?: string;
}

export interface MigratePlan {
  /** Trellis-only paths to delete, relative to the project root. */
  deletions: string[];
  /** Host surfaces mini-trellis will rewrite in place. */
  reconfigure: AITool[];
  /** Framework files mini-trellis rewrites (scripts + config.yaml). */
  rewrites: string[];
  /** `.trellis/.version` exists and will be removed. */
  dropsVersion: boolean;
  /** Replace or add the project instruction block. */
  rewritesAgents: boolean;
}

/**
 * Trellis entry names that mini-trellis does not ship. Each rule is scoped to
 * one directory so a stray user file elsewhere can never match. Note that
 * `.opencode/lib/trellis-context.js` is deliberately NOT listed: mini-trellis
 * ships and imports that module, despite the Trellis name.
 */
const SCAN_RULES: { dir: string; match: (name: string) => boolean }[] = [
  { dir: ".kiro/skills", match: (n) => n.startsWith("trellis-") },
  {
    dir: ".kiro/agents",
    match: (n) => /^trellis(?:-implement|-check|-research)?\.json$/.test(n),
  },
  {
    dir: ".kiro/hooks",
    match: (n) =>
      [
        "trellis-workflow-state.kiro.hook",
        "inject-workflow-state.py",
        "inject-subagent-context.py",
      ].includes(n),
  },
  { dir: ".claude/agents", match: (n) => /^trellis-.*\.md$/.test(n) },
  { dir: ".claude/commands", match: (n) => n === "trellis" },
  { dir: ".claude/skills", match: (n) => n.startsWith("trellis-") },
  {
    dir: ".claude/hooks",
    match: (n) => /^(?:inject-.*|statusline)\.py$/.test(n),
  },
  { dir: ".codex/agents", match: (n) => /^trellis-.*\.toml$/.test(n) },
  { dir: ".codex/hooks", match: (n) => /^inject-.*\.py$/.test(n) },
  { dir: ".codebuddy/agents", match: (n) => /^trellis-.*\.md$/.test(n) },
  { dir: ".codebuddy/commands", match: (n) => n === "trellis" },
  { dir: ".codebuddy/skills", match: (n) => n.startsWith("trellis-") },
  { dir: ".zcode/agents", match: (n) => /^trellis-.*\.md$/.test(n) },
  { dir: ".zcode/commands", match: (n) => n === "trellis" },
  { dir: ".zcode/skills", match: (n) => n.startsWith("trellis-") },
  {
    dir: ".zcode/hooks",
    match: (n) =>
      /^(?:inject-(?:workflow-state|subagent-context|shell-session-context)|statusline)\.py$/.test(
        n,
      ),
  },
  {
    dir: ".codebuddy/hooks",
    match: (n) => /^(?:inject-.*|statusline)\.py$/.test(n),
  },
  { dir: ".opencode/agents", match: (n) => /^trellis-.*\.md$/.test(n) },
  { dir: ".opencode/commands", match: (n) => n === "trellis" },
  { dir: ".opencode/skills", match: (n) => n.startsWith("trellis-") },
  { dir: ".opencode/plugins", match: (n) => /^inject-.*\.js$/.test(n) },
  { dir: ".pi/agents", match: (n) => /^trellis-.*\.md$/.test(n) },
  { dir: ".pi/prompts", match: (n) => /^trellis-.*\.md$/.test(n) },
  { dir: ".pi/skills", match: (n) => n.startsWith("trellis-") },
  { dir: ".pi/extensions", match: (n) => n === "trellis" },
  { dir: ".agents/skills", match: (n) => n.startsWith("trellis-") },
  {
    dir: ".factory/droids",
    match: (n) => /^trellis-(check|implement|research)\.md$/.test(n),
  },
  {
    dir: ".factory/commands/trellis",
    match: (n) =>
      /^(before-dev|brainstorm|break-loop|check|check-cross-layer|continue|create-command|finish-work|integrate-skill|onboard|record-session|start|update-spec)\.md$/.test(
        n,
      ),
  },
  {
    dir: ".factory/skills",
    match: (n) =>
      /^trellis-(before-dev|brainstorm|break-loop|channel|check|meta|session-insight|spec-bootstrap|update-spec)$/.test(
        n,
      ),
  },
];

/** Task-engine modules no live hook or command imports. */
export const RETIRED_SCRIPT_MODULES = [
  "task_store.py",
  "task_context.py",
  "task_utils.py",
  "task_queue.py",
  "cli_adapter.py",
];

const LEGACY_TEMPLATE_HASHES = `${DIR_NAMES.WORKFLOW}/.template-hashes.json`;
const CURSOR_HOOKS_CONFIG = ".cursor/hooks.json";
/** Trellis-only files at fixed paths that no scan rule covers. */
const FIXED_DELETIONS = [
  PATHS.WORKFLOW_GUIDE_FILE,
  `${PATHS.SCRIPTS}/task.py`,
  LEGACY_TEMPLATE_HASHES,
  ...DROID_LEGACY_INJECTORS,
  ...RETIRED_SCRIPT_MODULES.map((name) => `${PATHS.SCRIPTS}/common/${name}`),
  // Cursor uses flat commands and dedicated skills. Match only names that
  // Trellis shipped so user entries with the same prefix are kept.
  ".cursor/agents/trellis-check.md",
  ".cursor/agents/trellis-implement.md",
  ".cursor/agents/trellis-research.md",
  ".cursor/commands/trellis-continue.md",
  ".cursor/commands/trellis-finish-work.md",
  ".cursor/commands/trellis-start.md",
  ".cursor/skills/trellis-before-dev",
  ".cursor/skills/trellis-brainstorm",
  ".cursor/skills/trellis-break-loop",
  ".cursor/skills/trellis-channel",
  ".cursor/skills/trellis-check",
  ".cursor/skills/trellis-meta",
  ".cursor/skills/trellis-session-insight",
  ".cursor/skills/trellis-spec-bootstrap",
  ".cursor/skills/trellis-update-spec",
  ...CURSOR_LEGACY_INJECTORS,
];

/** Framework files migrate rewrites in place, shown as modifications. */
const TRELLIS_CONFIG = `${DIR_NAMES.WORKFLOW}/config.yaml`;

/** Residue that survives the migration on purpose; printed after the run. */
const PRESERVED = [`${PATHS.SPEC}/`, `${RESEARCH_REL}/`, `${PATHS.WORKSPACE}/`];

const LEGACY_ASSET_PATHS = {
  antigravity:
    /^\.agent\/(?:workflows\/(?:start|finish-work)\.md|skills\/trellis-[a-z0-9-]+\/SKILL\.md)$/,
  trae: /^\.trae\/(?:commands\/trellis-[a-z0-9-]+\.md|skills\/trellis-[a-z0-9-]+\/.+|agents\/trellis-(?:implement|check|research)\.md|hooks\/inject-(?:workflow-state|shell-session-context)\.py)$/,
};

/** Names alone do not establish ownership. Remove only unchanged, recorded files. */
function legacyTrellisAssets(
  cwd: string,
  platform: keyof typeof LEGACY_ASSET_PATHS,
): { path: string; matches: boolean }[] {
  try {
    const root = fs.realpathSync(cwd);
    const manifest = assertSafeManagedPath(root, LEGACY_TEMPLATE_HASHES, {
      followLeaf: true,
    });
    const value = JSON.parse(fs.readFileSync(manifest, "utf8")) as {
      __version?: unknown;
      hashes?: Record<string, unknown>;
    } | null;
    if (
      value?.__version !== 2 ||
      !value.hashes ||
      typeof value.hashes !== "object"
    )
      return [];
    const assets: { path: string; matches: boolean }[] = [];
    for (const [relative, hash] of Object.entries(value.hashes)) {
      if (
        !LEGACY_ASSET_PATHS[platform].test(relative) ||
        typeof hash !== "string" ||
        !/^[a-f0-9]{64}$/.test(hash)
      )
        continue;
      try {
        const abs = assertSafeManagedPath(root, relative, { followLeaf: true });
        if (!fs.lstatSync(abs).isFile()) continue;
        const text = fs.readFileSync(abs, "utf8");
        assets.push({
          path: relative,
          matches: hashContent(text.replaceAll("\r\n", "\n")) === hash,
        });
      } catch {
        // Missing or linked-out files are outside the migration plan.
      }
    }
    return assets;
  } catch {
    return [];
  }
}

export function collectTrellisResidue(cwd: string): string[] {
  const found = (["antigravity", "trae"] as const)
    .flatMap((platform) => legacyTrellisAssets(cwd, platform))
    .filter((asset) => asset.matches)
    .map((asset) => asset.path);

  for (const rule of SCAN_RULES) {
    const abs = path.join(cwd, rule.dir);
    let entries: string[];
    try {
      entries = fs.readdirSync(abs);
    } catch {
      continue;
    }
    for (const entry of entries.sort()) {
      if (rule.match(entry)) found.push(`${rule.dir}/${entry}`);
    }
  }

  for (const rel of FIXED_DELETIONS) {
    if (fs.existsSync(path.join(cwd, rel))) found.push(rel);
  }

  return found.sort();
}

/** Hosts whose config dir carries Trellis residue mini-trellis should overwrite. */
function platformsToReconfigure(cwd: string, deletions: string[]): AITool[] {
  const ids = new Set<AITool>();
  for (const rel of deletions) {
    for (const id of Object.keys(AI_TOOLS) as AITool[]) {
      const configDir = AI_TOOLS[id].configDir;
      if (rel.startsWith(`${configDir}/`)) ids.add(id);
    }
    // `.agents/skills/` is the shared skill dir Codex reads.
    if (rel.startsWith(".agents/")) ids.add("codex");
  }
  return [...ids].sort();
}

const CLAUDE_LEGACY_HOOKS = [
  ".claude/hooks/session-start.py",
  ".claude/hooks/inject-workflow-state.py",
  ".claude/hooks/inject-subagent-context.py",
  ".claude/hooks/inject-shell-session-context.py",
  ".claude/hooks/statusline.py",
];

const CODEX_LEGACY_HOOKS = [
  ".codex/hooks/session-start.py",
  ".codex/hooks/inject-workflow-state.py",
  ".codex/hooks/inject-subagent-context.py",
  ".codex/hooks/inject-shell-session-context.py",
];

const CODEBUDDY_LEGACY_HOOKS = CLAUDE_LEGACY_HOOKS.map((relative) =>
  relative.replace(".claude/", ".codebuddy/"),
);
const TRAE_LEGACY_HOOKS = [
  ".trae/hooks/session-start.py",
  ".trae/hooks/inject-workflow-state.py",
  ".trae/hooks/inject-shell-session-context.py",
];
const ZCODE_LEGACY_HOOKS = CLAUDE_LEGACY_HOOKS.map((relative) =>
  relative.replace(".claude/", ".zcode/"),
);

function readText(abs: string): string | null {
  try {
    return fs.readFileSync(abs, "utf-8");
  } catch {
    return null;
  }
}

/**
 * Hosts whose config still names Trellis hooks or the upstream Pi extension.
 * The script files may already be gone; `mergeJsonFile` will not remove the
 * stale command entries on its own.
 */
export function legacyHostPlatforms(cwd: string): AITool[] {
  const ids = new Set<AITool>();
  for (const platform of ["antigravity", "trae"] as const) {
    if (legacyTrellisAssets(cwd, platform).length > 0) ids.add(platform);
  }
  const cursor = readText(path.join(cwd, CURSOR_HOOKS_CONFIG));
  if (cursor && cursorHooksNeedMigration(cursor)) ids.add("cursor");
  const zcode = readText(path.join(cwd, ".zcode/config.json"));
  if (zcode) {
    try {
      const value = JSON.parse(zcode) as {
        hooks?: { events?: Record<string, { hooks?: unknown[] }[]> };
      };
      if (
        Object.values(value?.hooks?.events ?? {}).some(
          (groups) =>
            Array.isArray(groups) &&
            groups.some(
              (group) =>
                Array.isArray(group?.hooks) &&
                group.hooks.some((hook) =>
                  zcodeHookReferencesPaths(hook, ZCODE_LEGACY_HOOKS.slice(1)),
                ),
            ),
        )
      )
        ids.add("zcode");
    } catch {
      /* Invalid config is diagnosed before installation. */
    }
  }
  const claude = readText(path.join(cwd, ".claude/settings.json"));
  if (claude && /inject-|hooks\/statusline\.py/.test(claude)) {
    ids.add("claude-code");
  }
  const codexHooks = readText(path.join(cwd, ".codex/hooks.json"));
  if (codexHooks && /inject-/.test(codexHooks)) ids.add("codex");
  for (const [platform, config, legacyHooks] of [
    ["codebuddy", ".codebuddy/settings.json", CODEBUDDY_LEGACY_HOOKS],
    ["trae", ".trae/hooks.json", TRAE_LEGACY_HOOKS],
  ] as const) {
    const content = readText(path.join(cwd, config));
    if (!content) continue;
    try {
      const value = JSON.parse(content) as {
        hooks?: Record<string, { hooks?: { command?: unknown }[] }[]>;
      };
      if (
        Object.values(value?.hooks ?? {}).some(
          (groups) =>
            Array.isArray(groups) &&
            groups.some(
              (group) =>
                Array.isArray(group?.hooks) &&
                group.hooks.some(
                  (hook) =>
                    typeof hook?.command === "string" &&
                    commandMatchesDeletedPath(
                      hook.command,
                      legacyHooks.slice(1),
                    ),
                ),
            ),
        )
      )
        ids.add(platform);
    } catch {
      /* Invalid config is diagnosed before installation. */
    }
  }
  if (hasLegacyDroidHooks(cwd)) ids.add("droid");
  const pi = readText(path.join(cwd, ".pi/settings.json"));
  if (
    pi &&
    (/extensions\/trellis\/index\.ts/.test(pi) || /pi-subagents/.test(pi))
  ) {
    ids.add("pi");
  }
  const toml = readText(path.join(cwd, ".codex/config.toml"));
  if (toml && /for Trellis workflows/.test(toml)) ids.add("codex");
  return [...ids].sort();
}

function hasLegacyManagedBlock(cwd: string): boolean {
  const agents = readText(path.join(cwd, FILE_NAMES.AGENTS)) ?? "";
  const start = agents.indexOf(TRELLIS_BLOCK_START);
  if (start < 0) return false;
  const end = agents.indexOf(TRELLIS_BLOCK_END, start);
  const block = agents.slice(start, end < 0 ? undefined : end);
  // Both products use these markers. Only mini-trellis's own block is safe
  // for incremental init (for example, adding Codex after Claude Code).
  return (
    end < 0 ||
    !/^# mini-trellis\r?$/m.test(block) ||
    !block.includes("Managed by mini-trellis.")
  );
}

export function needsTrellisMigration(cwd: string): boolean {
  return (
    collectTrellisResidue(cwd).length > 0 ||
    legacyHostPlatforms(cwd).length > 0 ||
    hasLegacyManagedBlock(cwd)
  );
}

export function buildMigratePlan(cwd: string): MigratePlan {
  const deletions = collectTrellisResidue(cwd);
  const reconfigure = new Set<AITool>([
    ...platformsToReconfigure(cwd, deletions),
    ...legacyHostPlatforms(cwd),
  ]);
  // A workflow or old instruction block can remain without inject-* files.
  // Replace installed SessionStart assets too, rather than keeping old hooks.
  if (
    deletions.length > 0 ||
    reconfigure.size > 0 ||
    hasLegacyManagedBlock(cwd)
  ) {
    for (const id of getConfiguredPlatforms(cwd)) reconfigure.add(id);
  }
  const rewrites = [`${PATHS.SCRIPTS}/`];
  // A project already managed by mini-trellis can rerun migrate to repair
  // leftover host registrations. Its current recording settings still apply.
  if (
    !fs.existsSync(path.join(cwd, MANIFEST_PATH)) ||
    !fs.existsSync(path.join(cwd, TRELLIS_CONFIG))
  ) {
    rewrites.unshift(TRELLIS_CONFIG);
  }
  return {
    deletions,
    reconfigure: [...reconfigure].sort(),
    rewrites,
    dropsVersion: fs.existsSync(path.join(cwd, DIR_NAMES.WORKFLOW, ".version")),
    rewritesAgents:
      agentsHasManagedBlock(cwd) || reconfigure.has("antigravity"),
  };
}

function rewriteScrubbed(
  abs: string,
  result: ScrubResult,
  before: string,
): void {
  if (result.content === before) return;
  fs.writeFileSync(abs, result.content);
}

/**
 * Drop Trellis hook commands before `configurePlatform` merges the
 * mini-trellis entries back in. Returns Codex user config that the template
 * overwrite would otherwise discard.
 */
function scrubLegacyHostConfig(
  cwd: string,
  platforms: readonly AITool[],
): string {
  if (platforms.includes("cursor")) {
    const abs = path.join(cwd, CURSOR_HOOKS_CONFIG);
    const before = readText(abs);
    if (before !== null) {
      rewriteScrubbed(
        abs,
        scrubHooksJson(
          before,
          [CURSOR_SESSION_START, ...CURSOR_LEGACY_INJECTORS],
          "flat",
        ),
        before,
      );
    }
  }
  if (platforms.includes("zcode")) {
    const abs = path.join(cwd, ".zcode/config.json");
    const before = readText(abs);
    if (before !== null)
      rewriteScrubbed(
        abs,
        scrubZCodeConfig(before, ZCODE_LEGACY_HOOKS),
        before,
      );
  }
  if (platforms.includes("claude-code")) {
    const rel = ".claude/settings.json";
    const abs = path.join(cwd, rel);
    const before = readText(abs);
    if (before !== null) {
      rewriteScrubbed(
        abs,
        scrubHooksJson(before, CLAUDE_LEGACY_HOOKS, "nested"),
        before,
      );
    }
  }
  if (platforms.includes("codebuddy")) {
    const abs = path.join(cwd, ".codebuddy/settings.json");
    const before = readText(abs);
    if (before !== null)
      rewriteScrubbed(
        abs,
        scrubHooksJson(before, CODEBUDDY_LEGACY_HOOKS, "nested"),
        before,
      );
  }

  if (platforms.includes("droid")) migrateDroidHooks(cwd);

  if (platforms.includes("trae")) {
    const abs = path.join(cwd, ".trae/hooks.json");
    const before = readText(abs);
    if (before !== null)
      rewriteScrubbed(
        abs,
        scrubHooksJson(before, TRAE_LEGACY_HOOKS, "nested"),
        before,
      );
  }

  let codexUserToml = "";
  if (platforms.includes("codex")) {
    const hooks = path.join(cwd, ".codex/hooks.json");
    const beforeHooks = readText(hooks);
    if (beforeHooks !== null) {
      rewriteScrubbed(
        hooks,
        scrubHooksJson(beforeHooks, CODEX_LEGACY_HOOKS, "nested"),
        beforeHooks,
      );
    }
    const toml = readText(path.join(cwd, ".codex/config.toml"));
    if (toml !== null) {
      const scrubbed = scrubCodexConfigToml(toml);
      codexUserToml = scrubbed.fullyEmpty ? "" : scrubbed.content.trim();
    }
  }

  if (platforms.includes("pi")) {
    const settings = path.join(cwd, ".pi/settings.json");
    const before = readText(settings);
    if (before !== null) {
      rewriteScrubbed(settings, scrubLegacyTrellisPiSettings(before), before);
    }
  }

  return codexUserToml;
}

function restoreCodexUserToml(cwd: string, userToml: string): void {
  const extra = userToml.trim();
  if (!extra) return;
  const abs = path.join(cwd, ".codex/config.toml");
  const current = readText(abs)?.trimEnd() ?? "";
  if (current.includes(extra)) return;
  fs.writeFileSync(abs, current ? `${current}\n\n${extra}\n` : `${extra}\n`);
}

function agentsHasManagedBlock(cwd: string): boolean {
  try {
    const content = fs.readFileSync(path.join(cwd, FILE_NAMES.AGENTS), "utf-8");
    return (
      content.includes(TRELLIS_BLOCK_START) &&
      content.includes(TRELLIS_BLOCK_END)
    );
  } catch {
    return false;
  }
}

/**
 * Swap the Trellis-managed block in AGENTS.md for mini-trellis's. Everything
 * outside the markers is the user's and is kept verbatim; the block moves to
 * the top, which is where both inits write it.
 */
function rewriteAgentsMd(cwd: string): void {
  const abs = path.join(cwd, FILE_NAMES.AGENTS);
  const scrubbed = scrubManagedMarkdownBlock(
    fs.existsSync(abs) ? fs.readFileSync(abs, "utf-8") : "",
    TRELLIS_BLOCK_START,
    TRELLIS_BLOCK_END,
  );
  const block = agentsMdContent.trimEnd();
  const rest = scrubbed.fullyEmpty ? "" : `\n${scrubbed.content.trimStart()}`;
  fs.writeFileSync(abs, `${block}\n${rest}`);
}

function renderPlan(
  cwd: string,
  plan: MigratePlan,
  converge: TasksConvergePlan,
): void {
  console.log(chalk.bold("\nmini-trellis migrate plan\n"));

  if (plan.deletions.length > 0 || plan.dropsVersion) {
    console.log(
      chalk.red.bold(
        `Will be deleted (${plan.deletions.length + (plan.dropsVersion ? 1 : 0)}):`,
      ),
    );
    for (const p of plan.deletions) {
      console.log(`  ${chalk.red("-")} ${p}`);
    }
    if (plan.dropsVersion) {
      console.log(
        `  ${chalk.red("-")} ${DIR_NAMES.WORKFLOW}/.version  ${chalk.gray(
          "(stops the Trellis CLI offering to update this project back)",
        )}`,
      );
    }
    console.log();
  }

  console.log(chalk.yellow.bold("Framework files to replace:"));
  for (const p of plan.rewrites) {
    console.log(
      `  ${chalk.yellow("~")} ${p}  ${chalk.gray(
        p.endsWith("/")
          ? "(replace bundled scripts; keep other files)"
          : "(replace this file; re-apply local edits after migrating)",
      )}`,
    );
  }
  if (!fs.existsSync(path.join(cwd, DIR_NAMES.WORKFLOW, ".gitignore"))) {
    console.log(
      `  ${chalk.green("+")} ${DIR_NAMES.WORKFLOW}/.gitignore  ${chalk.gray("(add missing local-state ignore rules)")}`,
    );
  }
  if (plan.reconfigure.length > 0 || plan.rewritesAgents) {
    console.log(chalk.yellow.bold("Host integrations to update:"));
  }
  for (const id of plan.reconfigure) {
    console.log(
      `  ${chalk.yellow("~")} ${AI_TOOLS[id].configDir}/  ${chalk.gray(
        `(replace Trellis assets for ${AI_TOOLS[id].name}; merge configuration, keeping unrelated user hooks and environment variables)`,
      )}`,
    );
  }
  if (plan.rewritesAgents) {
    console.log(
      `  ${chalk.yellow("~")} ${FILE_NAMES.AGENTS}  ${chalk.gray(
        "(replace the Trellis block; text outside it is kept)",
      )}`,
    );
  }

  console.log();
  console.log(chalk.green.bold("Will be kept untouched:"));
  for (const p of PRESERVED) {
    if (fs.existsSync(path.join(cwd, p.replace(/\/$/, "")))) {
      console.log(`  ${chalk.green("=")} ${p}`);
    }
  }
  if (
    plan.reconfigure.includes("antigravity") &&
    fs.existsSync(path.join(cwd, ".agent"))
  )
    console.log(chalk.gray("  = .agent/ entries outside the deletion list"));

  renderTasksConvergePlan(converge);
}

/** The tasks tree is the only thing left to act on in a re-run project. */
function promptContinue(converge: TasksConvergePlan): Promise<boolean> {
  const message =
    converge.tasks.length > 0
      ? "Delete this Trellis instruction surface and converge its tasks?"
      : "Delete this Trellis instruction surface?";
  return inquirer
    .prompt<{ proceed: boolean }>([
      {
        type: "confirm",
        name: "proceed",
        message,
        default: false,
      },
    ])
    .then((answer) => answer.proceed);
}

/**
 * Asked once per run, and only when there is something to decide. Deleting is
 * irreversible — the tasks tree is not necessarily under version control — so
 * archive is the default everywhere, `--yes` included.
 */
async function promptTasksDisposition(): Promise<TasksDisposition> {
  const { disposition } = await inquirer.prompt<{
    disposition: TasksDisposition;
  }>([
    {
      type: "list",
      name: "disposition",
      message:
        "What should happen to the Trellis workflow files leaving each topic?",
      default: "archive",
      choices: [
        {
          name: `Archive to ${RESEARCH_REL}/<topic>/legacy/   (reversible)`,
          value: "archive",
        },
        { name: "Delete permanently   (not reversible)", value: "delete" },
      ],
    },
  ]);
  return disposition;
}

/** Write the files a fresh mini-trellis project would have. */
async function installMemoryLayer(
  cwd: string,
  replaceConfig: boolean,
): Promise<void> {
  setWriteMode("force");
  await copyTrellisDir("scripts", path.join(cwd, PATHS.SCRIPTS), {
    executable: true,
  });
  if (replaceConfig) {
    await writeFile(path.join(cwd, TRELLIS_CONFIG), configYamlTemplate);
  }

  // Seeds are created only when absent, so an existing spec index or research
  // inbox keeps whatever the user wrote in it.
  setWriteMode("skip");
  ensureTrellisGitignore(cwd);
  const researchDir = path.join(cwd, DIR_NAMES.WORKFLOW, "research");
  ensureDir(researchDir);
  ensureDir(path.join(researchDir, "archive"));
  await writeFile(path.join(researchDir, "README.md"), researchReadmeContent);

  const guidesDir = path.join(cwd, PATHS.SPEC, "guides");
  ensureDir(guidesDir);
  await writeFile(path.join(guidesDir, "index.md"), guidesIndexContent);
  await writeFile(
    path.join(guidesDir, "mini-memory.md"),
    miniMemoryGuideContent,
  );
}

function executePlan(cwd: string, plan: MigratePlan): void {
  for (const rel of plan.deletions) {
    fs.rmSync(path.join(cwd, rel), { recursive: true, force: true });
  }
  if (plan.dropsVersion) {
    fs.rmSync(path.join(cwd, DIR_NAMES.WORKFLOW, ".version"), { force: true });
  }
}

export async function migrate(options: MigrateOptions = {}): Promise<void> {
  parseOpenCodeVersion(options.opencodeVersion);
  if (isCwdHomedir() && !homedirBypassEnabled()) {
    console.error(chalk.red(homedirGuardMessage("migrate")));
    process.exit(1);
  }

  const cwd = process.cwd();
  const workflow = lstatIfPresent(path.join(cwd, DIR_NAMES.WORKFLOW));
  if (workflow && !workflow.isDirectory()) {
    throw new ManagedAssetConflict(
      DIR_NAMES.WORKFLOW,
      "expected a project directory",
    );
  }
  const plan = buildMigratePlan(cwd);
  const converge = buildTasksConvergePlan(cwd);

  if (fs.existsSync(path.join(cwd, ".trae")))
    console.log(
      chalk.gray(
        "Keeping .trae/ files outside the deletion list: edited or missing matching Trellis template hashes. " +
          "Review retained workflow instructions before use.",
      ),
    );

  // A converged project has no Trellis residue left, so the tasks tree on its
  // own still means there is something to do. `.trellis/.version` alone is not
  // enough to distinguish an old mini-trellis install from Trellis.
  if (
    plan.deletions.length === 0 &&
    converge.tasks.length === 0 &&
    plan.reconfigure.length === 0 &&
    !hasLegacyManagedBlock(cwd)
  ) {
    console.log(
      chalk.gray("No Trellis installation detected — nothing to migrate."),
    );
    return;
  }

  // Renaming nothing is the only safe answer to a collision: merging a task
  // directory into a note the user already wrote would silently mix them.
  if (converge.conflicts.length > 0) {
    console.error(
      chalk.red(
        `Cannot converge: ${converge.conflicts.length} path conflict(s). ` +
          "Move or rename existing topic destinations or task-root legacy entries " +
          "first — migrate never merges:",
      ),
    );
    for (const dest of converge.conflicts)
      console.error(`  ${chalk.red("!")} ${dest}`);
    process.exit(1);
  }

  renderPlan(cwd, plan, converge);
  const context = resolvePlatformOptions(cwd, plan.reconfigure, options);
  const root = fs.realpathSync(cwd);
  const templates = collectTrellisScriptTemplates();
  for (const relative of [
    ...templates.keys(),
    TRELLIS_CONFIG,
    MANIFEST_PATH,
    `${RESEARCH_REL}/README.md`,
    `${PATHS.SPEC}/guides/index.md`,
    `${PATHS.SPEC}/guides/mini-memory.md`,
  ]) {
    assertSafeManagedPath(root, relative, { followLeaf: true });
  }
  if (plan.reconfigure.includes("cursor")) {
    const cursorTemplates = collectPlatformTemplates("cursor", context);
    for (const relative of cursorTemplates?.keys() ?? []) {
      assertSafeManagedPath(root, relative, { followLeaf: true });
    }
    const config = path.join(cwd, CURSOR_HOOKS_CONFIG);
    if (fs.existsSync(config)) {
      const issue = readCursorHooksConfigIssue(config);
      if (issue) throw new ManagedAssetConflict(CURSOR_HOOKS_CONFIG, issue);
    }
  }
  if (plan.reconfigure.includes("antigravity"))
    assertSafeManagedPath(root, FILE_NAMES.AGENTS, {
      followLeaf: true,
    });
  for (const relative of plan.deletions) {
    if (
      relative.startsWith(".codebuddy/") ||
      relative.startsWith(".trae/") ||
      relative.startsWith(".cursor/") ||
      relative.startsWith(".opencode/") ||
      relative.startsWith(".zcode/") ||
      relative.startsWith(".kiro/") ||
      relative.startsWith(".factory/")
    )
      assertSafeManagedPath(root, relative);
  }
  if (context.opencodeVersion)
    console.log(`OpenCode plugin protocol: V${context.opencodeVersion}`);
  console.log(
    chalk.red.bold(
      "\n⚠ Deletion is permanent: migrate makes no backup. " +
        "Commit or copy anything you may want back first.",
    ),
  );
  console.log();

  if (options.dryRun) {
    console.log(chalk.gray("Dry run — no files were modified."));
    console.log(
      chalk.gray("After reviewing this plan, run: mini-trellis migrate"),
    );
    return;
  }

  let disposition: TasksDisposition = "archive";
  if (!options.yes) {
    if (!process.stdin.isTTY) {
      console.error(
        chalk.red(
          "Refusing to prompt for confirmation in a non-interactive shell. " +
            "Pass --yes/-y to confirm or --dry-run to preview.",
        ),
      );
      process.exit(1);
    }
    const ok = await promptContinue(converge);
    if (!ok) {
      console.log(chalk.yellow("Migration cancelled. No files modified."));
      return;
    }
    if (converge.tasks.length > 0) disposition = await promptTasksDisposition();
  }

  // A workflow may have changed while the migration plan was awaiting confirmation.
  for (const [platform, prefix] of [
    ["antigravity", ".agent/"],
    ["trae", ".trae/"],
  ] as const) {
    const legacyDeletions = plan.deletions.filter((relative) =>
      relative.startsWith(prefix),
    );
    if (legacyDeletions.length === 0) continue;
    const matching = new Set(
      legacyTrellisAssets(cwd, platform)
        .filter((asset) => asset.matches)
        .map((asset) => asset.path),
    );
    if (legacyDeletions.some((relative) => !matching.has(relative)))
      throw new Error(
        `${AI_TOOLS[platform].name} files changed after planning; review migrate --dry-run again`,
      );
  }
  // Remove old registrations before the template merge adds new entries.
  const codexUserToml = scrubLegacyHostConfig(cwd, plan.reconfigure);
  // Delete first so the install pass never writes a file this plan removes.
  executePlan(cwd, plan);
  await installMemoryLayer(cwd, plan.rewrites.includes(TRELLIS_CONFIG));
  if (plan.rewritesAgents) rewriteAgentsMd(cwd);
  for (const id of plan.reconfigure) {
    setWriteMode("force");
    await configurePlatform(id, cwd, context);
  }
  restoreCodexUserToml(cwd, codexUserToml);
  for (const id of plan.reconfigure) {
    for (const [relative, content] of renderTemplateMap(
      collectPlatformTemplates(id, context) ?? new Map(),
    ))
      templates.set(relative, content);
  }
  updateManifestForTemplates(cwd, templates);

  const report = convergeTasks(cwd, converge, disposition);

  console.log();
  console.log(
    chalk.green(
      `Migrated to mini-trellis: ${plan.deletions.length + (plan.dropsVersion ? 1 : 0)} Trellis path(s) ` +
        `removed, ${
          plan.reconfigure.length +
          plan.rewrites.length +
          (plan.rewritesAgents ? 1 : 0)
        } surface(s) updated.`,
    ),
  );
  if (report.moved > 0) {
    const handled =
      disposition === "delete"
        ? `${report.deleted} item(s) deleted`
        : `${report.archived} item(s) moved into ${RESEARCH_REL}/<topic>/legacy/`;
    console.log(
      chalk.green(
        `Converged ${report.moved} task director${
          report.moved === 1 ? "y" : "ies"
        } into ${RESEARCH_REL}/: ${handled} (${
          report.bytes / 1024 < 1024
            ? `${Math.round(report.bytes / 1024)} KB`
            : `${(report.bytes / 1024 / 1024).toFixed(1)} MB`
        }), ${report.mentions.repoint} reference(s) repointed, ` +
          `${report.pointers} session pointer(s) cleared.`,
      ),
    );
    if (report.mentions.keep > 0) {
      console.log(
        chalk.gray(
          `  ${report.mentions.keep} reference(s) left alone — they point at the ` +
            "workflow files that left each topic, cannot be resolved uniquely, " +
            "or are otherwise unsupported.",
        ),
      );
    }
    if (report.residue.length > 0) {
      console.log(
        chalk.yellow(
          `  ${PATHS.TASKS}/ was not empty after the move and is kept as-is: ` +
            `${report.residue.slice(0, 5).join(", ")}${
              report.residue.length > 5
                ? ` and ${report.residue.length - 5} more`
                : ""
            }.`,
        ),
      );
    }
  }
  console.log(
    chalk.gray(
      `Kept: ${PRESERVED.join(", ")}. Review ${PATHS.SPEC}/ for anything the ` +
        "four-phase workflow left behind.",
    ),
  );
}
