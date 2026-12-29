import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";
import { readKiroHooksIssue } from "../utils/kiro-hooks.js";
import {
  DROID_SESSION_HOOK,
  readDroidRegistration,
} from "../utils/droid-hooks.js";
import {
  ANTIGRAVITY_HOOKS_PATH,
  ANTIGRAVITY_SESSION_HOOK,
  readAntigravityRegistration,
} from "../utils/antigravity-hooks.js";
import { AI_TOOLS, type AITool } from "../types/ai-tools.js";
import {
  collectPlatformTemplates,
  getConfiguredPlatforms,
} from "../configurators/index.js";
import { readManifest, MANIFEST_PATH } from "../utils/managed-manifest.js";
import {
  MINIMAX_HOOKS_PATH,
  MINIMAX_HOOK_HINT,
  MINIMAX_SESSION_START,
} from "../utils/minimax-hooks.js";
import {
  checkMiniMaxProject,
  miniMaxInstructionIssue,
} from "../configurators/minimax.js";
import { repairArchivedLinks } from "./migrate-tasks.js";
import { templateRepairs } from "./migrate-templates.js";
import { needsTrellisMigration } from "./migrate.js";
import { readAgentsBlock } from "../utils/managed-paths.js";
import { ManagedAssetConflict } from "../utils/managed-path-safety.js";
import { readCursorHooksConfigIssue } from "../utils/cursor-hooks-config.js";
import { readTraeHooksIssue, TRAE_SESSION_START } from "../utils/trae-hooks.js";
import {
  STARTUP_SETTINGS,
  readStartupSettingsIssue,
} from "../utils/startup-settings.js";
import {
  readZCodeConfigIssue,
  zcodeHookReferencesPaths,
  findZCodeSkillConflict,
} from "../utils/zcode-config.js";
import {
  detectOpenCodeVersion,
  installedOpenCodeVersions,
  OPENCODE_ENTRIES,
} from "../utils/opencode-version.js";

export type DoctorLevel = "ok" | "warn" | "error" | "unknown";

export interface DoctorCheck {
  level: DoctorLevel;
  name: string;
  detail: string;
}

export interface DoctorReport {
  ok: boolean;
  checks: DoctorCheck[];
  platforms: AITool[];
}

interface RuntimeStatus {
  schema?: number;
  platform?: string;
  last_hook_at?: string;
  last_status?: string;
  last_output_chars?: number;
  last_error_category?: string;
}

interface RecordingStatus {
  schema: number;
  last_write_at: string;
  last_status: "ok" | "error";
  last_exit_code: number;
}

function recordingCheck(cwd: string): DoctorCheck {
  const name = "recording-runtime";
  const file = path.join(cwd, ".trellis/.runtime/writes/latest.json");
  if (!fs.existsSync(file)) {
    return {
      name,
      level: "unknown",
      detail: "no add_session.py outcome observed",
    };
  }
  try {
    const value = JSON.parse(fs.readFileSync(file, "utf8")) as RecordingStatus;
    if (
      value?.schema !== 1 ||
      typeof value.last_write_at !== "string" ||
      !Number.isFinite(Date.parse(value.last_write_at)) ||
      !Number.isInteger(value.last_exit_code) ||
      value.last_exit_code < 0 ||
      !["ok", "error"].includes(value.last_status) ||
      (value.last_status === "ok") !== (value.last_exit_code === 0)
    )
      throw new Error("invalid metadata");
    return {
      name,
      level: value.last_status === "ok" ? "ok" : "warn",
      detail:
        `last add_session.py ${value.last_status} at ${value.last_write_at}; exit ${value.last_exit_code}` +
        (value.last_status === "error"
          ? "; recording-failed (a partial checkpoint may exist; inspect the command error before retrying)"
          : " (does not verify direct spec/research edits)"),
    };
  } catch {
    return {
      name,
      level: "warn",
      detail: "recording metadata is unreadable or invalid; outcome unknown",
    };
  }
}

