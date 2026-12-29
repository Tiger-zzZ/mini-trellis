/**
 * Task-directory convergence, the second half of `mini-trellis migrate`.
 *
 * Trellis kept every task under `.trellis/tasks/`, and with `task.py` gone
 * nothing reads that tree any more. This module folds it into the memory layer:
 * each task directory becomes one research topic under `.trellis/research/`,
 * keeping its date prefix and — the point of moving directories rather than
 * files — its own `research/` subtree and `design.md` in place, so the relative
 * links the notes carry keep resolving.
 *
 * The Trellis workflow files at the task root (`task.json`, `prd.md`,
 * `implement*`, `check.jsonl`, `drafts/`, and anything else unrecognised) leave
 * the topic: into `<topic>/legacy/`, or gone.
 */

import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";

import { DIR_NAMES, FILE_NAMES, PATHS } from "../constants/paths.js";
import { ensureDir } from "../utils/file-writer.js";
import { lstatIfPresent } from "../utils/managed-path-safety.js";

/** The memory-layer inbox converged task directories land in. */
const RESEARCH_DIR = "research";

/** Where converged task directories land. */
export const RESEARCH_REL = `${DIR_NAMES.WORKFLOW}/${RESEARCH_DIR}`;

/** Task-root directories a converged topic keeps, by name. */
const KEPT_DIRS = new Set([RESEARCH_DIR]);

/** Task-root files a converged topic keeps, by name. */
const KEPT_FILES = new Set(["design.md"]);

/** Where task-root leftovers go when the user archives them. */
const LEGACY_DIR = "legacy";

/** Session runtime files whose `current_task` pointer dies with the tasks tree. */
const SESSIONS_REL = `${DIR_NAMES.WORKFLOW}/.runtime/sessions`;

/** How the task-root leftovers leave the topic. */
export type TasksDisposition = "archive" | "delete";

export interface TaskEviction {
  name: string;
  /** Directories render with a trailing slash. */
  dir: boolean;
  bytes: number;
}

export interface ConvergeTask {
  /** Directory name, kept verbatim so the date prefix survives. */
  name: string;
  /** `""` for an active task, `archive/YYYY-MM` for an archived one. */
  group: string;
  /** Topic directory this task becomes, relative to the project root. */
  dest: string;
  /** Task-root entries that leave the topic. */
  evictions: TaskEviction[];
}

export interface TasksConvergePlan {
  tasks: ConvergeTask[];
  /** Existing topic destinations or task-root legacy entries that block a move. */
  conflicts: string[];
  /** Bytes leaving the topic directories: what the archive/delete choice weighs. */
  evictionBytes: number;
  /** Task references in live notes, assuming the default Archive choice. */
  mentions: { repoint: number; keep: number };
}

export interface ConvergeReport {
  moved: number;
  archived: number;
  deleted: number;
  bytes: number;
  mentions: { repoint: number; keep: number };
  /** Session runtime files whose `current_task` pointer was dropped. */
  pointers: number;
  /** Files still under `.trellis/tasks/`, which is then kept and reported. */
  residue: string[];
}

