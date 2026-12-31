import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";
import inquirer from "inquirer";
import {
  AGENT_CONTEXT_FILES,
  createWorkflowStructure,
  ensureJournalFiles,
} from "../configurators/workflow.js";
import { needsTrellisMigration } from "./migrate.js";
import { miniMaxInstructionIssue } from "../configurators/minimax.js";
import { MINIMAX_HOOK_HINT } from "../utils/minimax-hooks.js";
import {
  getInitToolChoices,
  resolveCliFlag,
  configurePlatform,
  collectPlatformTemplates,
  getConfiguredPlatforms,
  resolvePlatformOptions,
} from "../configurators/index.js";
import {
  getPythonCommandForPlatform,
  setResolvedPythonCommand,
  renderTemplateMap,
  type PlatformConfigureOptions,
} from "../configurators/shared.js";
import { AI_TOOLS, type AITool, type CliFlag } from "../types/ai-tools.js";
import { DIR_NAMES, FILE_NAMES, PATHS } from "../constants/paths.js";
import { agentsMdContent } from "../templates/markdown/index.js";
import { setWriteMode, type WriteMode } from "../utils/file-writer.js";
import { mergeManagedBlockFile } from "../utils/managed-merge.js";
import {
  TRELLIS_BLOCK_END,
  TRELLIS_BLOCK_START,
} from "../utils/managed-paths.js";
import {
  assertSafeManagedPath,
  lstatIfPresent,
} from "../utils/managed-path-safety.js";
import {
  MANIFEST_PATH,
  updateManifestForTemplates,
} from "../utils/managed-manifest.js";
import { parseOpenCodeVersion } from "../utils/opencode-version.js";
import {
  isCwdHomedir,
  homedirGuardMessage,
  homedirBypassEnabled,
} from "../utils/cwd-guard.js";

const MIN_PYTHON_MAJOR = 3;
const MIN_PYTHON_MINOR = 9;
const PYTHON_VERSION_RE = /Python (\d+)\.(\d+)/;

export function isSupportedPythonVersion(versionOutput: string): boolean {
  const match = versionOutput.match(PYTHON_VERSION_RE);
  if (!match) return false;

  const major = Number(match[1]);
  const minor = Number(match[2]);
  return (
    major > MIN_PYTHON_MAJOR ||
    (major === MIN_PYTHON_MAJOR && minor >= MIN_PYTHON_MINOR)
  );
}

type PythonProbe = string | null | "sandbox-restricted";

function detectPythonVersion(command: string): PythonProbe {
  try {
    return execSync(`${command} --version`, {
      encoding: "utf-8",
      stdio: "pipe",
    }).trim();
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EPERM" || code === "EACCES") {
      return "sandbox-restricted";
    }
    return null;
  }
}

export function requireSupportedPython(command: string): string {
  if (process.env.TRELLIS_SKIP_PYTHON_CHECK === "1") {
    return `version check skipped (TRELLIS_SKIP_PYTHON_CHECK=1)`;
  }

  const versionOutput = detectPythonVersion(command);

  if (versionOutput === "sandbox-restricted") {
    console.warn(
      chalk.yellow(
        `⚠ Python version check skipped — sandboxed environment blocked ` +
          `child_process spawn (EPERM/EACCES). Assuming "${command}" is on ` +
          `PATH. If init fails later, re-run on the host or set ` +
          `TRELLIS_SKIP_PYTHON_CHECK=1.`,
      ),
    );
    return `version unknown (sandbox-restricted)`;
  }

  if (!versionOutput) {
    throw new Error(
      `Python command "${command}" not found. mini-trellis init requires Python ≥ 3.9.`,
    );
  }

  if (!isSupportedPythonVersion(versionOutput)) {
    throw new Error(
      `${versionOutput} detected via "${command}", but mini-trellis init requires Python ≥ 3.9.`,
    );
  }

  return versionOutput;
}

const PYTHON_CANDIDATES: Record<"win32" | "other", readonly string[]> = {
  win32: ["python", "python3", "py -3"],
  other: ["python3", "python"],
};