const PLATFORM_CHECKS: Record<AITool, string[]> = {
  minimax: [MINIMAX_SESSION_START, MINIMAX_HOOKS_PATH],
  antigravity: [
    ANTIGRAVITY_HOOKS_PATH,
    ANTIGRAVITY_SESSION_HOOK,
    ".agents/skills/mini-trellis-remember/SKILL.md",
    ".agents/skills/mini-trellis-session-insight/SKILL.md",
    ".agents/skills/mini-trellis-update-spec/SKILL.md",
  ],
  droid: [
    DROID_SESSION_HOOK,
    ".factory/skills/mini-trellis-remember/SKILL.md",
    ".factory/skills/mini-trellis-session-insight/SKILL.md",
    ".factory/skills/mini-trellis-update-spec/SKILL.md",
  ],
  "claude-code": [".claude/hooks/session-start.py", ".claude/settings.json"],
  codex: [".codex/hooks/session-start.py", ".codex/hooks.json"],
  opencode: [".opencode/plugins/session-start.js"],
  pi: [".pi/extensions/mini-trellis/index.ts", ".pi/settings.json"],
  omp: [
    ".omp/extensions/mini-trellis/index.ts",
    ".omp/prompts/mini-trellis-remember.md",
    ".omp/skills/mini-trellis-session-insight/SKILL.md",
    ".omp/skills/mini-trellis-update-spec/SKILL.md",
  ],
  dsh: [
    ".dsh/skills/mini-trellis-session-insight/SKILL.md",
    ".dsh/skills/mini-trellis-remember/SKILL.md",
  ],
  cursor: [".cursor/hooks/session-start.py", ".cursor/hooks.json"],
  trae: [
    TRAE_SESSION_START,
    ".trae/hooks.json",
    ".trae/skills/mini-trellis-remember/SKILL.md",
    ".trae/skills/mini-trellis-session-insight/SKILL.md",
    ".trae/skills/mini-trellis-update-spec/SKILL.md",
  ],
  codebuddy: [
    ".codebuddy/hooks/session-start.py",
    ".codebuddy/settings.json",
    ".codebuddy/commands/mini-trellis/remember.md",
    ".codebuddy/skills/mini-trellis-remember/SKILL.md",
  ],
  kiro: [
    ".kiro/hooks/mini-trellis.json",
    ".kiro/hooks/session-start.py",
    ".kiro/skills/mini-trellis-remember/SKILL.md",
    ".kiro/skills/mini-trellis-update-spec/SKILL.md",
    ".kiro/skills/mini-trellis-session-insight/SKILL.md",
  ],
  zcode: [
    ".zcode/config.json",
    ".zcode/hooks/session-start.py",
    ".agents/skills/mini-trellis-remember/SKILL.md",
    ".agents/skills/mini-trellis-session-insight/SKILL.md",
    ".agents/skills/mini-trellis-update-spec/SKILL.md",
  ],
};

const TRIGGER_MARKERS: Record<AITool, [string, string]> = {
  minimax: [MINIMAX_SESSION_START, "additionalContext"],
  antigravity: [ANTIGRAVITY_SESSION_HOOK, "injectSteps"],
  droid: [DROID_SESSION_HOOK, "additionalContext"],
  "claude-code": [".claude/hooks/session-start.py", "additional_context"],
  codex: [".codex/hooks/session-start.py", "additional_context"],
  opencode: [".opencode/plugins/session-start.js", "messages.transform"],
  pi: [".pi/extensions/mini-trellis/index.ts", "before_agent_start"],
  omp: [".omp/extensions/mini-trellis/index.ts", "before_agent_start"],
  dsh: [
    ".dsh/skills/mini-trellis-session-insight/SKILL.md",
    "no project SessionStart",
  ],
  cursor: [".cursor/hooks/session-start.py", "additional_context"],
  trae: [TRAE_SESSION_START, "additionalContext"],
  codebuddy: [".codebuddy/hooks/session-start.py", "additionalContext"],
  zcode: [".zcode/hooks/session-start.py", "additionalContext"],
  kiro: [".kiro/hooks/session-start.py", "print(context_text"],
};

