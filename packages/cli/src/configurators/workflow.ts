import fs from "node:fs";
import path from "node:path";

import { DIR_NAMES, PATHS } from "../constants/paths.js";
import { collectTrellisScriptTemplates } from "../templates/extract.js";
import { readManifest } from "../utils/managed-manifest.js";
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

function createIfMissing(file: string, content: string): void {
  try {
    fs.writeFileSync(file, content, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
}

/** Repair a missing local-state ignore file without replacing user rules. */
export function ensureTrellisGitignore(cwd: string): void {
  createIfMissing(
    path.join(cwd, DIR_NAMES.WORKFLOW, ".gitignore"),
    gitignoreTemplate,
  );
}

export interface WorkflowOptions {
  missingOnly?: boolean;
  journalOnly?: boolean;
  opencode?: boolean;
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

function journalIndexTemplate(): [string, string] {
  return [
    `${PATHS.WORKSPACE}/index.md`,
    replacePythonCommandLiterals(agentProgressIndexContent),
  ];
}

export function ensureJournalFiles(cwd: string): void {
  const [index, content] = journalIndexTemplate();
  createIfMissing(path.join(cwd, index), content);
  ensureGitattributes(cwd);
}

// Older installations and Trellis migrations can still have these starter guides.
export function workflowDocumentTemplates(): Map<string, string> {
  return new Map([
    journalIndexTemplate(),
    [`${PATHS.WORKFLOW}/research/README.md`, researchReadmeContent],
    [`${PATHS.SPEC}/guides/index.md`, guidesIndexContent],
    [`${PATHS.SPEC}/guides/mini-memory.md`, miniMemoryGuideContent],
  ]);
}

// OpenCode reads package scope through get_context.py. Keep its previous
// installations repairable even when a refresh targets another agent.
const PACKAGE_CONTEXT_FILES = [
  "get_context.py",
  "common/git_context.py",
  "common/packages_context.py",
  "common/session_context.py",
  "common/workflow_phase.py",
].map((file) => `${PATHS.SCRIPTS}/${file}`);

export const AGENT_CONTEXT_FILES = [
  `${PATHS.SCRIPTS}/task_record.py`,
  `${PATHS.SCRIPTS}/common/knowledge_catalog.py`,
];

export function projectScriptTemplates(
  cwd: string,
  opencode = false,
): Map<string, string> {
  const scripts = collectTrellisScriptTemplates();
  if (opencode) return scripts;
  const managed = readManifest(cwd).files;
  if (
    !PACKAGE_CONTEXT_FILES.some(
      (file) => file in managed || fs.existsSync(path.join(cwd, file)),
    )
  ) {
    for (const file of PACKAGE_CONTEXT_FILES) scripts.delete(file);
  }
  return scripts;
}

/** Incremental setup seeds missing files and updates only required host scripts. */
export async function createWorkflowStructure(
  cwd: string,
  options?: WorkflowOptions,
): Promise<Map<string, string>> {
  const root = fs.realpathSync(cwd);
  const scripts = projectScriptTemplates(cwd, options?.opencode);
  // A returning journal user may need the recorder repaired, but not the
  // task, knowledge or package context helpers used by the agents.
  if (options?.journalOnly) {
    for (const file of [...AGENT_CONTEXT_FILES, ...PACKAGE_CONTEXT_FILES])
      scripts.delete(file);
  }
  const files = new Map([
    ...scripts,
    [`${PATHS.WORKFLOW}/.gitignore`, gitignoreTemplate] as const,
    [`${PATHS.WORKFLOW}/config.yaml`, configYamlTemplate] as const,
  ]);
  // Product instructions belong to skills. Seeding spec or research makes
  // a blank project return the manual as evidence for project questions.
  const knowledge = options?.journalOnly
    ? []
    : [PATHS.SPEC, `${PATHS.WORKFLOW}/research`];
  for (const dir of knowledge) assertSafeManagedPath(root, `${dir}/index.md`);
  for (const relative of files.keys()) {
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

  for (const dir of knowledge) ensureDir(path.join(root, dir));
  return scripts;
}