function readdirSafe(abs: string): fs.Dirent[] {
  try {
    return fs.readdirSync(abs, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

function treeSize(abs: string): number {
  const stat = fs.lstatSync(abs);
  if (!stat.isDirectory()) return stat.size;
  let total = 0;
  for (const entry of readdirSafe(abs)) {
    total += treeSize(path.join(abs, entry.name));
  }
  return total;
}

function checkMigrationDirectory(abs: string): void {
  const stat = fs.lstatSync(abs, { throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) {
    throw new Error(
      `Cannot converge through a symlink or non-directory: ${abs}`,
    );
  }
}

/** Every file under `abs`, as paths relative to `abs`. */
function filesUnder(abs: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSafe(abs)) {
    const child = path.join(abs, entry.name);
    if (entry.isDirectory()) {
      found.push(...filesUnder(child).map((p) => `${entry.name}/${p}`));
    } else {
      found.push(entry.name);
    }
  }
  return found;
}

/** Markdown under `abs`, recursively. */
function markdownUnder(abs: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSafe(abs)) {
    const child = path.join(abs, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === DIR_NAMES.ARCHIVE || entry.name === LEGACY_DIR)
        continue;
      found.push(...markdownUnder(child));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      found.push(child);
    }
  }
  return found;
}

/** Collect before moving tasks so newly arrived topics are not visited twice. */
function projectNotes(cwd: string): string[] {
  const notes: string[] = [];
  for (const root of [PATHS.SPEC, RESEARCH_REL]) {
    const abs = path.join(cwd, root);
    if (lstatIfPresent(abs)?.isDirectory()) notes.push(...markdownUnder(abs));
  }
  const index = path.join(cwd, DIR_NAMES.WORKFLOW, "index.md");
  if (lstatIfPresent(index)?.isFile()) notes.push(index);
  return notes;
}

/** Notes a topic keeps in place: its `research/` subtree plus `design.md`. */
function keptNotes(topicAbs: string): string[] {
  const entries = readdirSafe(topicAbs);
  const notes = entries.some((e) => e.name === RESEARCH_DIR && e.isDirectory())
    ? markdownUnder(path.join(topicAbs, RESEARCH_DIR))
    : [];
  if (entries.some((e) => e.name === "design.md" && e.isFile())) {
    notes.push(path.join(topicAbs, "design.md"));
  }
  return notes;
}

/**
 * Repo-relative `.trellis/tasks/` mentions. The lookbehind rejects the long tail
 * of cross-repo pointers (`/Users/anno/workspace/.trellis/tasks/…`,
 * `opc_memento_s-x/.trellis/tasks/…`), which must survive byte-identical.
 */
const TASK_MENTION =
  /(?<![A-Za-z0-9_\-/.\\])\.trellis\/tasks\/([^\s`)\]"'>|,;:]*)/g;

/** Split a mention into the task name it names and whatever follows. */
function parseMention(
  ref: string,
): { key: string; name: string; rest: string } | null {
  const parts = ref.split("/");
  if (parts[0] === DIR_NAMES.ARCHIVE && parts.length > 2) {
    return {
      key: parts.slice(0, 3).join("/"),
      name: parts[2],
      rest: parts.slice(3).join("/"),
    };
  }
  if (parts[0])
    return { key: parts[0], name: parts[0], rest: parts.slice(1).join("/") };
  return null;
}

function updateReferences(
  cwd: string,
  tasks: ConvergeTask[],
  existing: string[],
  disposition?: TasksDisposition,
  apply = disposition !== undefined,
): ConvergeReport["mentions"] {
  const counts = { repoint: 0, keep: 0 };
  const exact = new Map<string, ConvergeTask>();
  const unique = new Map<string, ConvergeTask | null>();
  for (const task of tasks) {
    exact.set(task.group ? `${task.group}/${task.name}` : task.name, task);
    unique.set(task.name, unique.has(task.name) ? null : task);
  }

  // Preview reads the source tree; execution reads the actual destinations.
  const topicRoot = (task: ConvergeTask): string =>
    disposition
      ? path.join(cwd, task.dest)
      : path.join(cwd, PATHS.TASKS, task.group, task.name);

  function target(task: ConvergeTask, rest: string): string | undefined {
    if (!rest) return task.dest;
    const first = rest.split("/")[0];
    if (first === LEGACY_DIR) return;
    const archived = task.evictions.some((e) => e.name === first);
    if (archived && disposition === "delete") return;
    if (!archived && !KEPT_FILES.has(first) && !KEPT_DIRS.has(first)) return;
    const suffix = archived ? `${LEGACY_DIR}/${rest}` : rest;
    let file = topicRoot(task);
    const parts = (disposition ? suffix : rest).split("/");
    for (const [i, part] of parts.entries()) {
      if (!part || part === "." || part === ".." || /[\\\0]/.test(part)) return;
      file = path.join(file, part);
      const stat = fs.lstatSync(file, { throwIfNoEntry: false });
      if (!stat || stat.isSymbolicLink()) return;
      if (i < parts.length - 1 && !stat.isDirectory()) return;
    }
    return `${task.dest}/${suffix}`;
  }

  function visit(note: string, task?: ConvergeTask): void {
    const before = fs.readFileSync(note, "utf-8");
    let after = before.replace(TASK_MENTION, (match, rawRef: string) => {
      const ref = rawRef.replace(/[?#].*$|[.,;:]+$/g, "").replace(/\/$/, "");
      const parsed = parseMention(ref);
      // A pre-archive path is usable only when the task name is unique.
      const found =
        parsed &&
        (exact.get(parsed.key) ??
          (parsed.key === parsed.name ? unique.get(parsed.name) : null));
      const dest = parsed && found && target(found, parsed.rest);
      if (!dest) {
        counts.keep++;
        return match;
      }
      counts.repoint++;
      return dest + rawRef.slice(ref.length);
    });

    if (task) {
      // Only inline links from kept notes to this task's former root files move.
      const up = path
        .relative(path.dirname(note), topicRoot(task))
        .split(path.sep)
        .join("/");
      const prefix = up ? `${up}/` : "";
      after = after.replace(
        /(\]\(<?(?:\.\/)?)((?:\.\.\/)*)([^/\\\s?#)>]+)(?=[\s?#)>])/g,
        (match, open: string, dirs: string, name: string) => {
          if (dirs !== prefix || !task.evictions.some((e) => e.name === name))
            return match;
          // A user may have added a new document here after migrating.
          if (disposition && lstatIfPresent(path.join(topicRoot(task), name)))
            return match;
          if (!target(task, name)) {
            counts.keep++;
            return match;
          }
          counts.repoint++;
          return `${open}${dirs}${LEGACY_DIR}/${name}`;
        },
      );
    }
    if (apply && after !== before) fs.writeFileSync(note, after);
  }

  const remaining = new Set(existing);
  for (const task of tasks) {
    for (const note of keptNotes(topicRoot(task))) {
      visit(note, task);
      remaining.delete(note);
    }
  }
  for (const note of remaining) visit(note);
  return counts;
}

/** Older migrations moved the PRD but left its links pointing at the old location. */
export function repairArchivedLinks(cwd: string, apply = false): number {
  const root = path.join(cwd, RESEARCH_REL);
  if (
    !lstatIfPresent(path.join(cwd, DIR_NAMES.WORKFLOW))?.isDirectory() ||
    !lstatIfPresent(root)?.isDirectory()
  )
    return 0;
  const oldRoot = path.join(cwd, PATHS.TASKS);
  const old = lstatIfPresent(oldRoot);
  if (old && !old.isDirectory()) return 0;
  const tasks: ConvergeTask[] = [];
  for (const entry of readdirSafe(root)) {
    const { name } = entry;
    if (
      !entry.isDirectory() ||
      name.startsWith(".") ||
      name === DIR_NAMES.ARCHIVE ||
      name === LEGACY_DIR
    )
      continue;
    const legacy = path.join(root, name, LEGACY_DIR);
    if (
      !lstatIfPresent(legacy)?.isDirectory() ||
      (old && lstatIfPresent(path.join(oldRoot, name)))
    )
      continue;
    const evictions = [FILE_NAMES.TASK_JSON, FILE_NAMES.PRD].flatMap((file) => {
      const original = lstatIfPresent(path.join(legacy, file));
      return original?.isFile()
        ? [{ name: file, dir: false, bytes: original.size }]
        : [];
    });
    if (evictions.length)
      tasks.push({ name, group: "", dest: topicRel("", name), evictions });
  }
  if (!tasks.length) return 0;
  return updateReferences(cwd, tasks, projectNotes(cwd), "archive", apply)
    .repoint;
}

/** `.trellis/research/<name>`, or `.trellis/research/archive/YYYY-MM/<name>`. */
function topicRel(group: string, name: string): string {
  return group ? `${RESEARCH_REL}/${group}/${name}` : `${RESEARCH_REL}/${name}`;
}

function describeTask(group: string, name: string, abs: string): ConvergeTask {
  const evictions: TaskEviction[] = [];
  for (const entry of readdirSafe(abs)) {
    const dir = entry.isDirectory();
    if (dir ? KEPT_DIRS.has(entry.name) : KEPT_FILES.has(entry.name)) continue;
    evictions.push({
      name: entry.name,
      dir,
      bytes: treeSize(path.join(abs, entry.name)),
    });
  }
  return { name, group, dest: topicRel(group, name), evictions };
}

export function buildTasksConvergePlan(cwd: string): TasksConvergePlan {
  const tasksRoot = path.join(cwd, PATHS.TASKS);
  const archiveRoot = path.join(tasksRoot, DIR_NAMES.ARCHIVE);
  checkMigrationDirectory(tasksRoot);
  checkMigrationDirectory(archiveRoot);
  checkMigrationDirectory(path.join(cwd, RESEARCH_REL));
  checkMigrationDirectory(path.join(cwd, path.dirname(SESSIONS_REL)));
  checkMigrationDirectory(path.join(cwd, SESSIONS_REL));
  const tasks: ConvergeTask[] = [];

  const collect = (group: string, dir: string): void => {
    for (const entry of readdirSafe(dir)) {
      if (entry.name.startsWith(".") || entry.name === DIR_NAMES.ARCHIVE)
        continue;
      if (!entry.isDirectory()) continue;
      tasks.push(describeTask(group, entry.name, path.join(dir, entry.name)));
    }
  };

  collect("", tasksRoot);
  for (const month of readdirSafe(archiveRoot)) {
    if (month.name.startsWith(".") || !month.isDirectory()) continue;
    collect(
      `${DIR_NAMES.ARCHIVE}/${month.name}`,
      path.join(archiveRoot, month.name),
    );
  }
  tasks.sort((a, b) =>
    topicRel(a.group, a.name).localeCompare(topicRel(b.group, b.name)),
  );

  const conflicts: string[] = [];
  let evictionBytes = 0;

  for (const task of tasks) {
    if (task.group) {
      checkMigrationDirectory(path.join(cwd, RESEARCH_REL, DIR_NAMES.ARCHIVE));
      checkMigrationDirectory(path.join(cwd, RESEARCH_REL, task.group));
    }
    evictionBytes += task.evictions.reduce((sum, e) => sum + e.bytes, 0);
    if (fs.lstatSync(path.join(cwd, task.dest), { throwIfNoEntry: false })) {
      conflicts.push(task.dest);
    }
    if (task.evictions.some((entry) => entry.name === LEGACY_DIR)) {
      conflicts.push(
        path.posix.join(PATHS.TASKS, task.group, task.name, LEGACY_DIR),
      );
    }
  }

  const mentions = updateReferences(
    cwd,
    tasks,
    tasks.length ? projectNotes(cwd) : [],
  );
  return { tasks, conflicts, evictionBytes, mentions };
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB"];
  let value = n / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

/** One line per distinct leftover name: most common first, then by weight. */
function summarizeEvictions(
  tasks: ConvergeTask[],
): { label: string; count: number; bytes: number }[] {
  const tally = new Map<string, { count: number; bytes: number }>();
  for (const task of tasks) {
    for (const e of task.evictions) {
      const label = e.dir ? `${e.name}/` : e.name;
      const seen = tally.get(label) ?? { count: 0, bytes: 0 };
      tally.set(label, { count: seen.count + 1, bytes: seen.bytes + e.bytes });
    }
  }
  return [...tally]
    .map(([label, seen]) => ({ label, ...seen }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.bytes - a.bytes ||
        a.label.localeCompare(b.label),
    );
}

export function renderTasksConvergePlan(plan: TasksConvergePlan): void {
  if (plan.tasks.length === 0) return;

  const active = plan.tasks.filter((t) => !t.group).length;
  const archived = plan.tasks.length - active;
  const leftovers = summarizeEvictions(plan.tasks);
  const leftoverCount = leftovers.reduce((sum, e) => sum + e.count, 0);
  const shown = leftovers.slice(0, 8);

  console.log();
  console.log(
    chalk.green.bold(
      `Will be converged into ${RESEARCH_REL}/ ` +
        `(${plan.tasks.length} task(s): ${active} active, ${archived} archived):`,
    ),
  );
  console.log(
    `  ${chalk.green("→")} ${PATHS.TASKS}/<name>/  ` +
      chalk.gray(`becomes ${RESEARCH_REL}/<name>/`),
  );
  console.log(
    `  ${chalk.green("→")} ${PATHS.TASKS}/${DIR_NAMES.ARCHIVE}/YYYY-MM/<name>/  ` +
      chalk.gray(
        `becomes ${RESEARCH_REL}/${DIR_NAMES.ARCHIVE}/YYYY-MM/<name>/`,
      ),
  );
  console.log(
    `  ${chalk.green("=")} research/ and design.md  ` +
      chalk.gray(
        "(every topic keeps them; relative links between notes survive)",
      ),
  );
  console.log(
    `  ${chalk.yellow("-")} ${leftoverCount} item(s), ${formatBytes(plan.evictionBytes)} ` +
      chalk.gray("leave the topics:"),
  );
  console.log(
    `      ${shown.map((e) => `${e.label} ×${e.count}`).join(", ")}` +
      (leftovers.length > shown.length
        ? chalk.gray(`, +${leftovers.length - shown.length} more`)
        : ""),
  );

  console.log(
    chalk.gray(
      `  With Archive: ${plan.mentions.repoint} task reference(s) repointed, ` +
        `${plan.mentions.keep} left unchanged (missing, ambiguous or unsupported).`,
    ),
  );
}

export function convergeTasks(
  cwd: string,
  plan: TasksConvergePlan,
  disposition: TasksDisposition,
): ConvergeReport {
  ensureDir(path.join(cwd, RESEARCH_REL));

  const existing = plan.tasks.length ? projectNotes(cwd) : [];
  let archived = 0;
  let deleted = 0;
  let bytes = 0;

  for (const task of plan.tasks) {
    const from = path.join(cwd, PATHS.TASKS, task.group, task.name);
    const to = path.join(cwd, RESEARCH_REL, task.group, task.name);
    ensureDir(path.dirname(to));
    fs.renameSync(from, to);

    if (task.evictions.length === 0) continue;
    bytes += task.evictions.reduce((sum, e) => sum + e.bytes, 0);
    if (disposition === "delete") {
      for (const e of task.evictions) {
        fs.rmSync(path.join(to, e.name), { recursive: true, force: true });
        deleted += 1;
      }
      continue;
    }
    const legacy = path.join(to, LEGACY_DIR);
    ensureDir(legacy);
    for (const e of task.evictions) {
      fs.renameSync(path.join(to, e.name), path.join(legacy, e.name));
      archived += 1;
    }
  }

  const mentions = updateReferences(cwd, plan.tasks, existing, disposition);
  const pointers = clearSessionTaskPointers(cwd);

  const tasksRoot = path.join(cwd, PATHS.TASKS);
  const residue = filesUnder(tasksRoot);
  if (residue.length === 0) {
    fs.rmSync(tasksRoot, { recursive: true, force: true });
  }

  return {
    moved: plan.tasks.length,
    archived,
    deleted,
    bytes,
    mentions,
    pointers,
    residue,
  };
}

/** The tasks tree is gone, so the active-task pointer can only go stale. */
function clearSessionTaskPointers(cwd: string): number {
  const sessions = path.join(cwd, SESSIONS_REL);
  let cleared = 0;
  for (const entry of readdirSafe(sessions)) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    const file = path.join(sessions, entry.name);
    let data: unknown;
    try {
      data = JSON.parse(fs.readFileSync(file, "utf-8"));
    } catch {
      continue; // Not a session file we can read; not ours to repair.
    }
    if (
      !data ||
      typeof data !== "object" ||
      !("current_task" in data) ||
      typeof data.current_task !== "string" ||
      !data.current_task
    )
      continue;
    data.current_task = null;
    fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
    cleared += 1;
  }
  return cleared;
}