function capabilityChecks(
  cwd: string,
  platforms: AITool[],
  managed: Record<string, string>,
): DoctorCheck[] {
  // Start with detected hosts. A shared .agents directory alone identifies none.
  const present = (file: string): boolean => {
    const target = path.join(cwd, file);
    return fs.existsSync(target) && fs.statSync(target).isFile();
  };
  const required = new Set<string>();
  const unavailable = new Set<string>();
  let hasTaskSkills = false;
  for (const platform of platforms) {
    const tasks: string[] = [];
    for (const file of collectPlatformTemplates(platform)?.keys() ?? []) {
      if (/\/mini-trellis-(plan|task)\//.test(file)) tasks.push(file);
      else if (
        file in managed &&
        /\/mini-trellis[-/](remember|session-insight|update-spec)(\/|\.md$)/.test(
          file,
        )
      )
        required.add(file);
    }
    // Older installations can predate both task skills. Check each host's
    // bundle independently, even when another host has installed the helper.
    const installed = tasks.some((file) => file in managed || present(file));
    hasTaskSkills ||= installed;
    for (const file of tasks) (installed ? required : unavailable).add(file);
  }

  const helper = ".trellis/scripts/task_record.py";
  if (hasTaskSkills || helper in managed) required.add(helper);
  else if (unavailable.size && !present(helper)) unavailable.add(helper);
  for (const name of ["paths", "git", "active_task", "io", "recording_lock"]) {
    const file = `.trellis/scripts/common/${name}.py`;
    if (file in managed) required.add(file);
  }

  const checks: DoctorCheck[] = [];
  const hint = ". Preview with mini-trellis refresh --dry-run";
  const missing = [...required].filter((file) => !present(file));
  if (required.size) {
    checks.push({
      name: "managed-capabilities",
      level: missing.length ? "error" : "ok",
      detail: missing.length
        ? "Missing files: " + missing.join(", ") + hint
        : "Checked capability files are present",
    });
  }
  if (required.has(helper) && !missing.includes(helper)) {
    // Inspect the installed script, never execute project code during diagnosis.
    try {
      const script = fs.readFileSync(path.join(cwd, helper), "utf8");
      if (/\bPureWindowsPath\([^)\n]+\)\.is_reserved\(\)/.test(script))
        checks.push({
          name: "task-compatibility",
          level: "warn",
          detail: helper + " uses is_reserved(), removed in Python 3.15" + hint,
        });
    } catch {
      checks.push({
        name: "task-compatibility",
        level: "error",
        detail: "Cannot read " + helper + hint,
      });
    }
  }
  if (unavailable.size) {
    checks.push({
      name: "task-support",
      level: "warn",
      detail:
        "Task support not detected (possibly an older installation): " +
        [...unavailable].join(", ") +
        hint,
    });
  }
  return checks;
}