export function resolveSupportedPython(): {
  command: string;
  version: string;
} {
  const override = process.env.TRELLIS_PYTHON_CMD?.trim();
  if (override) {
    setResolvedPythonCommand(override);
    return { command: override, version: "set via TRELLIS_PYTHON_CMD" };
  }

  if (process.env.TRELLIS_SKIP_PYTHON_CHECK === "1") {
    const fallback = getPythonCommandForPlatform();
    setResolvedPythonCommand(fallback);
    return {
      command: fallback,
      version: "version check skipped (TRELLIS_SKIP_PYTHON_CHECK=1)",
    };
  }

  const candidates =
    process.platform === "win32"
      ? PYTHON_CANDIDATES.win32
      : PYTHON_CANDIDATES.other;

  const probeFailures: string[] = [];
  for (const candidate of candidates) {
    const probe = detectPythonVersion(candidate);
    if (probe === "sandbox-restricted") {
      console.warn(
        chalk.yellow(
          `⚠ Python version check skipped — sandboxed environment blocked ` +
            `child_process spawn (EPERM/EACCES). Assuming "${candidate}" is ` +
            `on PATH. If init fails later, re-run on the host or set ` +
            `TRELLIS_SKIP_PYTHON_CHECK=1.`,
        ),
      );
      setResolvedPythonCommand(candidate);
      return {
        command: candidate,
        version: "version unknown (sandbox-restricted)",
      };
    }
    if (!probe) {
      probeFailures.push(`${candidate}: not found`);
      continue;
    }
    if (!isSupportedPythonVersion(probe)) {
      probeFailures.push(`${candidate}: ${probe} (< 3.9)`);
      continue;
    }
    setResolvedPythonCommand(candidate);
    return { command: candidate, version: probe };
  }

  const isWindows = process.platform === "win32";
  const installHint = isWindows
    ? `Install Python ≥ 3.9 from https://www.python.org/downloads/windows/ — make sure ` +
      `"Add Python to PATH" is checked in the installer. Or, if Python is ` +
      `installed under a different name, set TRELLIS_PYTHON_CMD=<your-cmd> ` +
      `before re-running init (e.g. \`set TRELLIS_PYTHON_CMD=py -3\`).`
    : `Install Python ≥ 3.9 from https://www.python.org/downloads/ or via your ` +
      `package manager. Or set TRELLIS_PYTHON_CMD=<your-cmd> before re-running.`;

  throw new Error(
    `No supported Python command found. Tried: ${candidates.join(", ")}.\n` +
      `Probe results:\n  ${probeFailures.join("\n  ")}\n\n` +
      `mini-trellis init requires Python ≥ 3.9. ${installHint}\n` +
      `Last-resort escape hatch: set TRELLIS_SKIP_PYTHON_CHECK=1 to skip the probe entirely.`,
  );
}

export function slugifyDeveloperName(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{Letter}\p{Number}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "user";
}

export interface InitOptions {
  claude?: boolean;
  opencode?: boolean;
  codex?: boolean;
  pi?: boolean;
  omp?: boolean;
  dsh?: boolean;
  mcode?: boolean;
  cursor?: boolean;
  trae?: boolean;
  codebuddy?: boolean;
  zcode?: boolean;
  kiro?: boolean;
  antigravity?: boolean;
  droid?: boolean;
  opencodeVersion?: string;
  yes?: boolean;
  user?: string;
  force?: boolean;
  skipExisting?: boolean;
}

type _AssertCliFlagsInOptions = [CliFlag] extends [keyof InitOptions]
  ? true
  : "ERROR: CliFlag has values not present in InitOptions";
const _cliFlagCheck: _AssertCliFlagsInOptions = true;
void _cliFlagCheck;

function createRootFiles(cwd: string): void {
  const agentsPath = path.join(cwd, FILE_NAMES.AGENTS);
  mergeManagedBlockFile(
    agentsPath,
    agentsMdContent,
    TRELLIS_BLOCK_START,
    TRELLIS_BLOCK_END,
  );
}

