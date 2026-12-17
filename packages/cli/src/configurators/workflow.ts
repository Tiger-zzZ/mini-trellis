import fs from "node:fs";
import path from "node:path";

import { DIR_NAMES, PATHS } from "../constants/paths.js";
import { collectTrellisScriptTemplates } from "../templates/extract.js";
import { writeFileAtomic } from "../utils/atomic-write.js";
import { assertSafeManagedPath } from "../utils/managed-path-safety.js";
import {
  configYamlTemplate,
  gitignoreTemplate,
  gitattributesTemplate,
} from "../templates/trellis/index.js";
import {
  agentProgressIndexContent,
  guidesIndexContent,
  miniMemoryGuideContent,
  researchReadmeContent,
} from "../templates/markdown/index.js";
import { writeFile, ensureDir } from "../utils/file-writer.js";
import {
  replacePythonCommandLiterals,
  requiredScriptUpdates,
} from "./shared.js";

const JOURNAL_MERGE_UNION_PATTERN = /journal-\*\.md\s+merge=union/;

/** Repair a missing local-state ignore file without replacing user rules. */
export function ensureTrellisGitignore(cwd: string): void {
  try {
    fs.writeFileSync(
      path.join(cwd, DIR_NAMES.WORKFLOW, ".gitignore"),
      gitignoreTemplate,
      { flag: "wx" },
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
}

export interface WorkflowOptions {
  missingOnly?: boolean;
  requiredScripts?: ReadonlySet<string>;
  skipExisting?: boolean;
  packages?: {
    name: string;
    path: string;
    isSubmodule?: boolean;
    isGitRepo?: boolean;
  }[];
}

export function ensureGitattributes(cwd: string): void {
  const targetPath = path.join(cwd, ".gitattributes");

  if (!fs.existsSync(targetPath)) {
    fs.writeFileSync(targetPath, gitattributesTemplate);
    return;
  }

  const existing = fs.readFileSync(targetPath, "utf-8");
  if (JOURNAL_MERGE_UNION_PATTERN.test(existing)) {
    return;
  }

  const separator = existing.endsWith("\n") ? "\n" : "\n\n";
  fs.writeFileSync(targetPath, existing + separator + gitattributesTemplate);
}

export function workflowDocumentTemplates(): Map<string, string> {
  return new Map([
    [
      `${PATHS.WORKSPACE}/index.md`,
      replacePythonCommandLiterals(agentProgressIndexContent),
    ],
    [`${PATHS.WORKFLOW}/research/README.md`, researchReadmeContent],
    [`${PATHS.SPEC}/guides/index.md`, guidesIndexContent],
    [`${PATHS.SPEC}/guides/mini-memory.md`, miniMemoryGuideContent],
  ]);
}

/** Incremental setup seeds missing files and updates only required host scripts. */
export async function createWorkflowStructure(
  cwd: string,
  options?: WorkflowOptions,
): Promise<void> {
  const root = fs.realpathSync(cwd);
  const files = new Map([
    ...collectTrellisScriptTemplates(),
    ...workflowDocumentTemplates(),
    [`${PATHS.WORKFLOW}/.gitignore`, gitignoreTemplate] as const,
    [`${PATHS.WORKFLOW}/config.yaml`, configYamlTemplate] as const,
  ]);
  for (const relative of [...files.keys(), ".gitattributes"]) {
    assertSafeManagedPath(root, relative, { followLeaf: true });
  }

  const updates = requiredScriptUpdates(
    root,
    [...files].filter(([relative]) => options?.requiredScripts?.has(relative)),
    options?.skipExisting,
  );
  for (const [relative, content] of files) {
    const target = path.join(root, relative);
    if (updates.has(relative)) {
      writeFileAtomic(target, content, 0o755);
      continue;
    }
    if (options?.missingOnly && fs.existsSync(target)) continue;
    ensureDir(path.dirname(target));
    await writeFile(target, content, {
      executable:
        relative.startsWith(`${PATHS.SCRIPTS}/`) &&
        /\.(?:sh|py)$/.test(relative),
    });
  }

  ensureGitattributes(root);
  ensureDir(path.join(root, PATHS.WORKFLOW, "research", "archive"));
}