export function buildDoctorReport(cwd: string): DoctorReport {
  let agentsBlock;
  try {
    agentsBlock = readAgentsBlock(cwd);
  } catch (error) {
    if (!(error instanceof ManagedAssetConflict)) throw error;
    return {
      ok: false,
      checks: [{ level: "error", name: "instructions", detail: error.message }],
      platforms: [...getConfiguredPlatforms(cwd)],
    };
  }
  const leftover = templateRepairs(cwd)[0];
  if (leftover || needsTrellisMigration(cwd, [], agentsBlock)) {
    return {
      ok: false,
      checks: [
        {
          level: "error",
          name: "legacy-trellis",
          detail: leftover
            ? `Trellis template remains at ${leftover.relative}. Preview with mini-trellis migrate --dry-run, then run mini-trellis migrate.`
            : "Trellis workflow detected; run mini-trellis migrate --dry-run",
        },
      ],
      platforms: [...getConfiguredPlatforms(cwd)],
    };
  }
  const checks: DoctorCheck[] = [];
  const exists = (relative: string): boolean =>
    fs.existsSync(path.join(cwd, relative));
  if (
    exists(MANIFEST_PATH) &&
    !exists(".trellis/tasks") &&
    repairArchivedLinks(cwd)
  ) {
    checks.push({
      level: "warn",
      name: "legacy-task-links",
      detail:
        "Broken links to archived Trellis tasks. Preview with mini-trellis migrate --dry-run, then run mini-trellis migrate.",
    });
  }

  const runtimeStatus = (platform: AITool): RuntimeStatus | null => {
    const file = path.join(
      cwd,
      ".trellis",
      ".runtime",
      "hooks",
      `${platform}.json`,
    );
    try {
      const value = JSON.parse(fs.readFileSync(file, "utf8")) as RuntimeStatus;
      return value?.schema === 1 &&
        typeof value.last_status === "string" &&
        typeof value.last_hook_at === "string" &&
        Number.isFinite(Date.parse(value.last_hook_at)) &&
        Number.isInteger(value.last_output_chars) &&
        (value.last_output_chars ?? -1) >= 0
        ? value
        : null;
    } catch {
      return null;
    }
  };

  const workflowReady =
    exists(".trellis") && exists(".trellis/scripts/add_session.py");
  checks.push({
    level: workflowReady ? "ok" : "error",
    name: "memory-layer",
    detail: workflowReady
      ? ".trellis and add_session.py are present"
      : exists(".trellis")
        ? "missing .trellis/scripts/add_session.py. Preview with mini-trellis refresh --dry-run"
        : "missing .trellis; run mini-trellis init",
  });
  checks.push(recordingCheck(cwd));

  const agentsReady = agentsBlock === "mini-trellis";
  checks.push({
    level: agentsReady ? "ok" : "warn",
    name: "instructions",
    detail: agentsReady
      ? "AGENTS.md contains the managed mini-trellis block"
      : "AGENTS.md is missing the managed mini-trellis block; run init to add it",
  });

  const platforms = [...getConfiguredPlatforms(cwd)];
  const managed = readManifest(cwd).files;
  checks.push(...capabilityChecks(cwd, platforms, managed));
  const openCodeVersions = installedOpenCodeVersions(cwd);
  if (openCodeVersions.length > 1)
    checks.push({
      level: "error",
      name: "opencode-protocol",
      detail:
        "Both V1 and V2 plugins are active; resolve the duplicate entry before refreshing",
    });
  else if (openCodeVersions[0]) {
    const installed = openCodeVersions[0];
    const binary = detectOpenCodeVersion();
    checks.push({
      name: "opencode-protocol",
      level: binary && binary !== installed ? "warn" : "ok",
      detail:
        binary && binary !== installed
          ? `Installed V${installed} plugin differs from local OpenCode V${binary}; use mini-trellis refresh --opencode --opencode-version ${binary} --dry-run to review a switch`
          : `Installed V${installed} plugin; ordinary refresh preserves this protocol${binary ? "" : "; local OpenCode version unavailable"}`,
    });
  }
  // Surface pre-install configuration errors without treating unrelated
  // settings or shared skills as a configured integration.
  if (!workflowReady) {
    const settings = {
      ...STARTUP_SETTINGS,
      zcode: ".zcode/config.json",
      trae: ".trae/hooks.json",
      cursor: ".cursor/hooks.json",
    };
    for (const host of Object.keys(settings) as (keyof typeof settings)[]) {
      if (platforms.includes(host) || !exists(settings[host])) continue;
      const file = path.join(cwd, settings[host]);
      const issue =
        host === "zcode"
          ? readZCodeConfigIssue(file)
          : host === "trae"
            ? readTraeHooksIssue(file)
            : host === "cursor"
              ? readCursorHooksConfigIssue(file)
              : readStartupSettingsIssue(file, host);
      if (issue)
        checks.push({ name: host + "-config", level: "error", detail: issue });
    }
  }
  for (const platform of platforms) {
    if (platform === "antigravity") {
      const registration = readAntigravityRegistration(cwd);
      const name = "antigravity-config";
      if (registration.state === "invalid")
        checks.push({ name, level: "error", detail: registration.detail });
      else if (registration.state === "missing")
        checks.push({
          name,
          level: "error",
          detail:
            "SessionStart is missing; run mini-trellis refresh --antigravity",
        });
      else if (
        registration.state === "legacy-enabled" ||
        registration.state === "legacy-disabled"
      )
        checks.push({
          name,
          level: "warn",
          detail: `SessionStart only (${registration.state}). Run mini-trellis refresh --antigravity to add PreInvocation.`,
        });
      else
        checks.push({
          name,
          level: registration.state === "disabled" ? "warn" : "ok",
          detail: `Antigravity SessionStart and PreInvocation are registered (${registration.state})`,
        });
    }
    if (platform === "zcode") {
      const conflict = findZCodeSkillConflict(cwd, PLATFORM_CHECKS.zcode);
      if (conflict)
        checks.push({
          name: "zcode-skills",
          level: "error",
          detail: `${conflict}: ZCode-local skill conflicts with the shared .agents destination; existing file was kept. Move or rename it before installation`,
        });
    }
    if (platform === "droid") {
      checks.push({ name: "droid-config", ...readDroidRegistration(cwd) });
    }
    if (platform === "kiro" && exists(".kiro/hooks/mini-trellis.json")) {
      const issue = readKiroHooksIssue(
        path.join(cwd, ".kiro/hooks/mini-trellis.json"),
        true,
      );
      if (issue)
        checks.push({ name: "kiro-config", level: "error", detail: issue });
    }
    const openCodeVersion = openCodeVersions[0] ?? "1";
    if (platform === "minimax") {
      try {
        if (!checkMiniMaxProject(cwd) && exists(MINIMAX_HOOKS_PATH)) {
          checks.push({
            name: "minimax-config",
            level: "error",
            detail:
              "SessionStart is not registered. Run mini-trellis refresh --mcode",
          });
          continue;
        }
      } catch (error) {
        if (!(error instanceof ManagedAssetConflict)) throw error;
        checks.push({ name: platform, level: "error", detail: error.message });
        continue;
      }
    }
    const files =
      platform === "opencode"
        ? [OPENCODE_ENTRIES[openCodeVersion]]
        : PLATFORM_CHECKS[platform];
    const present = files.filter(exists);
    const complete = present.length === files.length;
    const installed = files.some((file) => file in managed);
    checks.push({
      level: complete ? "ok" : installed ? "error" : "warn",
      name: platform,
      detail: complete
        ? !AI_TOOLS[platform].templateContext.hasHooks
          ? `${AI_TOOLS[platform].name} skills are present`
          : platform === "droid"
            ? "Factory Droid startup script and skills are present"
            : `${AI_TOOLS[platform].name} hook and config are present`
        : `${AI_TOOLS[platform].name} is missing ${files.filter((file) => !exists(file)).join(", ")}. Preview with mini-trellis refresh --dry-run`,
    });
    if (platform === "minimax") {
      const issue = miniMaxInstructionIssue(cwd);
      if (issue)
        checks.push({
          name: "minimax-instructions",
          level: "warn",
          detail: issue,
        });
    }
    if (
      platform === "codex" ||
      platform === "claude-code" ||
      platform === "codebuddy" ||
      platform === "pi"
    ) {
      const relative = STARTUP_SETTINGS[platform];
      const issue =
        exists(relative) &&
        readStartupSettingsIssue(path.join(cwd, relative), platform, true);
      // Claude installations from before Plan and Task did not ship resume.
      const legacyClaude =
        platform === "claude-code" &&
        !(".claude/skills/mini-trellis-task/SKILL.md" in managed);
      if (issue)
        checks.push({
          name: platform + "-config",
          level:
            platform === "codebuddy" || (installed && !legacyClaude)
              ? "error"
              : "warn",
          detail:
            relative +
            ": " +
            issue +
            ". Preview with mini-trellis refresh --dry-run",
        });
    }
    if (platform === "trae" && exists(".trae/hooks.json")) {
      const issue = readTraeHooksIssue(
        path.join(cwd, ".trae/hooks.json"),
        true,
      );
      if (issue)
        checks.push({ name: "trae-config", level: "error", detail: issue });
    }
    if (platform === "zcode") {
      if (exists(".zcode/config.json")) {
        const file = path.join(cwd, ".zcode/config.json");
        const issue = readZCodeConfigIssue(file, true);
        if (issue)
          checks.push({ name: "zcode-config", level: "error", detail: issue });
        else {
          const config = JSON.parse(fs.readFileSync(file, "utf8")) as {
            hooks?: {
              enabled?: boolean;
              events?: { SessionStart?: { hooks: { enabled?: boolean }[] }[] };
            };
          };
          if (
            config.hooks?.enabled === false ||
            config.hooks?.events?.SessionStart?.some((group) =>
              group.hooks.some(
                (hook) =>
                  hook.enabled === false &&
                  zcodeHookReferencesPaths(hook, [
                    ".zcode/hooks/session-start.py",
                  ]),
              ),
            )
          )
            checks.push({
              name: "zcode-config",
              level: "warn",
              detail:
                "ZCode hooks or a SessionStart declaration is disabled; user choices were preserved",
            });
        }
      }
      checks.push({
        name: "zcode-trust",
        level: "unknown",
        detail:
          "project hook trust is owned by ZCode; in Desktop Settings > Hooks, select this project, or use standalone CLI `zcode hooks trust review --workspace . --json` and `zcode hooks trust status --workspace . --json`. Match the host's workspace path. Review before granting a digest; changed declarations may need new trust. Older builds may ignore project hooks. Skills and project knowledge do not require a user-level bridge",
      });
    }
    if (complete) {
      const [triggerPath, marker] =
        platform === "opencode" && openCodeVersion === "2"
          ? [OPENCODE_ENTRIES["2"], 'ctx.session.hook("context"']
          : TRIGGER_MARKERS[platform];
      let triggerLevel: DoctorLevel = "unknown";
      let triggerDetail = "host delivery is unknown until a real session runs";
      try {
        const content = fs.readFileSync(path.join(cwd, triggerPath), "utf8");
        if (content.includes(marker)) {
          triggerLevel = "ok";
          triggerDetail = `trigger asset contains ${marker}`;
        } else {
          triggerLevel = "warn";
          triggerDetail = `trigger asset does not contain ${marker}`;
        }
      } catch {
        triggerLevel = "warn";
        triggerDetail = "trigger asset could not be read";
      }
      checks.push({
        level: triggerLevel,
        name: `${platform}-trigger`,
        detail: triggerDetail,
      });
      if (platform === "dsh") continue;
      if (platform === "cursor") {
        const issue = readCursorHooksConfigIssue(
          path.join(cwd, ".cursor/hooks.json"),
          true,
        );
        if (issue) {
          checks.push({
            level: "error",
            name: "cursor-config",
            detail: `.cursor/hooks.json: ${issue}`,
          });
        }
      }
      const runtime = runtimeStatus(platform);
      if (!runtime) {
        checks.push({
          level: "unknown",
          name: `${platform}-runtime`,
          detail:
            platform === "codex"
              ? "no real hook execution observed; ensure Codex trusts this project, then use /hooks to review/trust the project hook and start a new session"
              : platform === "cursor"
                ? "no real local hook execution observed; Cursor-managed cloud agents do not run sessionStart"
                : platform === "minimax"
                  ? `no hook execution observed. ${MINIMAX_HOOK_HINT} Skills work with hooks off.`
                  : platform === "trae"
                    ? "no hook execution observed; trust the project and enable its hooks in Trae Settings > Hooks, then start a new session"
                    : platform === "zcode"
                      ? "no hook execution observed; review/trust the project hook in ZCode, then start a new session. Config presence does not prove trust or model delivery"
                      : platform === "antigravity"
                        ? "no hook execution observed; check /hooks in agy or Customizations in the desktop host, then start a new session"
                        : platform === "droid"
                          ? "no hook execution observed; start droid from the project root, check /hooks, then start a new session"
                          : "no real hook execution observed; run one host session",
        });
      } else if (
        runtime.last_status === "ok" ||
        runtime.last_status === "deduped"
      ) {
        checks.push({
          level: "ok",
          name: `${platform}-runtime`,
          detail: `hook ${runtime.last_status} at ${runtime.last_hook_at ?? "unknown time"}; emitted ${runtime.last_output_chars ?? 0} chars (model delivery still requires real-session evidence)`,
        });
      } else {
        checks.push({
          level: "warn",
          name: `${platform}-runtime`,
          detail: `last hook ${runtime.last_status ?? "unknown"} at ${runtime.last_hook_at ?? "unknown time"}${runtime.last_error_category ? `; error ${runtime.last_error_category}` : ""}`,
        });
      }
    }
  }

  if (platforms.length === 0) {
    checks.push({
      level: "warn",
      name: "platforms",
      detail: `no host detected; choose ${Object.values(AI_TOOLS)
        .map((tool) => `--${tool.cliFlag}`)
        .join(", ")}`,
    });
  }

  return {
    ok: checks.every((check) => check.level !== "error"),
    checks,
    platforms,
  };
}

export function runDoctor(
  options: { json?: boolean; cwd?: string } = {},
): DoctorReport {
  const report = buildDoctorReport(options.cwd ?? process.cwd());
  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(chalk.bold("mini-trellis doctor\n"));
    for (const check of report.checks) {
      const icon =
        check.level === "ok"
          ? "✓"
          : check.level === "warn"
            ? "!"
            : check.level === "unknown"
              ? "?"
              : "✗";
      const color =
        check.level === "ok"
          ? chalk.green
          : check.level === "warn"
            ? chalk.yellow
            : check.level === "unknown"
              ? chalk.gray
              : chalk.red;
      console.log(`${color(icon)} ${check.name}: ${check.detail}`);
    }
    console.log();
    console.log(
      report.ok
        ? chalk.green("Doctor passed.")
        : chalk.red("Doctor found blocking issues."),
    );
  }
  return report;
}