function localJournalName(cwd: string): string | undefined {
  const identity = path.join(cwd, PATHS.DEVELOPER_FILE);
  if (!fs.existsSync(identity)) return;
  const name = fs
    .readFileSync(identity, "utf8")
    .match(/^name=(.*)$/m)?.[1]
    .trim();
  if (!name)
    throw new Error(".trellis/.developer has no readable developer name.");
  return name;
}

function prepareDeveloper(cwd: string, user?: string): string | undefined {
  if (user === undefined) return;
  const name = user.trim();
  if (name.toLowerCase() === "index.md")
    throw new Error(
      "The shared journal index uses index.md. Choose another name.",
    );
  if (
    !name ||
    name === "." ||
    name === ".." ||
    path.win32.basename(name) !== name ||
    /[\r\n]/.test(name) ||
    name.includes("\0") ||
    (process.platform === "win32" && /[<>:"|?*]/.test(name))
  ) {
    throw new Error(
      "Choose a single workspace directory name for the journal. Use -u <name> to specify it.",
    );
  }
  const root = fs.realpathSync(cwd);
  for (const relative of [
    PATHS.DEVELOPER_FILE,
    ".gitattributes",
    `${PATHS.WORKSPACE}/index.md`,
    `${PATHS.WORKSPACE}/${name}/index.md`,
    `${PATHS.WORKSPACE}/${name}/journal-1.md`,
  ]) {
    assertSafeManagedPath(root, relative, { followLeaf: true });
  }
  const existing = localJournalName(root);
  if (existing && existing !== name) {
    throw new Error(
      "This checkout already has a different journal name. Check .trellis/.developer before continuing.",
    );
  }
  return name;
}

function initDeveloper(cwd: string, pythonCmd: string, name: string): void {
  // Keep the configured Python launcher (including "py -3"); pass the name as data.
  const arg =
    process.platform === "win32"
      ? '"%MINI_TRELLIS_INIT_NAME%"'
      : '"$MINI_TRELLIS_INIT_NAME"';
  const output = execSync(
    `${pythonCmd} .trellis/scripts/init_developer.py ${arg}`,
    {
      cwd,
      env: { ...process.env, MINI_TRELLIS_INIT_NAME: name },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  if (output.startsWith("Developer already initialized:")) {
    console.log(
      chalk.yellow(
        "A journal identity is inherited from the main checkout or TRELLIS_DEVELOPER. The local identity was left unchanged.",
      ),
    );
    return;
  }
  const workspace = path.join(cwd, PATHS.WORKSPACE, name);
  if (
    localJournalName(cwd) !== name ||
    !["index.md", "journal-1.md"].every((file) =>
      fs
        .statSync(path.join(workspace, file), { throwIfNoEntry: false })
        ?.isFile(),
    )
  ) {
    throw new Error(
      "Journal setup is incomplete. Check .trellis/scripts/init_developer.py and the journal files before retrying.",
    );
  }
  ensureJournalFiles(cwd);
  console.log(
    chalk.green(
      "✓ Journal ready. Review .trellis/workspace/ and the .gitattributes journal merge rule before sharing.",
    ),
  );
}

function updateManagedManifest(
  cwd: string,
  managedTemplates: Map<string, string>,
  tools: string[],
  context: PlatformConfigureOptions = {},
): void {
  for (const tool of tools) {
    const platformId = resolveCliFlag(tool);
    if (!platformId) continue;
    const templates = collectPlatformTemplates(platformId, context);
    if (!templates) continue;
    for (const [relative, content] of renderTemplateMap(templates)) {
      managedTemplates.set(relative, content);
    }
  }
  updateManifestForTemplates(cwd, managedTemplates);
}

function preparePlatforms(
  cwd: string,
  tools: string[],
  options: InitOptions,
  configured?: ReadonlySet<AITool>,
): { context: PlatformConfigureOptions; requiredScripts: Set<string> } {
  const platforms = tools.flatMap((tool) => {
    const id = resolveCliFlag(tool);
    return id ? [id] : [];
  });
  const context = resolvePlatformOptions(cwd, platforms, options);
  const requiredScripts = new Set<string>();
  if (configured && platforms.some((id) => !configured.has(id))) {
    // New skills and session hooks must run against their matching helpers.
    for (const file of AGENT_CONTEXT_FILES) requiredScripts.add(file);
  }
  const root = fs.realpathSync(cwd);
  for (const id of platforms) {
    for (const relative of collectPlatformTemplates(id, context)?.keys() ??
      []) {
      assertSafeManagedPath(root, relative, { followLeaf: true });
      if (configured && relative.startsWith(`${PATHS.SCRIPTS}/`))
        requiredScripts.add(relative);
    }
  }
  return { context, requiredScripts };
}

async function handleReinit(
  cwd: string,
  options: InitOptions,
  pythonCmd: string,
): Promise<boolean> {
  const TOOLS = getInitToolChoices();
  const configuredPlatforms = getConfiguredPlatforms(cwd);
  const configuredNames = [...configuredPlatforms]
    .map((id) => AI_TOOLS[id].name)
    .join(", ");

  const explicitTools = TOOLS.filter(
    (t) => options[t.key as keyof InitOptions],
  ).map((t) => t.key);

  let user = options.user;
  let platformsToAdd: string[] = explicitTools;
  const noSelection = !explicitTools.length && user === undefined;

  if (
    noSelection &&
    options.yes &&
    configuredPlatforms.size === 0 &&
    !fs.existsSync(path.join(cwd, MANIFEST_PATH))
  ) {
    // A project may already have knowledge files before installing any mini host.
    return false;
  }
  if (noSelection && !options.yes) {
    console.log(
      chalk.gray(`\n   Already initialized with: ${configuredNames}\n`),
    );

    const { action } = await inquirer.prompt<{ action: string }>([
      {
        type: "list",
        name: "action",
        message:
          "mini-trellis is already initialized. What would you like to do?",
        choices: [
          { name: "Add AI platform(s)", value: "add-platform" },
          {
            name: "Set up a personal journal",
            value: "add-developer",
          },
          { name: "Full re-initialize", value: "full" },
        ],
      },
    ]);

    if (action === "full") {
      return false;
    }
    if (action === "add-developer") {
      const { alias } = await inquirer.prompt<{ alias: string }>([
        {
          type: "input",
          name: "alias",
          message:
            "Journal folder name or alias (can appear in Git, leave blank to cancel)",
        },
      ]);
      user = alias.trim();
    } else if (action === "add-platform") {
      const unconfigured = TOOLS.filter((t) => {
        const pid = resolveCliFlag(t.key);
        return pid && !configuredPlatforms.has(pid);
      });
      if (!unconfigured.length) {
        console.log(
          chalk.green("✓ All available platforms are already configured."),
        );
        return true;
      }
      const answers = await inquirer.prompt<{ tools: string[] }>([
        {
          type: "checkbox",
          name: "tools",
          message: "Select platforms to add (leave blank to cancel)",
          choices: unconfigured.map((t) => ({
            name: t.name,
            value: t.key,
          })),
        },
      ]);
      platformsToAdd = answers.tools;
    }
    if (!user && !platformsToAdd.length) {
      console.log(chalk.gray("No changes made."));
      return true;
    }
  }

  const { context, requiredScripts } = preparePlatforms(
    cwd,
    platformsToAdd,
    options,
    configuredPlatforms,
  );
  const developerName = prepareDeveloper(cwd, user);
  const journalOnly =
    developerName !== undefined &&
    !platformsToAdd.length &&
    fs.existsSync(path.join(cwd, MANIFEST_PATH));

  const scripts = await createWorkflowStructure(cwd, {
    opencode:
      platformsToAdd.includes("opencode") ||
      configuredPlatforms.has("opencode"),
    missingOnly: true,
    journalOnly,
    requiredScripts,
  });
  for (const tool of platformsToAdd) {
    const platformId = resolveCliFlag(tool as CliFlag);
    if (platformId) await configurePlatform(platformId, cwd, context);
  }

  if (developerName) {
    initDeveloper(cwd, pythonCmd, developerName);
    // A journal-only request must not update an existing host's instructions.
    if (journalOnly) return true;
  }

  // Keep the shared instruction block in sync on an incremental init too.
  // mergeManagedBlockFile preserves everything outside the markers.
  updateManagedManifest(cwd, scripts, platformsToAdd, context);
  createRootFiles(cwd);
  if (platformsToAdd.length) {
    printHostHints(cwd, platformsToAdd, configuredPlatforms.size > 0);
  } else if (!developerName) {
    console.log(
      chalk.green(
        "✓ Project files checked. Check setup with mini-trellis doctor. Preview updates with mini-trellis refresh --dry-run.",
      ),
    );
  }
  return true;
}

function printMiniMaxHint(cwd: string): void {
  console.log(
    chalk.gray(
      `  ${MINIMAX_HOOK_HINT}\n  Check /skills and record with /mini-trellis-remember even if hooks are off.`,
    ),
  );
  const issue = miniMaxInstructionIssue(cwd);
  if (issue) console.log(chalk.yellow(`  ${issue}`));
}

function printTraeHint(): void {
  console.log(
    chalk.gray(
      "  Trae: trust this project, enable its project hooks in Settings > Hooks, then start a new session. Record with /mini-trellis-remember.",
    ),
  );
}

function printAntigravityHint(): void {
  console.log(
    chalk.gray(
      "  Antigravity: check mini-trellis-session-start in /hooks (CLI) or Customizations (App/IDE), then start a new session. Save project decisions with /mini-trellis-remember.",
    ),
  );
}

export async function init(options: InitOptions): Promise<void> {
  const explicitVersion = parseOpenCodeVersion(options.opencodeVersion);
  if (explicitVersion && !options.opencode)
    throw new Error("--opencode-version requires --opencode during init");
  if (isCwdHomedir() && !homedirBypassEnabled()) {
    console.error(chalk.red(homedirGuardMessage("init")));
    process.exit(1);
  }

  const cwd = process.cwd();
  const root = fs.realpathSync(cwd);
  if (lstatIfPresent(path.join(root, PATHS.WORKFLOW))?.isSymbolicLink()) {
    throw new Error("The project .trellis directory must not be a symlink.");
  }
  for (const relative of [FILE_NAMES.AGENTS, MANIFEST_PATH]) {
    assertSafeManagedPath(root, relative, { followLeaf: true });
  }
  if (needsTrellisMigration(cwd)) {
    throw new Error(
      "Trellis workflow detected; run mini-trellis migrate --dry-run before initializing.",
    );
  }
  const isFirstInit = !fs.existsSync(path.join(cwd, DIR_NAMES.WORKFLOW));

  let writeMode: WriteMode = "ask";
  if (options.force) {
    writeMode = "force";
    console.log(chalk.gray("Mode: Force overwrite existing files\n"));
  } else if (options.skipExisting) {
    writeMode = "skip";
    console.log(chalk.gray("Mode: Skip existing files\n"));
  } else if (options.yes) {
    writeMode = "skip";
  }
  setWriteMode(writeMode);

  const { command: pythonCmd } = resolveSupportedPython();

  if (!isFirstInit && !options.force && !options.skipExisting) {
    if (await handleReinit(cwd, options, pythonCmd)) return;
  }

  const TOOLS = getInitToolChoices();
  const explicitTools = TOOLS.filter(
    (t) => options[t.key as keyof InitOptions],
  ).map((t) => t.key);

  let tools: string[];
  if (explicitTools.length > 0) {
    tools = explicitTools;
  } else if (options.yes) {
    tools = TOOLS.filter((t) => t.defaultChecked).map((t) => t.key);
  } else {
    const answers = await inquirer.prompt<{ tools: string[] }>([
      {
        type: "checkbox",
        name: "tools",
        message: "Select AI tools to configure:",
        choices: TOOLS.map((t) => ({
          name: t.name,
          value: t.key,
          checked: t.defaultChecked,
        })),
      },
    ]);
    tools = answers.tools;
  }

  if (tools.length === 0) {
    console.log(
      chalk.yellow("No tools selected. At least one tool is required."),
    );
    return;
  }

  const { context, requiredScripts } = preparePlatforms(
    cwd,
    tools,
    options,
    !isFirstInit && !options.force ? getConfiguredPlatforms(cwd) : undefined,
  );
  const developerName = prepareDeveloper(cwd, options.user);

  const scripts = await createWorkflowStructure(cwd, {
    opencode: tools.includes("opencode"),
    requiredScripts,
    skipExisting: options.skipExisting,
  });

  for (const tool of tools) {
    const platformId = resolveCliFlag(tool);
    if (platformId) {
      await configurePlatform(platformId, cwd, context);
    }
  }

  updateManagedManifest(cwd, scripts, tools, context);

  createRootFiles(cwd);

  if (developerName) {
    initDeveloper(cwd, pythonCmd, developerName);
  }

  printHostHints(cwd, tools, !isFirstInit && !!options.skipExisting);
}

function printHostHints(cwd: string, tools: string[], existing = false): void {
  console.log(
    chalk.green(
      existing
        ? "✓ Agent setup checked. Existing files may be older. Preview updates with mini-trellis refresh --dry-run."
        : "✓ mini-trellis initialized. Review AGENTS.md, .trellis/ and the selected agent files before sharing.",
    ),
  );
  if (tools.includes("claude"))
    console.log(
      chalk.gray(
        "  Claude Code: open the project root, review the project and hook prompts, then start a new session.",
      ),
    );
  if (tools.includes("codex"))
    console.log(
      chalk.gray(
        "  Codex: open the project root, review project trust and the project hook in /hooks, then start a new session.",
      ),
    );
  if (tools.includes("antigravity")) printAntigravityHint();
  if (tools.includes("trae")) printTraeHint();
  if (tools.includes(AI_TOOLS.minimax.cliFlag)) printMiniMaxHint(cwd);
  const recordCommands: string[] = [];
  if (tools.includes("claude") || tools.includes("opencode")) {
    recordCommands.push("/mini-trellis:remember");
  }
  if (
    tools.includes("pi") ||
    tools.includes("omp") ||
    tools.includes("kiro") ||
    tools.includes("droid")
  )
    recordCommands.push("/mini-trellis-remember");
  if (tools.includes("droid"))
    console.log(
      chalk.gray(
        "  Droid: start `droid` from the project root, check the SessionStart entry in /hooks, then start a new session.",
      ),
    );
  if (tools.includes("kiro"))
    console.log(
      chalk.gray(
        "  Kiro: open this workspace with CLI V3 (`kiro-cli chat --v3`) or IDE 1.x, accept workspace trust, then start a new session.",
      ),
    );
  if (tools.includes("codex") || tools.includes("zcode"))
    recordCommands.push("$mini-trellis-remember");
  if (tools.includes("zcode")) {
    console.log(
      chalk.gray(
        "  ZCode: in Desktop Settings > Hooks, select this project and review/trust its hook; with a standalone CLI, use `zcode hooks trust review --workspace . --json` and grant the reviewed digest yourself. Use the workspace path shown by the host, then start a new session. Older builds may ignore project hooks; skills remain available. No user-level config or trust was changed.",
      ),
    );
  }
  console.log(
    chalk.gray(
      '  Ask "How do I run the tests here? Cite the files. Leave them unchanged."',
    ),
  );
  if (recordCommands.length > 0) {
    console.log(
      chalk.gray(
        `  To save a decision, ask in your own words or use ${recordCommands.join(", ")}.`,
      ),
    );
  }
  if (tools.includes("codebuddy"))
    console.log(
      chalk.gray(
        "  CodeBuddy: use the mini-trellis-remember skill (CLI also supports /mini-trellis:remember).",
      ),
    );
  const skillHosts = [
    tools.includes("dsh") ? "DeepSeek Harness" : "",
    tools.includes("cursor") ? "Cursor" : "",
  ].filter(Boolean);
  if (skillHosts.length > 0) {
    console.log(
      chalk.gray(
        `  ${skillHosts.join(" and ")} record with the mini-trellis-remember skill.`,
      ),
    );
  }
  console.log(
    chalk.gray(
      '  Check setup with mini-trellis doctor. Search project docs with mini-trellis mem recall "<project term>".',
    ),
  );
}
