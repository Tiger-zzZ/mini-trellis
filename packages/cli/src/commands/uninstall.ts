/**
 * Remove files written by mini-trellis init, plus `.trellis/`.
 * Use the current platform template map and preserve skipped MiniMax skills.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import chalk from "chalk";
import inquirer from "inquirer";

import { resolveDroidHooksPath } from "../utils/droid-hooks.js";
import { workflowDocumentTemplates } from "../configurators/workflow.js";
import {
  hashFile,
  MANIFEST_PATH,
  readManifest,
} from "../utils/managed-manifest.js";
import { MINIMAX_HOOKS_PATH } from "../utils/minimax-hooks.js";
import { DIR_NAMES } from "../constants/paths.js";
import { assertHostTemplatePath } from "../configurators/shared.js";
import {
  collectPlatformTemplates,
  getConfiguredPlatforms,
} from "../configurators/index.js";
import {
  isCwdHomedir,
  homedirGuardMessage,
  homedirBypassEnabled,
} from "../utils/cwd-guard.js";
import {
  buildManagedRemovalPlan,
  executeManagedRemovalPlan,
  type ManagedRemovalPlan,
} from "../utils/managed-removal.js";
import { installedOpenCodeVersions } from "../utils/opencode-version.js";
import { needsTrellisMigration } from "./migrate.js";
import {
  lstatIfPresent,
  ManagedAssetConflict,
} from "../utils/managed-path-safety.js";
import {
  ANTIGRAVITY_HOOKS_PATH,
  readAntigravityRegistration,
} from "../utils/antigravity-hooks.js";

export interface UninstallOptions {
  yes?: boolean;
  dryRun?: boolean;
}

function renderPlan(cwd: string, plan: ManagedRemovalPlan): void {
  const trellisDir = path.join(cwd, DIR_NAMES.WORKFLOW);

  console.log(chalk.bold("\nmini-trellis uninstall plan\n"));

  const deletePaths = plan.deletions
    .filter((d) => !d.missing)
    .map((d) => d.posixPath);

  console.log(
    chalk.red.bold(`Will be deleted (${deletePaths.length + 1} entries):`),
  );
  for (const p of deletePaths) {
    console.log(`  ${chalk.red("-")} ${p}`);
  }
  if (plan.removeTrellisDir && fs.existsSync(trellisDir)) {
    console.log(
      `  ${chalk.red("-")} ${DIR_NAMES.WORKFLOW}/  ${chalk.gray(
        "(entire directory — including specs, research, journals, and native task plans)",
      )}`,
    );
  }

  if (plan.modifications.length > 0) {
    console.log();
    console.log(
      chalk.yellow.bold(
        `Will be modified (${plan.modifications.length} files):`,
      ),
    );
    for (const m of plan.modifications) {
      console.log(
        `  ${chalk.yellow("~")} ${m.posixPath}  ${chalk.gray(`(${m.reason})`)}`,
      );
    }
  }

  console.log();
}

async function promptContinue(): Promise<boolean> {
  const { proceed } = await inquirer.prompt<{ proceed: boolean }>([
    {
      type: "confirm",
      name: "proceed",
      message: "Remove mini-trellis and delete .trellis/ from this project?",
      default: false,
    },
  ]);
  return proceed;
}

export function collectUncommittedTrellisData(cwd: string): string[] {
  const w = DIR_NAMES.WORKFLOW;
  const dataDirs = ["spec", "research", "workspace", "work"].map(
    (d) => `${w}/${d}`,
  );
  const scope = [...dataDirs, `:(glob,icase)${w}/**/*.md`];
  const templates = workflowDocumentTemplates();
  function reproducible(rel: string): boolean {
    const expected = templates.get(rel);
    if (expected === undefined) return false;
    const file = path.join(cwd, rel);
    return (
      fs.lstatSync(file).isFile() && fs.readFileSync(file, "utf8") === expected
    );
  }
  const gitPaths = (args: string[]): string[] =>
    execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split("\0")
      .filter(Boolean);
  try {
    // Include ignored files. Session selection is optional and may have been cleared.
    const untracked = gitPaths(["ls-files", "--others", "-z", "--", ...scope]);
    const tracked = gitPaths([
      "status",
      "--porcelain=v1",
      "--no-renames",
      "--untracked-files=no",
      "-z",
      "--",
      ...scope,
    ]);
    return [
      ...new Set([
        ...tracked.map((entry) => entry.slice(3)),
        ...untracked.filter((rel) => !reproducible(rel)),
      ]),
    ];
  } catch {
    // Without Git, only exact starter documents are known to be recoverable.
    const unverified: string[] = [];
    function visit(dir: string): void {
      for (const item of fs.readdirSync(path.join(cwd, dir), {
        withFileTypes: true,
      })) {
        const rel = dir + "/" + item.name;
        if (item.isDirectory()) visit(rel);
        else if (
          (rel.toLowerCase().endsWith(".md") ||
            dataDirs.some((d) => rel.startsWith(d + "/"))) &&
          !reproducible(rel)
        )
          unverified.push(rel);
      }
    }
    visit(w);
    return unverified;
  }
}

function dirtyUninstallBypassEnabled(): boolean {
  return process.env.TRELLIS_ALLOW_DIRTY_UNINSTALL === "1";
}

function collectOwnedPaths(cwd: string): Record<string, string> {
  const hashes: Record<string, string> = {};
  hashes[FILE_NAMES_AGENTS] = "";
  const platforms = getConfiguredPlatforms(cwd);
  const miniMaxFiles = platforms.has("minimax") ? readManifest(cwd).files : {};
  for (const id of platforms) {
    if (id === "antigravity") {
      const registration = readAntigravityRegistration(cwd);
      if (registration.state === "invalid")
        throw new ManagedAssetConflict(
          ANTIGRAVITY_HOOKS_PATH,
          registration.detail,
        );
    }
    const versions =
      id === "opencode" ? installedOpenCodeVersions(cwd) : [undefined];
    for (const version of versions) {
      const templates = collectPlatformTemplates(id, {
        opencodeVersion: version,
        ...(id === "droid"
          ? { droidHooksPath: resolveDroidHooksPath(cwd) }
          : {}),
      });
      if (!templates) continue;
      for (const rel of templates.keys()) {
        if (
          id === "zcode" ||
          id === "kiro" ||
          id === "trae" ||
          id === "minimax" ||
          id === "antigravity" ||
          id === "droid"
        ) {
          const file = assertHostTemplatePath(fs.realpathSync(cwd), rel);
          // The shared hooks.json can contain user entries. Its scrubber
          // removes our registration only when the script is ours to remove.
          if (
            id === "minimax" &&
            (lstatIfPresent(file)?.isSymbolicLink() ||
              (rel !== MINIMAX_HOOKS_PATH &&
                (!miniMaxFiles[rel] ||
                  (fs.existsSync(file) &&
                    hashFile(file) !== miniMaxFiles[rel]))))
          )
            continue;
        }
        hashes[rel] = "";
      }
    }
  }
  return hashes;
}

const FILE_NAMES_AGENTS = "AGENTS.md";

export async function uninstall(options: UninstallOptions = {}): Promise<void> {
  if (isCwdHomedir() && !homedirBypassEnabled()) {
    console.error(chalk.red(homedirGuardMessage("uninstall")));
    process.exit(1);
  }

  const cwd = process.cwd();
  const trellisDir = path.join(cwd, DIR_NAMES.WORKFLOW);

  if (!fs.existsSync(trellisDir)) {
    console.log(
      chalk.gray(
        "mini-trellis is not installed in this project (no .trellis/ directory found).",
      ),
    );
    return;
  }

  if (
    !fs.existsSync(path.join(cwd, MANIFEST_PATH)) &&
    needsTrellisMigration(cwd)
  )
    throw new Error(
      "Trellis workflow detected. No mini-trellis manifest found. Review mini-trellis migrate --dry-run before uninstalling.",
    );

  const hashes = collectOwnedPaths(cwd);
  const plan = buildManagedRemovalPlan(cwd, hashes);
  renderPlan(cwd, plan);

  const uncommitted = collectUncommittedTrellisData(cwd);
  if (uncommitted.length > 0) {
    console.warn(
      chalk.red.bold(
        `\n⚠ ${uncommitted.length} uncommitted or unverified path(s) under .trellis/ ` +
          `will be permanently deleted with no backup:`,
      ),
    );
    for (const p of uncommitted.slice(0, 20)) {
      console.warn(chalk.red(`    ${p}`));
    }
    if (uncommitted.length > 20) {
      console.warn(chalk.red(`    … and ${uncommitted.length - 20} more`));
    }
    console.warn(
      chalk.yellow(
        "Back up these files outside .trellis/ first, including files ignored by Git.\n",
      ),
    );
  }

  if (options.dryRun) {
    console.log(chalk.gray("Dry run — no files were modified."));
    return;
  }

  if (uncommitted.length > 0 && options.yes && !dirtyUninstallBypassEnabled()) {
    console.error(
      chalk.red(
        "Refusing to uninstall with --yes while .trellis/ has uncommitted user data. " +
          "Back up the files first. Run without --yes to review and confirm removal.",
      ),
    );
    process.exit(1);
  }

  if (!options.yes) {
    if (!process.stdin.isTTY) {
      console.error(
        chalk.red(
          "Refusing to prompt for confirmation in a non-interactive shell. " +
            "Pass --yes/-y to confirm or --dry-run to preview.",
        ),
      );
      readline.createInterface({ input: process.stdin }).close();
      process.exit(1);
    }

    const ok = await promptContinue();
    if (!ok) {
      console.log(chalk.yellow("Uninstall cancelled. No files modified."));
      return;
    }
  }

  const summary = executeManagedRemovalPlan(cwd, plan);

  console.log();
  console.log(
    chalk.green(
      `Uninstalled mini-trellis: ${summary.deletedFiles} files deleted, ` +
        `${summary.modifiedFiles} files modified, ` +
        `${summary.deletedDirs} directories removed.`,
    ),
  );
}
